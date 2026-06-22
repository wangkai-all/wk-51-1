const express = require('express');
const Database = require('better-sqlite3');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const router = express.Router();
const db = new Database(path.join(__dirname, '..', '..', 'data', 'moving.db'));

const PRICING_RULES = {
  BASE_PRICE: 200,
  DISTANCE_PRICE_PER_KM: 8,
  FLOOR_PRICE_NO_ELEVATOR: 50,
  FLOOR_PRICE_WITH_ELEVATOR: 10,
  LARGE_ITEMS: {
    piano: 300,
    fridge: 150,
    washing_machine: 80,
    air_conditioner: 120,
    wardrobe: 100,
    bed: 80,
    sofa: 120,
    tv: 60,
    dining_table: 70,
    bookshelf: 90
  },
  DISASSEMBLY_ITEMS: {
    wardrobe: 80,
    bed: 60,
    air_conditioner: 150,
    tv: 50,
    bookshelf: 70
  }
};

function calculatePrice(estimateData) {
  const {
    distance_km,
    from_floor,
    to_floor,
    from_elevator,
    to_elevator,
    large_items,
    disassembly_items
  } = estimateData;

  const base_price = PRICING_RULES.BASE_PRICE;

  const distance_price = distance_km * PRICING_RULES.DISTANCE_PRICE_PER_KM;

  let from_floors_to_charge = 0;
  if (!from_elevator) {
    from_floors_to_charge = from_floor || 0;
  } else {
    from_floors_to_charge = Math.max(0, (from_floor || 0) - 1);
  }

  let to_floors_to_charge = 0;
  if (!to_elevator) {
    to_floors_to_charge = to_floor || 0;
  } else {
    to_floors_to_charge = Math.max(0, (to_floor || 0) - 1);
  }

  let floor_price = 0;
  if (!from_elevator) {
    floor_price += from_floors_to_charge * PRICING_RULES.FLOOR_PRICE_NO_ELEVATOR;
  } else {
    floor_price += from_floors_to_charge * PRICING_RULES.FLOOR_PRICE_WITH_ELEVATOR;
  }

  if (!to_elevator) {
    floor_price += to_floors_to_charge * PRICING_RULES.FLOOR_PRICE_NO_ELEVATOR;
  } else {
    floor_price += to_floors_to_charge * PRICING_RULES.FLOOR_PRICE_WITH_ELEVATOR;
  }

  let large_item_price = 0;
  const items = Array.isArray(large_items) ? large_items : [];
  for (const item of items) {
    if (PRICING_RULES.LARGE_ITEMS[item]) {
      large_item_price += PRICING_RULES.LARGE_ITEMS[item];
    }
  }

  let disassembly_price = 0;
  const dItems = Array.isArray(disassembly_items) ? disassembly_items : [];
  for (const item of dItems) {
    if (PRICING_RULES.DISASSEMBLY_ITEMS[item]) {
      disassembly_price += PRICING_RULES.DISASSEMBLY_ITEMS[item];
    }
  }

  const total_price = base_price + distance_price + floor_price + large_item_price + disassembly_price;

  return {
    base_price,
    distance_price,
    floor_price,
    large_item_price,
    disassembly_price,
    total_price
  };
}

function parseEstimate(row) {
  if (!row) return null;
  return {
    ...row,
    from_elevator: row.from_elevator === 1,
    to_elevator: row.to_elevator === 1,
    large_items: JSON.parse(row.large_items || '[]'),
    disassembly_items: JSON.parse(row.disassembly_items || '[]')
  };
}

router.post('/calculate', (req, res) => {
  const {
    distance_km,
    from_floor,
    to_floor,
    from_elevator,
    to_elevator,
    large_items,
    disassembly_items
  } = req.body;

  if (distance_km === undefined) {
    return res.status(400).json({ error: '缺少必要参数: distance_km' });
  }

  const prices = calculatePrice({
    distance_km,
    from_floor: from_floor || 0,
    to_floor: to_floor || 0,
    from_elevator: from_elevator || false,
    to_elevator: to_elevator || false,
    large_items: large_items || [],
    disassembly_items: disassembly_items || []
  });

  res.json(prices);
});

