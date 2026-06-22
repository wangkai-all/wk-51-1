const express = require('express');
const Database = require('better-sqlite3');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const router = express.Router();

const dbPath = path.join(__dirname, '..', '..', 'data', 'moving.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function parseJsonField(value, defaultValue) {
  if (!value) return defaultValue;
  try {
    return JSON.parse(value);
  } catch (e) {
    return defaultValue;
  }
}

function checkTimeConflict(db, vehicleId, workerIds, startTime, endTime, excludeId) {
  const vehicleConflicts = [];
  const workerConflicts = [];

  let sql = 'SELECT * FROM dispatches WHERE status != ?';
  const params = ['cancelled'];

  if (excludeId) {
    sql += ' AND id != ?';
    params.push(excludeId);
  }

  const dispatches = db.prepare(sql).all(...params);

  for (const dispatch of dispatches) {
    const ds1 = startTime;
    const de1 = endTime;
    const ds2 = dispatch.start_time;
    const de2 = dispatch.end_time;

    const overlap = ds1 < de2 && ds2 < de1;

    if (overlap) {
      if (dispatch.vehicle_id === vehicleId) {
        vehicleConflicts.push({
          dispatch_id: dispatch.id,
          order_id: dispatch.order_id,
          start_time: dispatch.start_time,
          end_time: dispatch.end_time,
          status: dispatch.status
        });
      }

      const dispatchWorkers = parseJsonField(dispatch.workers, []);
      for (const wid of workerIds) {
        if (dispatchWorkers.includes(wid)) {
          const existing = workerConflicts.find(w => w.worker_id === wid);
          if (!existing) {
            workerConflicts.push({
              worker_id: wid,
              conflicts: [{
                dispatch_id: dispatch.id,
                order_id: dispatch.order_id,
                start_time: dispatch.start_time,
                end_time: dispatch.end_time,
                status: dispatch.status
              }]
            });
          } else {
            existing.conflicts.push({
              dispatch_id: dispatch.id,
              order_id: dispatch.order_id,
              start_time: dispatch.start_time,
              end_time: dispatch.end_time,
              status: dispatch.status
            });
          }
        }
      }
    }
  }

  return { vehicle_conflicts: vehicleConflicts, worker_conflicts: workerConflicts };
}

function updateWorkerStatus(db, workerIds, status) {
  if (!workerIds || workerIds.length === 0) return;
  const placeholders = workerIds.map(() => '?').join(',');
  db.prepare(`UPDATE workers SET status = ? WHERE id IN (${placeholders})`).run(status, ...workerIds);
}

function updateVehicleStatus(db, vehicleId, status) {
  if (!vehicleId) return;
  db.prepare('UPDATE vehicles SET status = ? WHERE id = ?').run(status, vehicleId);
}

function getWorkerDetails(workerIds) {
  if (!workerIds || workerIds.length === 0) return [];
  const placeholders = workerIds.map(() => '?').join(',');
  return db.prepare(`
    SELECT w.id, w.user_id, w.status, w.skills, u.name, u.phone
    FROM workers w
    JOIN users u ON w.user_id = u.id
    WHERE w.id IN (${placeholders})
  `).all(...workerIds).map(w => ({
    ...w,
    skills: parseJsonField(w.skills, [])
  }));
}

function getVehicleDetails(vehicleId) {
  if (!vehicleId) return null;
  return db.prepare('SELECT id, plate_no, capacity, status, driver_id FROM vehicles WHERE id = ?').get(vehicleId);
}

function getOrderBasicInfo(orderId) {
  if (!orderId) return null;
  return db.prepare(`
    SELECT id, estimate_id, customer_id, status, scheduled_date, scheduled_start_time, scheduled_end_time, final_amount
    FROM orders WHERE id = ?
  `).get(orderId);
}

