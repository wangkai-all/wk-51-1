import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login.jsx'
import MainLayout from './layouts/MainLayout.jsx'
import EstimateForm from './pages/customer/EstimateForm.jsx'
import EstimateList from './pages/customer/EstimateList.jsx'
import OrderList from './pages/customer/OrderList.jsx'
import OrderDetail from './pages/customer/OrderDetail.jsx'
import Dashboard from './pages/dispatcher/Dashboard.jsx'
import OrderDispatch from './pages/dispatcher/OrderDispatch.jsx'
import TaskList from './pages/worker/TaskList.jsx'
import Fulfillment from './pages/worker/Fulfillment.jsx'
import OperationsDashboard from './pages/admin/OperationsDashboard.jsx'

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<MainLayout />}>
        <Route index element={<Navigate to="/login" replace />} />
        <Route path="customer/estimate-form" element={<EstimateForm />} />
        <Route path="customer/estimate-list" element={<EstimateList />} />
        <Route path="customer/order-list" element={<OrderList />} />
        <Route path="customer/order-detail/:id" element={<OrderDetail />} />
        <Route path="dispatcher/dashboard" element={<Dashboard />} />
        <Route path="dispatcher/order-dispatch" element={<OrderDispatch />} />
        <Route path="worker/task-list" element={<TaskList />} />
        <Route path="worker/fulfillment/:id" element={<Fulfillment />} />
        <Route path="admin/operations-dashboard" element={<OperationsDashboard />} />
      </Route>
    </Routes>
  )
}

export default App
