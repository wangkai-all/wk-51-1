const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();
const dbPath = path.join(__dirname, '..', '..', 'data', 'moving.db');
const db = new Database(dbPath);

const VALID_TYPES = ['large_item', 'overtime', 'other'];

function updateOrderAmounts(orderId) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!order) return;

  const estimate = db.prepare('SELECT total_price FROM estimates WHERE id = ?').get(order.estimate_id);
  const estimateTotal = estimate ? estimate.total_price : 0;

  const confirmedExtras = db.prepare(
    "SELECT COALESCE(SUM(total_price), 0) as total FROM extras WHERE order_id = ? AND status = 'confirmed'"
  ).get(orderId);
  const extrasTotal = confirmedExtras.total;

  const finalAmount = estimateTotal + extrasTotal;
  const balanceAmount = finalAmount - order.deposit_amount;

  const now = new Date().toISOString();
  let newStatus = order.status;
  if (order.status === 'completed') {
    newStatus = 'pending_balance';
  }

  db.prepare(
    'UPDATE orders SET final_amount = ?, balance_amount = ?, status = ?, updated_at = ? WHERE id = ?'
  ).run(finalAmount, balanceAmount, newStatus, now, orderId);
}

router.post('/', (req, res) => {
  const { order_id, type, description, quantity, unit_price } = req.body;

  if (!order_id || !type) {
    return res.status(400).json({ error: '缺少必要参数: order_id, type' });
  }

  if (!VALID_TYPES.includes(type)) {
    return res.status(400).json({ error: 'type 非法，必须是 large_item, overtime 或 other' });
  }

  const qty = quantity !== undefined ? quantity : 1;
  const price = unit_price !== undefined ? unit_price : 0;

  if (typeof qty !== 'number' || qty <= 0) {
    return res.status(400).json({ error: 'quantity 必须是正数' });
  }

  if (typeof price !== 'number' || price < 0) {
    return res.status(400).json({ error: 'unit_price 不能是负数' });
  }

  const order = db.prepare('SELECT id FROM orders WHERE id = ?').get(order_id);
  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  const id = uuidv4();
  const total_price = qty * price;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO extras (id, order_id, type, description, quantity, unit_price, total_price, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `).run(id, order_id, type, description, qty, price, total_price, now);

  const extra = db.prepare('SELECT * FROM extras WHERE id = ?').get(id);
  res.status(201).json(extra);
});

router.get('/', (req, res) => {
  const { order_id, status } = req.query;
  let sql = 'SELECT * FROM extras WHERE 1=1';
  const params = [];

  if (order_id) {
    sql += ' AND order_id = ?';
    params.push(order_id);
  }
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }

  sql += ' ORDER BY created_at DESC';
  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

router.get('/:id', (req, res) => {
  const { id } = req.params;
  const extra = db.prepare('SELECT * FROM extras WHERE id = ?').get(id);

  if (!extra) {
    return res.status(404).json({ error: '增项不存在' });
  }

  res.json(extra);
});

router.put('/:id/confirm', (req, res) => {
  const { id } = req.params;
  const { confirmed_by } = req.body;

  if (!confirmed_by) {
    return res.status(400).json({ error: '缺少必要参数: confirmed_by' });
  }

  const extra = db.prepare('SELECT * FROM extras WHERE id = ?').get(id);
  if (!extra) {
    return res.status(404).json({ error: '增项不存在' });
  }

  if (extra.status !== 'pending') {
    return res.status(400).json({ error: '增项状态非法，只有 pending 状态才能确认' });
  }

  const now = new Date().toISOString();

  db.prepare(
    "UPDATE extras SET status = 'confirmed', confirmed_by = ?, confirmed_at = ? WHERE id = ?"
  ).run(confirmed_by, now, id);

  updateOrderAmounts(extra.order_id);

  const updated = db.prepare('SELECT * FROM extras WHERE id = ?').get(id);
  res.json(updated);
});

router.put('/:id/reject', (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;

  const extra = db.prepare('SELECT * FROM extras WHERE id = ?').get(id);
  if (!extra) {
    return res.status(404).json({ error: '增项不存在' });
  }

  if (extra.status !== 'pending') {
    return res.status(400).json({ error: '增项状态非法，只有 pending 状态才能拒绝' });
  }

  db.prepare("UPDATE extras SET status = 'rejected' WHERE id = ?").run(id);

  const updated = db.prepare('SELECT * FROM extras WHERE id = ?').get(id);
  if (reason) {
    updated.reject_reason = reason;
  }
  res.json(updated);
});

router.delete('/:id', (req, res) => {
  const { id } = req.params;

  const extra = db.prepare('SELECT * FROM extras WHERE id = ?').get(id);
  if (!extra) {
    return res.status(404).json({ error: '增项不存在' });
  }

  if (extra.status !== 'pending') {
    return res.status(400).json({ error: '增项状态非法，只有 pending 状态才能删除' });
  }

  db.prepare('DELETE FROM extras WHERE id = ?').run(id);
  res.json({ message: '删除成功' });
});

module.exports = router;