function buildDispatchResponse(dispatch) {
  const workerIds = parseJsonField(dispatch.workers, []);
  return {
    ...dispatch,
    workers: getWorkerDetails(workerIds),
    vehicle: getVehicleDetails(dispatch.vehicle_id),
    order: getOrderBasicInfo(dispatch.order_id)
  };
}

router.get('/conflicts/check', (req, res) => {
  const { vehicle_id, worker_ids, start_time, end_time, exclude_dispatch_id } = req.query;

  if (!vehicle_id || !worker_ids || !start_time || !end_time) {
    return res.status(400).json({ error: '缺少必要参数: vehicle_id, worker_ids, start_time, end_time' });
  }

  let parsedWorkerIds;
  if (typeof worker_ids === 'string') {
    try {
      parsedWorkerIds = JSON.parse(worker_ids);
    } catch (e) {
      parsedWorkerIds = worker_ids.split(',').map(s => s.trim()).filter(Boolean);
    }
  } else if (Array.isArray(worker_ids)) {
    parsedWorkerIds = worker_ids;
  } else {
    return res.status(400).json({ error: 'worker_ids 格式错误' });
  }

  const conflicts = checkTimeConflict(db, vehicle_id, parsedWorkerIds, start_time, end_time, exclude_dispatch_id);
  res.json(conflicts);
});

router.post('/', (req, res) => {
  const { order_id, vehicle_id, workers, start_time, end_time, notes } = req.body;

  if (!order_id || !vehicle_id || !workers || !start_time || !end_time) {
    return res.status(400).json({ error: '缺少必要参数: order_id, vehicle_id, workers, start_time, end_time' });
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(order_id);
  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }
  if (order.status !== 'scheduled' && order.status !== 'dispatched') {
    return res.status(400).json({ error: `订单状态必须是 scheduled 或 dispatched，当前状态: ${order.status}` });
  }

  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicle_id);
  if (!vehicle) {
    return res.status(404).json({ error: '车辆不存在' });
  }
  if (vehicle.status === 'maintenance') {
    return res.status(400).json({ error: '车辆处于维修状态，无法调度' });
  }

  const workerIds = Array.isArray(workers) ? workers : [];
  if (workerIds.length === 0) {
    return res.status(400).json({ error: '至少需要指定一个工人' });
  }

  const placeholders = workerIds.map(() => '?').join(',');
  const workerRecords = db.prepare(`SELECT * FROM workers WHERE id IN (${placeholders})`).all(...workerIds);
  if (workerRecords.length !== workerIds.length) {
    return res.status(404).json({ error: '部分工人不存在' });
  }
  const onLeave = workerRecords.filter(w => w.status === 'leave');
  if (onLeave.length > 0) {
    return res.status(400).json({
      error: '部分工人处于休假状态，无法调度',
      leave_workers: onLeave.map(w => w.id)
    });
  }

  const conflicts = checkTimeConflict(db, vehicle_id, workerIds, start_time, end_time, null);
  if (conflicts.vehicle_conflicts.length > 0 || conflicts.worker_conflicts.length > 0) {
    return res.status(409).json({
      error: '存在时间冲突',
      vehicle_conflicts: conflicts.vehicle_conflicts,
      worker_conflicts: conflicts.worker_conflicts
    });
  }

  const id = uuidv4();
  const status = 'pending';

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO dispatches (id, order_id, vehicle_id, workers, status, start_time, end_time, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, order_id, vehicle_id, JSON.stringify(workerIds), status, start_time, end_time, notes || null);

    if (order.status === 'scheduled') {
      db.prepare("UPDATE orders SET status = 'dispatched', updated_at = datetime('now', 'localtime') WHERE id = ?").run(order_id);
    }

    updateWorkerStatus(db, workerIds, 'busy');
    updateVehicleStatus(db, vehicle_id, 'busy');
  });

  try {
    tx();
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: '创建调度失败' });
  }

  const dispatch = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(id);
  res.status(201).json(buildDispatchResponse(dispatch));
});

