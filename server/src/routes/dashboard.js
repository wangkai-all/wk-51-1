const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const router = express.Router();

const dbPath = path.join(__dirname, '../../data/moving.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const parseHours = (timeStr) => {
  if (!timeStr) return 0;
  const date = new Date(timeStr);
  return isNaN(date.getTime()) ? 0 : date.getTime();
};

router.get('/overview', (req, res) => {
  try {
    const totalOrders = db.prepare('SELECT COUNT(*) as count FROM orders').get().count;
    const completedOrders = db.prepare("SELECT COUNT(*) as count FROM orders WHERE status IN ('completed', 'paid')").get().count;
    const totalRevenue = db.prepare("SELECT COALESCE(SUM(final_amount), 0) as sum FROM orders WHERE status IN ('paid', 'completed')").get().sum;
    const complaintCount = db.prepare("SELECT COUNT(*) as count FROM claims WHERE status IN ('pending', 'processing')").get().count;

    let onTimeRate = 0;
    if (completedOrders > 0) {
      const onTimeCount = db.prepare(`
        SELECT COUNT(*) as count
        FROM orders
        WHERE status IN ('completed', 'paid')
          AND actual_start_time IS NOT NULL
          AND scheduled_start_time IS NOT NULL
          AND (julianday(actual_start_time) - julianday(scheduled_start_time)) * 24 * 60 <= 30
      `).get().count;
      onTimeRate = onTimeCount / completedOrders;
    }

    const dispatches = db.prepare("SELECT start_time, end_time FROM dispatches WHERE status = 'completed' AND start_time IS NOT NULL AND end_time IS NOT NULL").all();
    let totalUsedHours = 0;
    for (const d of dispatches) {
      const start = parseHours(d.start_time);
      const end = parseHours(d.end_time);
      if (start && end && end > start) {
        totalUsedHours += (end - start) / (1000 * 60 * 60);
      }
    }

    const vehicleCount = db.prepare('SELECT COUNT(*) as count FROM vehicles').get().count;
    const assumedDailyHours = 8;
    const assumedDays = 30;
    const totalAvailableHours = vehicleCount * assumedDailyHours * assumedDays;
    const vehicleUtilization = totalAvailableHours > 0 ? totalUsedHours / totalAvailableHours : 0;

    res.json({
      total_orders: totalOrders,
      completed_orders: completedOrders,
      on_time_rate: parseFloat(onTimeRate.toFixed(4)),
      total_revenue: parseFloat(totalRevenue.toFixed(2)),
      complaint_count: complaintCount,
      vehicle_utilization: parseFloat(vehicleUtilization.toFixed(4))
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取运营概览失败' });
  }
});

router.get('/orders-by-status', (req, res) => {
  try {
    const rows = db.prepare('SELECT status, COUNT(*) as count FROM orders GROUP BY status').all();
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取订单状态统计失败' });
  }
});

router.get('/orders-trend', (req, res) => {
  try {
    const trend = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];

      const orderCount = db.prepare(`
        SELECT COUNT(*) as count FROM orders WHERE date(created_at) = date(?)
      `).get(dateStr).count;

      const completedCount = db.prepare(`
        SELECT COUNT(*) as count
        FROM orders
        WHERE status IN ('completed', 'paid')
          AND actual_end_time IS NOT NULL
          AND date(actual_end_time) = date(?)
      `).get(dateStr).count;

      trend.push({
        date: dateStr,
        order_count: orderCount,
        completed_count: completedCount
      });
    }
    res.json(trend);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取订单趋势失败' });
  }
});

router.get('/worker-workload', (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT
        w.id as worker_id,
        u.name,
        COUNT(f.id) as task_count,
        f.check_in_time,
        f.check_out_time
      FROM workers w
      JOIN users u ON w.user_id = u.id
      LEFT JOIN fulfillments f ON f.worker_id = w.id
      GROUP BY w.id
      ORDER BY task_count DESC
    `).all();

    const workerStats = {};
    for (const row of rows) {
      if (!workerStats[row.worker_id]) {
        workerStats[row.worker_id] = {
          worker_id: row.worker_id,
          name: row.name,
          total_hours: 0,
          task_count: 0
        };
      }
      if (row.check_in_time && row.check_out_time) {
        const start = parseHours(row.check_in_time);
        const end = parseHours(row.check_out_time);
        if (start && end && end > start) {
          workerStats[row.worker_id].total_hours += (end - start) / (1000 * 60 * 60);
        }
      }
    }

    const fulfillments = db.prepare(`
      SELECT worker_id, COUNT(*) as cnt
      FROM fulfillments
      WHERE status = 'completed'
      GROUP BY worker_id
    `).all();
    for (const f of fulfillments) {
      if (workerStats[f.worker_id]) {
        workerStats[f.worker_id].task_count = f.cnt;
      }
    }

    const result = Object.values(workerStats)
      .map(w => ({ ...w, total_hours: parseFloat(w.total_hours.toFixed(2)) }))
      .sort((a, b) => b.total_hours - a.total_hours);

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取工人工时排行失败' });
  }
});

router.get('/vehicle-utilization', (req, res) => {
  try {
    const vehicles = db.prepare('SELECT id, plate_no FROM vehicles').all();
    const assumedDailyHours = 8;
    const assumedDays = 30;
    const availableHours = assumedDailyHours * assumedDays;

    const result = vehicles.map(v => {
      const dispatches = db.prepare(`
        SELECT start_time, end_time
        FROM dispatches
        WHERE vehicle_id = ?
          AND status = 'completed'
          AND start_time IS NOT NULL
          AND end_time IS NOT NULL
      `).all(v.id);

      let usedHours = 0;
      for (const d of dispatches) {
        const start = parseHours(d.start_time);
        const end = parseHours(d.end_time);
        if (start && end && end > start) {
          usedHours += (end - start) / (1000 * 60 * 60);
        }
      }

      const rate = availableHours > 0 ? usedHours / availableHours : 0;

      return {
        vehicle_id: v.id,
        plate_no: v.plate_no,
        used_hours: parseFloat(usedHours.toFixed(2)),
        available_hours: availableHours,
        rate: parseFloat(rate.toFixed(4))
      };
    });

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取车辆利用率详情失败' });
  }
});

router.get('/recent-complaints', (req, res) => {
  try {
    const complaints = db.prepare(`
      SELECT id, order_id, type, description, status, created_at
      FROM claims
      ORDER BY created_at DESC
      LIMIT 10
    `).all();
    res.json(complaints);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取最近客诉列表失败' });
  }
});

module.exports = router;
