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
    const { plate_no, capacity, driver_id } = req.body;
    if (!plate_no || capacity === undefined || capacity === null) {
      return res.status(400).json({ error: '车牌号和载重不能为空' });
    }

    const existing = db.prepare('SELECT id FROM vehicles WHERE plate_no = ?').get(plate_no);
    if (existing) {
      return res.status(400).json({ error: '车牌号已存在' });
    }

    if (driver_id) {
      const driver = db.prepare('SELECT id FROM users WHERE id = ?').get(driver_id);
      if (!driver) {
        return res.status(400).json({ error: '司机不存在' });
      }
    }

    const id = uuidv4();
    const insert = db.prepare('INSERT INTO vehicles (id, plate_no, capacity, driver_id) VALUES (?, ?, ?, ?)');
    insert.run(id, plate_no, capacity, driver_id || null);

    const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
    res.status(201).json(vehicle);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '创建车辆失败' });
  }
});

router.get('/', (req, res) => {
  try {
    const { status } = req.query;
    let sql = 'SELECT * FROM vehicles';
    const params = [];
    if (status) {
      sql += ' WHERE status = ?';
      params.push(status);
    }
    const vehicles = db.prepare(sql).all(...params);
    res.json(vehicles);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取车辆列表失败' });
  }
});

router.get('/available', (req, res) => {
  try {
    const vehicles = db.prepare("SELECT * FROM vehicles WHERE status = 'available'").all();
    res.json(vehicles);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取可用车辆列表失败' });
  }
});

router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
    if (!vehicle) {
      return res.status(404).json({ error: '车辆不存在' });
    }
    res.json(vehicle);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取车辆详情失败' });
  }
});

router.put('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const { plate_no, capacity, driver_id } = req.body;

    const existing = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: '车辆不存在' });
    }

    if (plate_no && plate_no !== existing.plate_no) {
      const duplicate = db.prepare('SELECT id FROM vehicles WHERE plate_no = ? AND id != ?').get(plate_no, id);
      if (duplicate) {
        return res.status(400).json({ error: '车牌号已存在' });
      }
    }

    if (driver_id) {
      const driver = db.prepare('SELECT id FROM users WHERE id = ?').get(driver_id);
      if (!driver) {
        return res.status(400).json({ error: '司机不存在' });
      }
    }

    const newPlateNo = plate_no !== undefined ? plate_no : existing.plate_no;
    const newCapacity = capacity !== undefined ? capacity : existing.capacity;
    const newDriverId = driver_id !== undefined ? driver_id : existing.driver_id;

    db.prepare('UPDATE vehicles SET plate_no = ?, capacity = ?, driver_id = ? WHERE id = ?')
      .run(newPlateNo, newCapacity, newDriverId, id);

    const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
    res.json(vehicle);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '更新车辆失败' });
  }
});

router.put('/:id/status', (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ error: '状态不能为空' });
    }

    const validStatuses = ['available', 'busy', 'maintenance'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: '无效的状态值' });
    }

    const existing = db.prepare('SELECT id FROM vehicles WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: '车辆不存在' });
    }

    db.prepare('UPDATE vehicles SET status = ? WHERE id = ?').run(status, id);
    const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
    res.json(vehicle);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '更新车辆状态失败' });
  }
});

module.exports = router;