router.get('/', (req, res) => {
  const { order_id, status, date } = req.query;

  let sql = 'SELECT * FROM dispatches WHERE 1=1';
  const params = [];

  if (order_id) {
    sql += ' AND order_id = ?';
    params.push(order_id);
  }
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (date) {
    sql += " AND DATE(start_time) = ?";
    params.push(date);
  }

  sql += ' ORDER BY created_at DESC';

  const dispatches = db.prepare(sql).all(...params);
  const result = dispatches.map(d => {
    const workerIds = parseJsonField(d.workers, []);
    return {
      ...d,
      workers: getWorkerDetails(workerIds),
      vehicle: getVehicleDetails(d.vehicle_id),
      order: getOrderBasicInfo(d.order_id)
    };
  });

  res.json(result);
});

router.get('/:id', (req, res) => {
  const dispatch = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(req.params.id);
  if (!dispatch) {
    return res.status(404).json({ error: '调度不存在' });
  }
  res.json(buildDispatchResponse(dispatch));
});

router.put('/:id/confirm', (req, res) => {
  const dispatch = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(req.params.id);
  if (!dispatch) {
    return res.status(404).json({ error: '调度不存在' });
  }
  if (dispatch.status !== 'pending') {
    return res.status(400).json({ error: `只有 pending 状态的调度可以确认，当前状态: ${dispatch.status}` });
  }

  db.prepare("UPDATE dispatches SET status = 'confirmed' WHERE id = ?").run(req.params.id);
  const updated = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(req.params.id);
  res.json(buildDispatchResponse(updated));
});

router.put('/:id/start', (req, res) => {
  const dispatch = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(req.params.id);
  if (!dispatch) {
    return res.status(404).json({ error: '调度不存在' });
  }
  if (dispatch.status !== 'confirmed') {
    return res.status(400).json({ error: `只有 confirmed 状态的调度可以开始执行，当前状态: ${dispatch.status}` });
  }

  const tx = db.transaction(() => {
    db.prepare("UPDATE dispatches SET status = 'in_progress' WHERE id = ?").run(req.params.id);
    db.prepare("UPDATE orders SET status = 'in_progress', updated_at = datetime('now', 'localtime') WHERE id = ?").run(dispatch.order_id);
  });

  try {
    tx();
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: '开始执行失败' });
  }

  const updated = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(req.params.id);
  res.json(buildDispatchResponse(updated));
});

router.put('/:id/complete', (req, res) => {
  const dispatch = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(req.params.id);
  if (!dispatch) {
    return res.status(404).json({ error: '调度不存在' });
  }
  if (dispatch.status !== 'in_progress') {
    return res.status(400).json({ error: `只有 in_progress 状态的调度可以完成，当前状态: ${dispatch.status}` });
  }

  const workerIds = parseJsonField(dispatch.workers, []);

  const tx = db.transaction(() => {
    db.prepare("UPDATE dispatches SET status = 'completed' WHERE id = ?").run(req.params.id);
    updateWorkerStatus(db, workerIds, 'available');
    updateVehicleStatus(db, dispatch.vehicle_id, 'available');
    db.prepare("UPDATE orders SET status = 'pending_balance', updated_at = datetime('now', 'localtime') WHERE id = ?").run(dispatch.order_id);
  });

  try {
    tx();
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: '完成调度失败' });
  }

  const updated = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(req.params.id);
  res.json(buildDispatchResponse(updated));
});

