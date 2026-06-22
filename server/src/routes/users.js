const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const router = express.Router();

const dbPath = path.join(__dirname, '../../data/moving.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const initDemoUsers = () => {
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount > 0) return;

  const saltRounds = 10;
  const demoUsers = [
    { username: 'admin', password: 'admin123', role: 'admin', name: '系统管理员', phone: '13800000001' },
    { username: 'dispatcher', password: 'disp123', role: 'dispatcher', name: '调度员小王', phone: '13800000002' },
    { username: 'worker1', password: 'work123', role: 'worker', name: '工人张师傅', phone: '13800000003' },
    { username: 'customer1', password: 'cust123', role: 'customer', name: '客户李先生', phone: '13800000004' }
  ];

  const insert = db.prepare('INSERT INTO users (id, username, password, role, name, phone) VALUES (?, ?, ?, ?, ?, ?)');
  const insertWorker = db.prepare('INSERT INTO workers (id, user_id, skills, status) VALUES (?, ?, ?, ?)');
  const tx = db.transaction((users) => {
    for (const u of users) {
      const hashedPassword = bcrypt.hashSync(u.password, saltRounds);
      const id = uuidv4();
      insert.run(id, u.username, hashedPassword, u.role, u.name, u.phone);
      if (u.role === 'worker') {
        insertWorker.run(uuidv4(), id, JSON.stringify(['搬家', '拆装家具']), 'available');
      }
    }
  });
  tx(demoUsers);
  console.log('演示用户初始化完成');
};

initDemoUsers();

router.post('/login', (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: '用户名和密码不能为空' });
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    const valid = bcrypt.compareSync(password, user.password);
    if (!valid) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    const token = 'mock-jwt-' + uuidv4();
    res.json({
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        phone: user.phone
      },
      token
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '登录失败' });
  }
});

router.post('/register', (req, res) => {
  try {
    const { username, password, role, name, phone } = req.body;
    if (!username || !password || !role) {
      return res.status(400).json({ error: '用户名、密码和角色不能为空' });
    }

    const validRoles = ['customer', 'worker', 'dispatcher', 'admin'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ error: '无效的角色' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existing) {
      return res.status(400).json({ error: '用户名已存在' });
    }

    const saltRounds = 10;
    const hashedPassword = bcrypt.hashSync(password, saltRounds);
    const id = uuidv4();

    const insert = db.prepare('INSERT INTO users (id, username, password, role, name, phone) VALUES (?, ?, ?, ?, ?, ?)');
    insert.run(id, username, hashedPassword, role, name || null, phone || null);

    if (role === 'worker') {
      const insertWorker = db.prepare('INSERT INTO workers (id, user_id, skills, status) VALUES (?, ?, ?, ?)');
      insertWorker.run(uuidv4(), id, JSON.stringify([]), 'available');
    }

    const user = db.prepare('SELECT id, username, name, role, phone FROM users WHERE id = ?').get(id);
    res.status(201).json(user);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '注册失败' });
  }
});

router.get('/', (req, res) => {
  try {
    const { role } = req.query;
    let sql = 'SELECT id, username, name, role, phone, created_at FROM users';
    const params = [];
    if (role) {
      sql += ' WHERE role = ?';
      params.push(role);
    }
    const users = db.prepare(sql).all(...params);
    res.json(users);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取用户列表失败' });
  }
});

router.get('/workers/available', (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT w.id, w.user_id, u.name, u.phone, w.skills, w.status
      FROM workers w
      JOIN users u ON w.user_id = u.id
      WHERE w.status = 'available'
    `).all();

    const workers = rows.map(row => ({
      id: row.id,
      user_id: row.user_id,
      name: row.name,
      phone: row.phone,
      skills: typeof row.skills === 'string' ? JSON.parse(row.skills) : row.skills || [],
      status: row.status
    }));

    res.json(workers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取可用工人列表失败' });
  }
});

router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const user = db.prepare('SELECT id, username, name, role, phone, created_at FROM users WHERE id = ?').get(id);
    if (!user) {
      return res.status(404).json({ error: '用户不存在' });
    }
    res.json(user);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取用户详情失败' });
  }
});

module.exports = router;
