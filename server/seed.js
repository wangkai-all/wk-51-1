const Database = require('better-sqlite3');
const path = require('path');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

const dbPath = path.join(__dirname, 'data', 'moving.db');
const db = new Database(dbPath);
db.pragma('foreign_keys = ON');

function seed() {
  console.log('开始初始化种子数据...');

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount > 0) {
    console.log('已存在用户数据，跳过用户初始化');
  } else {
    const insertUser = db.prepare(`
      INSERT INTO users (id, username, password, role, name, phone)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const saltRounds = 10;

    const adminId = uuidv4();
    insertUser.run(adminId, 'admin', bcrypt.hashSync('admin123', saltRounds), 'admin', '系统管理员', '13800000000');
    console.log('创建管理员: admin/admin123');

    const dispatcherId = uuidv4();
    insertUser.run(dispatcherId, 'dispatcher', bcrypt.hashSync('disp123', saltRounds), 'dispatcher', '张调度', '13800000001');
    console.log('创建调度员: dispatcher/disp123');

    const worker1Id = uuidv4();
    insertUser.run(worker1Id, 'worker1', bcrypt.hashSync('work123', saltRounds), 'worker', '李师傅', '13800000002');

    const worker2Id = uuidv4();
    insertUser.run(worker2Id, 'worker2', bcrypt.hashSync('work123', saltRounds), 'worker', '王师傅', '13800000003');

    const worker3Id = uuidv4();
    insertUser.run(worker3Id, 'worker3', bcrypt.hashSync('work123', saltRounds), 'worker', '赵师傅', '13800000004');

    const worker4Id = uuidv4();
    insertUser.run(worker4Id, 'worker4', bcrypt.hashSync('work123', saltRounds), 'worker', '孙师傅', '13800000005');
    console.log('创建4个工人账号: worker1~4/work123');

    const customer1Id = uuidv4();
    insertUser.run(customer1Id, 'customer1', bcrypt.hashSync('cust123', saltRounds), 'customer', '陈先生', '13900000001');

    const customer2Id = uuidv4();
    insertUser.run(customer2Id, 'customer2', bcrypt.hashSync('cust123', saltRounds), 'customer', '刘女士', '13900000002');
    console.log('创建2个客户账号: customer1~2/cust123');

    const insertWorker = db.prepare(`
      INSERT INTO workers (id, user_id, skills, status)
      VALUES (?, ?, ?, 'available')
    `);
    insertWorker.run(uuidv4(), worker1Id, JSON.stringify(['piano', 'fridge', 'disassembly']));
    insertWorker.run(uuidv4(), worker2Id, JSON.stringify(['fragile', 'disassembly']));
    insertWorker.run(uuidv4(), worker3Id, JSON.stringify(['heavy', 'piano']));
    insertWorker.run(uuidv4(), worker4Id, JSON.stringify(['disassembly', 'electronics']));
    console.log('创建4份工人档案');

    const insertVehicle = db.prepare(`
      INSERT INTO vehicles (id, plate_no, capacity, status, driver_id)
      VALUES (?, ?, ?, 'available', ?)
    `);
    insertVehicle.run(uuidv4(), '京A·12345', 4.0, worker1Id);
    insertVehicle.run(uuidv4(), '京B·67890', 2.5, worker2Id);
    insertVehicle.run(uuidv4(), '京C·11111', 5.0, worker3Id);
    console.log('创建3辆车辆');

    const insertEstimate = db.prepare(`
      INSERT INTO estimates (
        id, customer_id, from_address, to_address, distance_km,
        from_floor, to_floor, from_elevator, to_elevator,
        large_items, disassembly_items,
        base_price, distance_price, floor_price, large_item_price, disassembly_price,
        total_price, status, reviewer_id, review_note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const est1Id = uuidv4();
    insertEstimate.run(
      est1Id, customer1Id,
      '北京市朝阳区望京SOHO', '北京市海淀区中关村软件园', 18.5,
      5, 3, 1, 1,
      JSON.stringify(['fridge', 'washing_machine', 'sofa', 'tv']),
      JSON.stringify(['bed', 'tv']),
      200, 148, 60, 390, 110,
      908, 'confirmed', dispatcherId, '价格已确认'
    );

    const est2Id = uuidv4();
    insertEstimate.run(
      est2Id, customer2Id,
      '北京市西城区金融街', '北京市东城区东直门', 12.0,
      3, 6, 0, 0,
      JSON.stringify(['piano', 'wardrobe', 'dining_table']),
      JSON.stringify(['wardrobe']),
      200, 96, 450, 460, 80,
      1286, 'pending', null, null
    );

    const est3Id = uuidv4();
    insertEstimate.run(
      est3Id, customer1Id,
      '北京市丰台区丽泽商务区', '北京市通州区万达', 25.0,
      12, 1, 1, 1,
      JSON.stringify(['air_conditioner', 'bookshelf', 'bed']),
      JSON.stringify(['air_conditioner', 'bookshelf', 'bed']),
      200, 200, 110, 290, 280,
      1080, 'reviewing', dispatcherId, null
    );
    console.log('创建3条估价记录');

    const insertOrder = db.prepare(`
      INSERT INTO orders (
        id, estimate_id, customer_id, status,
        deposit_amount, balance_amount, final_amount,
        scheduled_date, scheduled_start_time, scheduled_end_time,
        actual_start_time, actual_end_time,
        cancellation_reason, reschedule_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const dateStr = tomorrow.toISOString().split('T')[0];

    insertOrder.run(
      uuidv4(), est1Id, customer1Id, 'scheduled',
      272.4, 635.6, 908,
      dateStr, '09:00:00', '12:00:00',
      null, null,
      null, 0
    );

    insertOrder.run(
      uuidv4(), est3Id, customer1Id, 'deposit_paid',
      324, 756, 1080,
      null, null, null,
      null, null,
      null, 0
    );
    console.log('创建2条订单记录');
  }

  console.log('种子数据初始化完成！');
  db.close();
}

seed();
