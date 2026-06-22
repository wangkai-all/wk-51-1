const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();
const dbPath = path.join(__dirname, '..', '..', 'data', 'moving.db');
const db = new Database(dbPath);

function formatClaim(row) {
  if (!row) return null;
  return {
    ...row,
    photos: row.photos ? JSON.parse(row.photos) : []
  };
}

router.post('/', (req, res) => {
  const { order_id, customer_id, type, description, photos } = req.body;

  if (!order_id || !customer_id || !type || !description) {
    return res.status(400).json({ error: '缺少必要参数: order_id, customer_id, type, description' });
  }

  const order = db.prepare('SELECT status, customer_id FROM orders WHERE id = ?').get(order_id);
  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  if (order.status !== 'paid') {
    return res.status(400).json({ error: '订单状态非法，只有 paid 状态的订单才能申请理赔' });
  }

  if (order.customer_id !== customer_id) {
    return res.status(400).json({ error: '只能为自己的订单申请理赔' });
  }

  const customer = db.prepare('SELECT id FROM users WHERE id = ?').get(customer_id);
  if (!customer) {
    return res.status(404).json({ error: '用户不存在' });
  }

  const id = uuidv4();
  const now = new Date().toISOString();
  const photosJson = photos ? JSON.stringify(photos) : JSON.stringify([]);

  db.prepare(`
    INSERT INTO claims (id, order_id, customer_id, type, description, photos, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
  `).run(id, order_id, customer_id, type, description, photosJson, now);

  const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(id);
  res.status(201).json(formatClaim(claim));
});

router.get('/', (req, res) => {
  const { order_id, status } = req.query;
  let sql = 'SELECT * FROM claims WHERE 1=1';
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
  res.json(rows.map(formatClaim));
});

router.get('/:id', (req, res) => {
  const { id } = req.params;
  const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(id);

  if (!claim) {
    return res.status(404).json({ error: '理赔申请不存在' });
  }

  res.json(formatClaim(claim));
});

router.put('/:id/process', (req, res) => {
  const { id } = req.params;

  const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(id);
  if (!claim) {
    return res.status(404).json({ error: '理赔申请不存在' });
  }

  if (claim.status !== 'pending') {
    return res.status(400).json({ error: '理赔状态非法，只有 pending 状态才能开始处理' });
  }

  db.prepare("UPDATE claims SET status = 'processing' WHERE id = ?").run(id);

  const updated = db.prepare('SELECT * FROM claims WHERE id = ?').get(id);
  res.json(formatClaim(updated));
});

router.put('/:id/resolve', (req, res) => {
  const { id } = req.params;
  const { resolution } = req.body;

  if (!resolution) {
    return res.status(400).json({ error: '缺少必要参数: resolution' });
  }

  const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(id);
  if (!claim) {
    return res.status(404).json({ error: '理赔申请不存在' });
  }

  if (!['pending', 'processing'].includes(claim.status)) {
    return res.status(400).json({ error: '理赔状态非法，只有 pending 或 processing 状态才能解决' });
  }

  db.prepare("UPDATE claims SET status = 'resolved', resolution = ? WHERE id = ?").run(resolution, id);

  const updated = db.prepare('SELECT * FROM claims WHERE id = ?').get(id);
  res.json(formatClaim(updated));
});

router.put('/:id/reject', (req, res) => {
  const { id } = req.params;
  const { resolution } = req.body;

  if (!resolution) {
    return res.status(400).json({ error: '缺少必要参数: resolution' });
  }

  const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(id);
  if (!claim) {
    return res.status(404).json({ error: '理赔申请不存在' });
  }

  if (!['pending', 'processing'].includes(claim.status)) {
    return res.status(400).json({ error: '理赔状态非法，只有 pending 或 processing 状态才能拒绝' });
  }

  db.prepare("UPDATE claims SET status = 'rejected', resolution = ? WHERE id = ?").run(resolution, id);

  const updated = db.prepare('SELECT * FROM claims WHERE id = ?').get(id);
  res.json(formatClaim(updated));
});

module.exports = router;
