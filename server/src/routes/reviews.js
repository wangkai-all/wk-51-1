const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();
const dbPath = path.join(__dirname, '..', '..', 'data', 'moving.db');
const db = new Database(dbPath);

router.post('/', (req, res) => {
  const { order_id, customer_id, rating, comment } = req.body;

  if (!order_id || !customer_id || rating === undefined) {
    return res.status(400).json({ error: '缺少必要参数: order_id, customer_id, rating' });
  }

  if (typeof rating !== 'number' || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'rating 必须是 1-5 之间的整数' });
  }

  const order = db.prepare('SELECT status, customer_id FROM orders WHERE id = ?').get(order_id);
  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  if (order.status !== 'paid') {
    return res.status(400).json({ error: '订单状态非法，只有 paid 状态的订单才能评价' });
  }

  if (order.customer_id !== customer_id) {
    return res.status(400).json({ error: '只能评价自己的订单' });
  }

  const customer = db.prepare('SELECT id FROM users WHERE id = ?').get(customer_id);
  if (!customer) {
    return res.status(404).json({ error: '用户不存在' });
  }

  const id = uuidv4();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO reviews (id, order_id, customer_id, rating, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, order_id, customer_id, rating, comment, now);

  const review = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  res.status(201).json(review);
});

router.get('/', (req, res) => {
  const { order_id, customer_id } = req.query;
  let sql = 'SELECT * FROM reviews WHERE 1=1';
  const params = [];

  if (order_id) {
    sql += ' AND order_id = ?';
    params.push(order_id);
  }
  if (customer_id) {
    sql += ' AND customer_id = ?';
    params.push(customer_id);
  }

  sql += ' ORDER BY created_at DESC';
  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

router.get('/:id', (req, res) => {
  const { id } = req.params;
  const review = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);

  if (!review) {
    return res.status(404).json({ error: '评价不存在' });
  }

  res.json(review);
});

module.exports = router;
