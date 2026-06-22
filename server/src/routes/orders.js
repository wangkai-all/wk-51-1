const express = require('express');
const Database = require('better-sqlite3');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const router = express.Router();

const dbPath = path.join(__dirname, '../../data/moving.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const STATUS_FLOW = {
  pending_deposit: ['deposit_paid', 'cancelled'],
  deposit_paid: ['scheduled', 'cancelled'],
  scheduled: ['dispatched', 'cancelled'],
  dispatched: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: ['pending_balance', 'paid'],
  pending_balance: ['paid'],
  paid: [],
  cancelled: []
};

const DEPOSIT_RATIO = 0.3;
const MAX_RESCHEDULE = 2;
const RESCHEDULE_CUTOFF_HOURS = 24;
const CANCELLATION_PENALTY = { before_24h: 0, within_24h: 0.2, started: 0.5 };

function isValidTransition(currentStatus, nextStatus) {
  const allowed = STATUS_FLOW[currentStatus] || [];
  return allowed.includes(nextStatus);
}

function parseJsonFields(obj, fields) {
  if (!obj) return obj;
  const result = { ...obj };
  fields.forEach(field => {
    if (result[field] !== null && result[field] !== undefined) {
      try {
        result[field] = JSON.parse(result[field]);
      } catch (e) {
        // keep original if parse fails
      }
    }
  });
  return result;
}

function getOrderWithDetails(orderId) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!order) return null;

  const parsedOrder = parseJsonFields(order, []);

  const estimate = db.prepare('SELECT * FROM estimates WHERE id = ?').get(parsedOrder.estimate_id);
  parsedOrder.estimate = estimate ? parseJsonFields(estimate, ['large_items', 'disassembly_items']) : null;

  const extras = db.prepare("SELECT * FROM extras WHERE order_id = ? AND status = 'confirmed'").all(orderId);
  parsedOrder.extras = extras.map(e => parseJsonFields(e, []));

  const extrasTotal = parsedOrder.extras.reduce((sum, e) => sum + (e.total_price || 0), 0);
  parsedOrder.extras_total = extrasTotal;

  const dispatches = db.prepare('SELECT * FROM dispatches WHERE order_id = ?').all(orderId);
  parsedOrder.dispatches = dispatches.map(d => parseJsonFields(d, ['workers']));

  return parsedOrder;
}

