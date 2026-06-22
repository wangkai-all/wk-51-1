const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();

const dbPath = path.join(__dirname, '../../data/moving.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

router.post('/', (req, res) => {
  try {
    const { user_id, skills } = req.body;
    if (!user_id) {
      return res.status(400).json({ error: '用户ID不能为空' });
    }

    const user = db.prepare('SELECT id, role FROM users WHERE id = ?').get(user_id);
    if (!user) {
      return res.status(400).json({ error: '用户不存在' });
    }

    const existing = db.prepare('SELECT id FROM workers WHERE user_id = ?').get(user_id);
    if (existing) {
      return res.status(400).json({ error: '该用户已存在工人档案' });
    }

    const id = uuidv4();
    const skillsStr = skills ? JSON.stringify(skills) : '[]';

    const insert = db.prepare('INSERT INTO workers (id, user_id, skills, status) VALUES (?, ?, ?, ?)');
    insert.run(id, user_id, skillsStr, 'available');

    const row = db.prepare(`
      SELECT w.id, w.user_id, w.skills, w.status, w.created_at, u.name, u.phone
      FROM workers w
      JOIN users u ON w.user_id = u.id
      WHERE w.id = ?
    `).get(id);

    const worker = {
      id: row.id,
      user_id: row.user_id,
      name: row.name,
      phone: row.phone,
      skills: typeof row.skills === 'string' ? JSON.parse(row.skills) : row.skills || [],
      status: row.status,
      created_at: row.created_at
    };

    res.status(201).json(worker);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '创建工人档案失败' });
  }
});

router.get('/', (req, res) => {
  try {
    const { status } = req.query;
    let sql = `
      SELECT w.id, w.user_id, w.skills, w.status, w.created_at, u.name, u.phone
      FROM workers w
      JOIN users u ON w.user_id = u.id
    `;
    const params = [];
    if (status) {
      sql += ' WHERE w.status = ?';
      params.push(status);
    }
    const rows = db.prepare(sql).all(...params);

    const workers = rows.map(row => ({
      id: row.id,
      user_id: row.user_id,
      name: row.name,
      phone: row.phone,
      skills: typeof row.skills === 'string' ? JSON.parse(row.skills) : row.skills || [],
      status: row.status,
      created_at: row.created_at
    }));

    res.json(workers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取工人列表失败' });
  }
});

router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const row = db.prepare(`
      SELECT w.id, w.user_id, w.skills, w.status, w.created_at, u.name, u.phone
      FROM workers w
      JOIN users u ON w.user_id = u.id
      WHERE w.id = ?
    `).get(id);

    if (!row) {
      return res.status(404).json({ error: '工人不存在' });
    }

    const worker = {
      id: row.id,
      user_id: row.user_id,
      name: row.name,
      phone: row.phone,
      skills: typeof row.skills === 'string' ? JSON.parse(row.skills) : row.skills || [],
      status: row.status,
      created_at: row.created_at
    };

    res.json(worker);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取工人详情失败' });
  }
});

router.put('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const { skills, status } = req.body;

    const existing = db.prepare('SELECT * FROM workers WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: '工人不存在' });
    }

    if (status) {
      const validStatuses = ['available', 'busy', 'leave'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: '无效的状态值' });
      }
    }

    const newSkills = skills !== undefined ? JSON.stringify(skills) : existing.skills;
    const newStatus = status !== undefined ? status : existing.status;

    db.prepare('UPDATE workers SET skills = ?, status = ? WHERE id = ?').run(newSkills, newStatus, id);

    const row = db.prepare(`
      SELECT w.id, w.user_id, w.skills, w.status, w.created_at, u.name, u.phone
      FROM workers w
      JOIN users u ON w.user_id = u.id
      WHERE w.id = ?
    `).get(id);

    const worker = {
      id: row.id,
      user_id: row.user_id,
      name: row.name,
      phone: row.phone,
      skills: typeof row.skills === 'string' ? JSON.parse(row.skills) : row.skills || [],
      status: row.status,
      created_at: row.created_at
    };

    res.json(worker);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '更新工人信息失败' });
  }
});

module.exports = router;
