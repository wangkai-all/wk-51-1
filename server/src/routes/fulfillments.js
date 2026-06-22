const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();
const dbPath = path.join(__dirname, '..', '..', 'data', 'moving.db');
const db = new Database(dbPath);

function formatFulfillment(row) {
  if (!row) return null;
  return {
    ...row,
    item_checked: row.item_checked ? JSON.parse(row.item_checked) : [],
    damage_photos: row.damage_photos ? JSON.parse(row.damage_photos) : []
  };
}

router.post('/check-in', (req, res) => {
  const { order_id, worker_id } = req.body;

  if (!order_id || !worker_id) {
    return res.status(400).json({ error: '缺少必要参数: order_id, worker_id' });
  }

  const order = db.prepare('SELECT status FROM orders WHERE id = ?').get(order_id);
  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  if (!['in_progress', 'dispatched'].includes(order.status)) {
    return res.status(400).json({ error: '订单状态非法，必须是 in_progress 或 dispatched' });
  }

  const worker = db.prepare('SELECT id FROM workers WHERE id = ?').get(worker_id);
  if (!worker) {
    return res.status(404).json({ error: '工人不存在' });
  }

  const id = uuidv4();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO fulfillments (id, order_id, worker_id, check_in_time, status, created_at)
    VALUES (?, ?, ?, ?, 'checked_in', ?)
  `).run(id, order_id, worker_id, now, now);

  const fulfillment = db.prepare('SELECT * FROM fulfillments WHERE id = ?').get(id);
  res.status(201).json(formatFulfillment(fulfillment));
});

router.post('/:id/check-items', (req, res) => {
  const { id } = req.params;
  const { item_checked } = req.body;

  if (!item_checked || !Array.isArray(item_checked)) {
    return res.status(400).json({ error: '缺少必要参数: item_checked (必须是数组)' });
  }

  const fulfillment = db.prepare('SELECT * FROM fulfillments WHERE id = ?').get(id);
  if (!fulfillment) {
    return res.status(404).json({ error: '履约记录不存在' });
  }

  db.prepare('UPDATE fulfillments SET item_checked = ? WHERE id = ?')
    .run(JSON.stringify(item_checked), id);

  const updated = db.prepare('SELECT * FROM fulfillments WHERE id = ?').get(id);
  res.json(formatFulfillment(updated));
});

router.post('/:id/upload-damage', (req, res) => {
  const { id } = req.params;
  const { damage_photos } = req.body;

  if (!damage_photos || !Array.isArray(damage_photos)) {
    return res.status(400).json({ error: '缺少必要参数: damage_photos (必须是数组)' });
  }

  const fulfillment = db.prepare('SELECT * FROM fulfillments WHERE id = ?').get(id);
  if (!fulfillment) {
    return res.status(404).json({ error: '履约记录不存在' });
  }

  const existingPhotos = fulfillment.damage_photos ? JSON.parse(fulfillment.damage_photos) : [];
  const mergedPhotos = [...existingPhotos, ...damage_photos];

  db.prepare('UPDATE fulfillments SET damage_photos = ? WHERE id = ?')
    .run(JSON.stringify(mergedPhotos), id);

  const updated = db.prepare('SELECT * FROM fulfillments WHERE id = ?').get(id);
  res.json(formatFulfillment(updated));
});

router.post('/:id/sign', (req, res) => {
  const { id } = req.params;
  const { customer_signature } = req.body;

  if (!customer_signature) {
    return res.status(400).json({ error: '缺少必要参数: customer_signature' });
  }

  const fulfillment = db.prepare('SELECT * FROM fulfillments WHERE id = ?').get(id);
  if (!fulfillment) {
    return res.status(404).json({ error: '履约记录不存在' });
  }

  db.prepare('UPDATE fulfillments SET customer_signature = ? WHERE id = ?')
    .run(customer_signature, id);

  const updated = db.prepare('SELECT * FROM fulfillments WHERE id = ?').get(id);
  res.json(formatFulfillment(updated));
});

router.post('/:id/check-out', (req, res) => {
  const { id } = req.params;

  const fulfillment = db.prepare('SELECT * FROM fulfillments WHERE id = ?').get(id);
  if (!fulfillment) {
    return res.status(404).json({ error: '履约记录不存在' });
  }

  if (fulfillment.status !== 'checked_in') {
    return res.status(400).json({ error: '履约状态非法，必须是 checked_in 才能签出' });
  }

  const now = new Date().toISOString();

  db.prepare('UPDATE fulfillments SET status = ?, check_out_time = ? WHERE id = ?')
    .run('completed', now, id);

  const updated = db.prepare('SELECT * FROM fulfillments WHERE id = ?').get(id);
  res.json(formatFulfillment(updated));
});

router.get('/', (req, res) => {
  const { order_id, worker_id } = req.query;
  let sql = 'SELECT * FROM fulfillments WHERE 1=1';
  const params = [];

  if (order_id) {
    sql += ' AND order_id = ?';
    params.push(order_id);
  }
  if (worker_id) {
    sql += ' AND worker_id = ?';
    params.push(worker_id);
  }

  sql += ' ORDER BY created_at DESC';
  const rows = db.prepare(sql).all(...params);
  res.json(rows.map(formatFulfillment));
});

router.get('/:id', (req, res) => {
  const { id } = req.params;
  const fulfillment = db.prepare('SELECT * FROM fulfillments WHERE id = ?').get(id);

  if (!fulfillment) {
    return res.status(404).json({ error: '履约记录不存在' });
  }

  res.json(formatFulfillment(fulfillment));
});

module.exports = router;