router.post('/', (req, res) => {
  const { estimate_id } = req.body;

  if (!estimate_id) {
    return res.status(400).json({ error: 'estimate_id 是必填项' });
  }

  const estimate = db.prepare('SELECT * FROM estimates WHERE id = ?').get(estimate_id);
  if (!estimate) {
    return res.status(404).json({ error: '估价不存在' });
  }

  const totalPrice = estimate.total_price || 0;
  const depositAmount = Number((totalPrice * DEPOSIT_RATIO).toFixed(2));
  const balanceAmount = Number((totalPrice - depositAmount).toFixed(2));

  const orderId = uuidv4();
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19);

  const stmt = db.prepare(`
    INSERT INTO orders (
      id, estimate_id, customer_id, status,
      deposit_amount, balance_amount, final_amount,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    orderId,
    estimate_id,
    estimate.customer_id,
    'pending_deposit',
    depositAmount,
    balanceAmount,
    totalPrice,
    now,
    now
  );

  const order = getOrderWithDetails(orderId);
  res.status(201).json(order);
});

router.get('/', (req, res) => {
  const { customer_id, status } = req.query;

  let sql = 'SELECT * FROM orders WHERE 1=1';
  const params = [];

  if (customer_id) {
    sql += ' AND customer_id = ?';
    params.push(customer_id);
  }

  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }

  sql += ' ORDER BY created_at DESC';

  const orders = db.prepare(sql).all(...params).map(o => getOrderWithDetails(o.id));
  res.json(orders);
});

router.get('/:id', (req, res) => {
  const order = getOrderWithDetails(req.params.id);
  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }
  res.json(order);
});

router.post('/:id/pay-deposit', (req, res) => {
  const orderId = req.params.id;
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);

  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  if (!isValidTransition(order.status, 'deposit_paid')) {
    return res.status(400).json({ error: `当前状态 ${order.status} 无法支付定金` });
  }

  const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
  db.prepare("UPDATE orders SET status = 'deposit_paid', updated_at = ? WHERE id = ?").run(now, orderId);

  const updatedOrder = getOrderWithDetails(orderId);
  res.json(updatedOrder);
});

router.post('/:id/schedule', (req, res) => {
  const orderId = req.params.id;
  const { scheduled_date, scheduled_start_time, scheduled_end_time } = req.body;

  if (!scheduled_date || !scheduled_start_time || !scheduled_end_time) {
    return res.status(400).json({ error: 'scheduled_date, scheduled_start_time, scheduled_end_time 都是必填项' });
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);

  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  if (!isValidTransition(order.status, 'scheduled')) {
    return res.status(400).json({ error: `当前状态 ${order.status} 无法预约` });
  }

  const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
  db.prepare(`
    UPDATE orders
    SET status = 'scheduled', scheduled_date = ?, scheduled_start_time = ?, scheduled_end_time = ?, updated_at = ?
    WHERE id = ?
  `).run(scheduled_date, scheduled_start_time, scheduled_end_time, now, orderId);

  const updatedOrder = getOrderWithDetails(orderId);
  res.json(updatedOrder);
});

router.post('/:id/reschedule', (req, res) => {
  const orderId = req.params.id;
  const { scheduled_date, scheduled_start_time, scheduled_end_time } = req.body;

  if (!scheduled_date || !scheduled_start_time || !scheduled_end_time) {
    return res.status(400).json({ error: 'scheduled_date, scheduled_start_time, scheduled_end_time 都是必填项' });
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);

  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  if (order.reschedule_count >= MAX_RESCHEDULE) {
    return res.status(400).json({ error: `改期次数已达上限 (${MAX_RESCHEDULE} 次)` });
  }

  if (!order.scheduled_date || !order.scheduled_start_time) {
    return res.status(400).json({ error: '订单尚未预约，无法改期' });
  }

  const scheduledDateTime = new Date(`${order.scheduled_date}T${order.scheduled_start_time}`);
  const now = new Date();
  const hoursDiff = (scheduledDateTime - now) / (1000 * 60 * 60);

  if (hoursDiff < RESCHEDULE_CUTOFF_HOURS) {
    return res.status(400).json({ error: `距离预约时间不足 ${RESCHEDULE_CUTOFF_HOURS} 小时，无法改期` });
  }

  if (!['scheduled', 'dispatched'].includes(order.status)) {
    return res.status(400).json({ error: `当前状态 ${order.status} 无法改期` });
  }

  const nowStr = now.toISOString().replace('T', ' ').substring(0, 19);
  db.prepare(`
    UPDATE orders
    SET status = 'scheduled', scheduled_date = ?, scheduled_start_time = ?, scheduled_end_time = ?,
        reschedule_count = reschedule_count + 1, updated_at = ?
    WHERE id = ?
  `).run(scheduled_date, scheduled_start_time, scheduled_end_time, nowStr, orderId);

  const updatedOrder = getOrderWithDetails(orderId);
  res.json(updatedOrder);
});

router.post('/:id/cancel', (req, res) => {
  const orderId = req.params.id;
  const { reason } = req.body;

  if (!reason) {
    return res.status(400).json({ error: '取消原因 reason 是必填项' });
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);

  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  if (!isValidTransition(order.status, 'cancelled')) {
    return res.status(400).json({ error: `当前状态 ${order.status} 无法取消` });
  }

  let penaltyRatio;
  const now = new Date();

  if (order.status === 'in_progress' || order.actual_start_time) {
    penaltyRatio = CANCELLATION_PENALTY.started;
  } else if (order.scheduled_date && order.scheduled_start_time) {
    const scheduledDateTime = new Date(`${order.scheduled_date}T${order.scheduled_start_time}`);
    const hoursDiff = (scheduledDateTime - now) / (1000 * 60 * 60);
    penaltyRatio = hoursDiff >= 24 ? CANCELLATION_PENALTY.before_24h : CANCELLATION_PENALTY.within_24h;
  } else {
    penaltyRatio = CANCELLATION_PENALTY.before_24h;
  }

  const penaltyAmount = Number((order.deposit_amount * penaltyRatio).toFixed(2));
  const refundAmount = Number((order.deposit_amount - penaltyAmount).toFixed(2));

  const nowStr = now.toISOString().replace('T', ' ').substring(0, 19);
  db.prepare(`
    UPDATE orders
    SET status = 'cancelled', cancellation_reason = ?, updated_at = ?
    WHERE id = ?
  `).run(reason, nowStr, orderId);

  const updatedOrder = getOrderWithDetails(orderId);
  updatedOrder.cancellation_penalty = penaltyAmount;
  updatedOrder.refund_amount = refundAmount;
  res.json(updatedOrder);
});

router.post('/:id/start', (req, res) => {
  const orderId = req.params.id;
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);

  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  if (!isValidTransition(order.status, 'in_progress')) {
    return res.status(400).json({ error: `当前状态 ${order.status} 无法开始作业` });
  }

  const now = new Date();
  const nowStr = now.toISOString().replace('T', ' ').substring(0, 19);
  db.prepare(`
    UPDATE orders
    SET status = 'in_progress', actual_start_time = ?, updated_at = ?
    WHERE id = ?
  `).run(nowStr, nowStr, orderId);

  const updatedOrder = getOrderWithDetails(orderId);
  res.json(updatedOrder);
});

router.post('/:id/complete', (req, res) => {
  const orderId = req.params.id;
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);

  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  if (!isValidTransition(order.status, 'completed')) {
    return res.status(400).json({ error: `当前状态 ${order.status} 无法完成作业` });
  }

  const extras = db.prepare("SELECT * FROM extras WHERE order_id = ? AND status = 'confirmed'").all(orderId);
  const extrasTotal = extras.reduce((sum, e) => sum + (e.total_price || 0), 0);

  const estimate = db.prepare('SELECT * FROM estimates WHERE id = ?').get(order.estimate_id);
  const baseTotal = estimate ? estimate.total_price : 0;
  const finalAmount = Number((baseTotal + extrasTotal).toFixed(2));
  const balanceAmount = Number((finalAmount - order.deposit_amount).toFixed(2));

  const now = new Date();
  const nowStr = now.toISOString().replace('T', ' ').substring(0, 19);

  const nextStatus = balanceAmount > 0 ? 'pending_balance' : 'paid';

  db.prepare(`
    UPDATE orders
    SET status = ?, actual_end_time = ?, final_amount = ?, balance_amount = ?, updated_at = ?
    WHERE id = ?
  `).run(nextStatus, nowStr, finalAmount, balanceAmount, nowStr, orderId);

  const updatedOrder = getOrderWithDetails(orderId);
  res.json(updatedOrder);
});

router.post('/:id/pay-balance', (req, res) => {
  const orderId = req.params.id;
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);

  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  if (!isValidTransition(order.status, 'paid')) {
    return res.status(400).json({ error: `当前状态 ${order.status} 无法支付尾款` });
  }

  const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
  db.prepare("UPDATE orders SET status = 'paid', updated_at = ? WHERE id = ?").run(now, orderId);

  const updatedOrder = getOrderWithDetails(orderId);
  res.json(updatedOrder);
});

module.exports = router;
