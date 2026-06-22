const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.json({
    message: '搬家公司后端服务 API',
    version: '1.0.0',
    endpoints: {
      users: '/api/users',
      vehicles: '/api/vehicles',
      workers: '/api/workers',
      estimates: '/api/estimates',
      orders: '/api/orders',
      dispatches: '/api/dispatches',
      fulfillments: '/api/fulfillments',
      extras: '/api/extras',
      reviews: '/api/reviews',
      claims: '/api/claims',
      dashboard: '/api/dashboard'
    }
  });
});

const usersRouter = require('./src/routes/users');
const vehiclesRouter = require('./src/routes/vehicles');
const workersRouter = require('./src/routes/workers');
const estimatesRouter = require('./src/routes/estimates');
const ordersRouter = require('./src/routes/orders');
const dispatchesRouter = require('./src/routes/dispatches');
const fulfillmentsRouter = require('./src/routes/fulfillments');
const extrasRouter = require('./src/routes/extras');
const reviewsRouter = require('./src/routes/reviews');
const claimsRouter = require('./src/routes/claims');
const dashboardRouter = require('./src/routes/dashboard');

app.use('/api/users', usersRouter);
app.use('/api/vehicles', vehiclesRouter);
app.use('/api/workers', workersRouter);
app.use('/api/estimates', estimatesRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/dispatches', dispatchesRouter);
app.use('/api/fulfillments', fulfillmentsRouter);
app.use('/api/extras', extrasRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/claims', claimsRouter);
app.use('/api/dashboard', dashboardRouter);

app.use((req, res) => {
  res.status(404).json({ error: '接口不存在' });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: '服务器内部错误' });
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});

module.exports = app;
