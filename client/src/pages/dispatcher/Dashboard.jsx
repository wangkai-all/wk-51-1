import React, { useState, useEffect, useCallback } from 'react'
import { Row, Col, Card, Statistic, Typography, message, Button, Spin } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import ReactECharts from 'echarts-for-react'
import request from '../../utils/request.js'

const { Title } = Typography

const statusTextMap = {
  pending: '待处理',
  pending_deposit: '待付定金',
  deposit_paid: '已付定金',
  scheduled: '已预约',
  dispatched: '已派单',
  in_progress: '进行中',
  pending_additional: '待确认增项',
  pending_balance: '待付尾款',
  completed: '已完成',
  paid: '已支付',
  cancelled: '已取消'
}

function Dashboard() {
  const [stats, setStats] = useState({
    total_orders: 0,
    completed_orders: 0,
    on_time_rate: 0,
    total_revenue: 0,
    complaint_count: 0,
    vehicle_utilization: 0
  })
  const [statusData, setStatusData] = useState([])
  const [trendData, setTrendData] = useState([])
  const [loading, setLoading] = useState(false)

  const fetchOverview = useCallback(async () => {
    try {
      const res = await request.get('/dashboard/overview')
      setStats(res.data || stats)
    } catch (err) {
      message.error('获取概览数据失败')
    }
  }, [stats])

  const fetchOrdersByStatus = useCallback(async () => {
    try {
      const res = await request.get('/dashboard/orders-by-status')
      setStatusData(res.data || [])
    } catch (err) {
      message.error('获取订单状态分布失败')
    }
  }, [])

  const fetchOrdersTrend = useCallback(async () => {
    try {
      const res = await request.get('/dashboard/orders-trend')
      setTrendData(res.data || [])
    } catch (err) {
      message.error('获取订单趋势失败')
    }
  }, [])

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      await Promise.all([fetchOverview(), fetchOrdersByStatus(), fetchOrdersTrend()])
    } finally {
      setLoading(false)
    }
  }, [fetchOverview, fetchOrdersByStatus, fetchOrdersTrend])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  const statusPieOption = {
    title: { text: '订单状态分布', left: 'center' },
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { bottom: 0, type: 'scroll' },
    series: [{
      type: 'pie',
      radius: '60%',
      center: ['50%', '50%'],
      data: statusData.map(item => ({
        value: item.count,
        name: statusTextMap[item.status] || item.status
      })),
      emphasis: {
        itemStyle: {
          shadowBlur: 10,
          shadowOffsetX: 0,
          shadowColor: 'rgba(0, 0, 0, 0.5)'
        }
      }
    }]
  }

  const trendLineOption = {
    title: { text: '7天订单趋势', left: 'center' },
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0, data: ['订单数', '完成数'] },
    grid: { left: '3%', right: '4%', bottom: '15%', top: '15%', containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: trendData.map(item => item.date?.slice(5) || '')
    },
    yAxis: { type: 'value' },
    series: [
      {
        name: '订单数',
        type: 'line',
        smooth: true,
        data: trendData.map(item => item.order_count || 0),
        itemStyle: { color: '#1890ff' },
        areaStyle: {}
      },
      {
        name: '完成数',
        type: 'line',
        smooth: true,
        data: trendData.map(item => item.completed_count || 0),
        itemStyle: { color: '#52c41a' },
        areaStyle: {}
      }
    ]
  }

  return (
    <Spin spinning={loading}>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <Title level={4} style={{ margin: 0 }}>调度看板</Title>
          <Button icon={<ReloadOutlined />} onClick={fetchAll} loading={loading}>
            刷新
          </Button>
        </div>

        <Row gutter={16}>
          <Col span={4}>
            <Card>
              <Statistic title="总订单数" value={stats.total_orders} />
            </Card>
          </Col>
          <Col span={4}>
            <Card>
              <Statistic title="已完成订单" value={stats.completed_orders} valueStyle={{ color: '#52c41a' }} />
            </Card>
          </Col>
          <Col span={4}>
            <Card>
              <Statistic
                title="准时率"
                value={Number((stats.on_time_rate * 100).toFixed(2))}
                suffix="%"
                valueStyle={{ color: '#1890ff' }}
              />
            </Card>
          </Col>
          <Col span={4}>
            <Card>
              <Statistic title="总营收" value={stats.total_revenue} prefix="¥" valueStyle={{ color: '#fa8c16' }} />
            </Card>
          </Col>
          <Col span={4}>
            <Card>
              <Statistic title="客诉数" value={stats.complaint_count} valueStyle={{ color: '#cf1322' }} />
            </Card>
          </Col>
          <Col span={4}>
            <Card>
              <Statistic
                title="车辆利用率"
                value={Number((stats.vehicle_utilization * 100).toFixed(2))}
                suffix="%"
                valueStyle={{ color: '#722ed1' }}
              />
            </Card>
          </Col>
        </Row>

        <Row gutter={16} style={{ marginTop: 16 }}>
          <Col span={12}>
            <Card>
              <ReactECharts option={statusPieOption} style={{ height: 350 }} />
            </Card>
          </Col>
          <Col span={12}>
            <Card>
              <ReactECharts option={trendLineOption} style={{ height: 350 }} />
            </Card>
          </Col>
        </Row>
      </div>
    </Spin>
  )
}

export default Dashboard