router.put('/:id/cancel', (req, res) => {
  const dispatch = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(req.params.id);
  if (!dispatch) {
    return res.status(404).json({ error: '调度不存在' });
  }
  if (dispatch.status === 'completed' || dispatch.status === 'cancelled') {
    return res.status(400).json({ error: `当前状态 ${dispatch.status} 不允许取消` });
  }

  const workerIds = parseJsonField(dispatch.workers, []);

  const tx = db.transaction(() => {
    db.prepare("UPDATE dispatches SET status = 'cancelled' WHERE id = ?").run(req.params.id);
    updateWorkerStatus(db, workerIds, 'available');
    updateVehicleStatus(db, dispatch.vehicle_id, 'available');
  });

  try {
    tx();
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: '取消调度失败' });
  }

  const updated = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(req.params.id);
  res.json(buildDispatchResponse(updated));
});

router.put('/:id/reassign', (req, res) => {
  const dispatch = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(req.params.id);
  if (!dispatch) {
    return res.status(404).json({ error: '调度不存在' });
  }
  if (dispatch.status === 'completed' || dispatch.status === 'cancelled') {
    return res.status(400).json({ error: `当前状态 ${dispatch.status} 不允许改派` });
  }

  const { vehicle_id, workers, start_time, end_time } = req.body;

  const newVehicleId = vehicle_id || dispatch.vehicle_id;
  const newWorkerIds = workers ? (Array.isArray(workers) ? workers : []) : parseJsonField(dispatch.workers, []);
  const newStartTime = start_time || dispatch.start_time;
  const newEndTime = end_time || dispatch.end_time;

  if (newWorkerIds.length === 0) {
    return res.status(400).json({ error: '至少需要指定一个工人' });
  }

  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(newVehicleId);
  if (!vehicle) {
    return res.status(404).json({ error: '车辆不存在' });
  }
  if (vehicle.status === 'maintenance') {
    return res.status(400).json({ error: '车辆处于维修状态，无法调度' });
  }

  const placeholders = newWorkerIds.map(() => '?').join(',');
  const workerRecords = db.prepare(`SELECT * FROM workers WHERE id IN (${placeholders})`).all(...newWorkerIds);
  if (workerRecords.length !== newWorkerIds.length) {
    return res.status(404).json({ error: '部分工人不存在' });
  }
  const onLeave = workerRecords.filter(w => w.status === 'leave');
  if (onLeave.length > 0) {
    return res.status(400).json({
      error: '部分工人处于休假状态，无法调度',
      leave_workers: onLeave.map(w => w.id)
    });
  }

  const oldWorkerIds = parseJsonField(dispatch.workers, []);
  const oldVehicleId = dispatch.vehicle_id;

  const tx = db.transaction(() => {
    db.prepare("UPDATE dispatches SET status = 'cancelled' WHERE id = ?").run(req.params.id);
    updateWorkerStatus(db, oldWorkerIds, 'available');
    updateVehicleStatus(db, oldVehicleId, 'available');

    const conflicts = checkTimeConflict(db, newVehicleId, newWorkerIds, newStartTime, newEndTime, null);
    if (conflicts.vehicle_conflicts.length > 0 || conflicts.worker_conflicts.length > 0) {
      const error = new Error('CONFLICT');
      error.conflicts = conflicts;
      throw error;
    }

    const newId = uuidv4();
    db.prepare(`
      INSERT INTO dispatches (id, order_id, vehicle_id, workers, status, start_time, end_time, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(newId, dispatch.order_id, newVehicleId, JSON.stringify(newWorkerIds), 'pending', newStartTime, newEndTime, dispatch.notes);

    updateWorkerStatus(db, newWorkerIds, 'busy');
    updateVehicleStatus(db, newVehicleId, 'busy');

    return newId;
  });

  try {
    const newId = tx();
    const newDispatch = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(newId);
    res.json(buildDispatchResponse(newDispatch));
  } catch (e) {
    if (e.message === 'CONFLICT') {
      return res.status(409).json({
        error: '改派后存在时间冲突',
        vehicle_conflicts: e.conflicts.vehicle_conflicts,
        worker_conflicts: e.conflicts.worker_conflicts
      });
    }
    console.error(e);
    res.status(500).json({ error: '改派失败' });
  }
});

module.exports = router;