router.post('/', (req, res) => {
  const {
    customer_id,
    from_address,
    to_address,
    distance_km,
    from_floor,
    to_floor,
    from_elevator,
    to_elevator,
    large_items,
    disassembly_items
  } = req.body;

  if (!customer_id) return res.status(400).json({ error: '缺少必要参数: customer_id' });
  if (!from_address) return res.status(400).json({ error: '缺少必要参数: from_address' });
  if (!to_address) return res.status(400).json({ error: '缺少必要参数: to_address' });
  if (distance_km === undefined) return res.status(400).json({ error: '缺少必要参数: distance_km' });

  const id = uuidv4();
  const prices = calculatePrice({
    distance_km,
    from_floor: from_floor || 0,
    to_floor: to_floor || 0,
    from_elevator: from_elevator || false,
    to_elevator: to_elevator || false,
    large_items: large_items || [],
    disassembly_items: disassembly_items || []
  });

  const stmt = db.prepare(`
    INSERT INTO estimates (
      id, customer_id, from_address, to_address, distance_km,
      from_floor, to_floor, from_elevator, to_elevator,
      large_items, disassembly_items,
      base_price, distance_price, floor_price, large_item_price,
      disassembly_price, total_price, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `);

  stmt.run(
    id,
    customer_id,
    from_address,
    to_address,
    distance_km,
    from_floor || 0,
    to_floor || 0,
    (from_elevator || false) ? 1 : 0,
    (to_elevator || false) ? 1 : 0,
    JSON.stringify(large_items || []),
    JSON.stringify(disassembly_items || []),
    prices.base_price,
    prices.distance_price,
    prices.floor_price,
    prices.large_item_price,
    prices.disassembly_price,
    prices.total_price
  );

  const row = db.prepare('SELECT * FROM estimates WHERE id = ?').get(id);
  res.status(201).json(parseEstimate(row));
});

router.get('/', (req, res) => {
  const { customer_id, status } = req.query;

  let sql = 'SELECT * FROM estimates WHERE 1=1';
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

  const rows = db.prepare(sql).all(...params);
  res.json(rows.map(parseEstimate));
});

router.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM estimates WHERE id = ?').get(req.params.id);
  if (!row) {
    return res.status(404).json({ error: '估价不存在' });
  }
  res.json(parseEstimate(row));
});

router.put('/:id/review', (req, res) => {
  const { status, reviewer_id, review_note, adjusted_price } = req.body;

  if (!status) {
    return res.status(400).json({ error: '缺少必要参数: status' });
  }
  if (!['confirmed', 'rejected'].includes(status)) {
    return res.status(400).json({ error: "status 必须是 confirmed 或 rejected" });
  }
  if (!reviewer_id) {
    return res.status(400).json({ error: '缺少必要参数: reviewer_id' });
  }

  const existing = db.prepare('SELECT * FROM estimates WHERE id = ?').get(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: '估价不存在' });
  }

  let total_price = existing.total_price;
  if (status === 'confirmed' && adjusted_price !== undefined) {
    total_price = adjusted_price;
  }

  const stmt = db.prepare(`
    UPDATE estimates
    SET status = ?, reviewer_id = ?, review_note = ?, total_price = ?
    WHERE id = ?
  `);
  stmt.run(status, reviewer_id, review_note || null, total_price, req.params.id);

  const row = db.prepare('SELECT * FROM estimates WHERE id = ?').get(req.params.id);
  res.json(parseEstimate(row));
});

router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM estimates WHERE id = ?').get(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: '估价不存在' });
  }

  const {
    from_address,
    to_address,
    distance_km,
    from_floor,
    to_floor,
    from_elevator,
    to_elevator,
    large_items,
    disassembly_items
  } = req.body;

  const updatedData = {
    from_address: from_address !== undefined ? from_address : existing.from_address,
    to_address: to_address !== undefined ? to_address : existing.to_address,
    distance_km: distance_km !== undefined ? distance_km : existing.distance_km,
    from_floor: from_floor !== undefined ? from_floor : existing.from_floor,
    to_floor: to_floor !== undefined ? to_floor : existing.to_floor,
    from_elevator: from_elevator !== undefined ? from_elevator : existing.from_elevator === 1,
    to_elevator: to_elevator !== undefined ? to_elevator : existing.to_elevator === 1,
    large_items: large_items !== undefined ? large_items : JSON.parse(existing.large_items || '[]'),
    disassembly_items: disassembly_items !== undefined ? disassembly_items : JSON.parse(existing.disassembly_items || '[]')
  };

  const prices = calculatePrice(updatedData);

  const stmt = db.prepare(`
    UPDATE estimates
    SET from_address = ?, to_address = ?, distance_km = ?,
        from_floor = ?, to_floor = ?, from_elevator = ?, to_elevator = ?,
        large_items = ?, disassembly_items = ?,
        base_price = ?, distance_price = ?, floor_price = ?, large_item_price = ?,
        disassembly_price = ?, total_price = ?
    WHERE id = ?
  `);

  stmt.run(
    updatedData.from_address,
    updatedData.to_address,
    updatedData.distance_km,
    updatedData.from_floor,
    updatedData.to_floor,
    updatedData.from_elevator ? 1 : 0,
    updatedData.to_elevator ? 1 : 0,
    JSON.stringify(updatedData.large_items),
    JSON.stringify(updatedData.disassembly_items),
    prices.base_price,
    prices.distance_price,
    prices.floor_price,
    prices.large_item_price,
    prices.disassembly_price,
    prices.total_price,
    req.params.id
  );

  const row = db.prepare('SELECT * FROM estimates WHERE id = ?').get(req.params.id);
  res.json(parseEstimate(row));
});

module.exports = router;
