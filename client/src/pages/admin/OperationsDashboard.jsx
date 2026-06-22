import React, { useState, useEffect } from 'react'
import {
  Row, Col, Card, Statistic, Typography, message, Table, Tag,
  Button, Progress, Space, Spin
} from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import ReactECharts from 'echarts-for-react'
import request from '../../utils/request.js'
import dayjs from 'dayjs'

const { Title } = Typography

const orderStatusMap = {
  pending_deposit: '待支付定金',
  deposit_paid: '定金已付',
  scheduled: '已预约',
  dispatched: '已调度',
  in_progress: '作业中',
  completed: '已完成',
  pending_balance: '待支付尾款',
  paid: '已结清',
  cancelled: '已取消'
}

const complaintStatusMap = {
  pending: { color: 'orange', text: '待处理' },
  processing: { color: 'blue', text: '处理中' },
  resolved: { color: 'green', text: '已解决' },
  rejected: { color: 'red', text: '已驳回' }
}

function OperationsDashboard() {
  const [loading, setLoading] = useState(false)

  const [overview, setOverview] = useState({
    total_orders: 0,
    completed_orders: 0,
    on_time_rate: 0,
    total_revenue: 0,
    complaint_count: 0,
    vehicle_utilization: 0
  })

  const [ordersByStatus, setOrdersByStatus] = useState([])
  const [ordersTrend, setOrdersTrend] = useState([])
  const [workerWorkload, setWorkerWorkload] = useState([])
  const [vehicleUtilization, setVehicleUtilization] = useState([])
  const [recentComplaints, setRecentComplaints] = useState([])

  useEffect(() => {
    fetchAllData()
  }, [])

  const fetchAllData = async () => {
    setLoading(true)
    try {
      const [
        overviewRes,
        statusRes,
        trendRes,
        workloadRes,
        vehicleRes,
        complaintsRes
      ] = await Promise.all([
        request.get('/dashboard/overview'),
        request.get('/dashboard/orders-by-status'),
        request.get('/dashboard/orders-trend'),
        request.get('/dashboard/worker-workload'),
        request.get('/dashboard/vehicle-utilization'),
        request.get('/dashboard/recent-complaints')
      ])
      setOverview(overviewRes.data || overview)
      setOrdersByStatus(Array.isArray(statusRes.data) ? statusRes.data : [])
      setOrdersTrend(Array.isArray(trendRes.data) ? trendRes.data : [])
      setWorkerWorkload(Array.isArray(workloadRes.data) ? workloadRes.data : [])
      setVehicleUtilization(Array.isArray(vehicleRes.data) ? vehicleRes.data : [])
      setRecentComplaints(Array.isArray(complaintsRes.data) ? complaintsRes.data : [])
    } catch (err) {
      message.error('获取运营数据失败')
    } finally {
      setLoading(false)
    }
  }

  const handleRefresh = () => {
    fetchAllData()
  }

  const statusPieOption = {
    title: {
      text: '订单状态分布',
      left: 'center'
    },
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {c} ({d}%)'
    },
    legend: {
      orient: 'horizontal',
      bottom: 0,
      type: 'scroll'
    },
    series: [
      {
        name: '订单状态',
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 10,
          borderColor: '#fff',
          borderWidth: 2
        },
        label: {
          show: false,
          position: 'center'
        },
        emphasis: {
          label: {
            show: true,
            fontSize: 18,
            fontWeight: 'bold'
          }
        },
        labelLine: {
          show: false
        },
        data: ordersByStatus.length > 0
          ? ordersByStatus.map(item => ({
              value: item.count,
              name: orderStatusMap[item.status] || item.status
            }))
          : [{ value: 0, name: '暂无数据' }]
      }
    ]
  }

  const trendLineOption = {
    title: {
      text: '近7天订单趋势',
      left: 'center'
    },
    tooltip: {
      trigger: 'axis'
    },
    legend: {
      data: ['订单数', '完成数'],
      bottom: 0
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '15%',
      containLabel: true
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: ordersTrend.length > 0
        ? ordersTrend.map(item => dayjs(item.date).format('MM-DD'))
        : []
    },
    yAxis: {
      type: 'value'
    },
    series: [
      {
        name: '订单数',
        type: 'line',
        smooth: true,
        data: ordersTrend.length > 0
          ? ordersTrend.map(item => item.order_count)
          : [],
        itemStyle: { color: '#1890ff' },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(24, 144, 255, 0.3)' },
              { offset: 1, color: 'rgba(24, 144, 255, 0.05)' }
            ]
          }
        }
      },
      {
        name: '完成数',
        type: 'line',
        smooth: true,
        data: ordersTrend.length > 0
          ? ordersTrend.map(item => item.completed_count)
          : [],
        itemStyle: { color: '#52c41a' },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(82, 196, 26, 0.3)' },
              { offset: 1, color: 'rgba(82, 196, 26, 0.05)' }
            ]
          }
        }
      }
    ]
  }

  const workerColumns = [
    {
      title: '排名',
      key: 'rank',
      width: 70,
      render: (_, __, index) => {
        const rank = index + 1
        if (rank === 1) return <Tag color="gold">🥇 第1名</Tag>
        if (rank === 2) return <Tag color="silver">🥈 第2名</Tag>
        if (rank === 3) return <Tag color="brown">🥉 第3名</Tag>
        return <span>第{rank}名</span>
      }
    },
    {
      title: '姓名',
      dataIndex: 'name',
      key: 'name'
    },
    {
      title: '任务数',
      dataIndex: 'task_count',
      key: 'task_count',
      sorter: (a, b) => a.task_count - b.task_count
    },
    {
      title: '总工时（小时）',
      dataIndex: 'total_hours',
      key: 'total_hours',
      sorter: (a, b) => a.total_hours - b.total_hours,
      render: (val) => val?.toFixed?.(2) || '0.00'
    }
  ]

  const vehicleColumns = [
    {
      title: '车牌号',
      dataIndex: 'plate_no',
      key: 'plate_no'
    },
    {
      title: '已用工时（小时）',
      dataIndex: 'used_hours',
      key: 'used_hours',
      render: (val) => val?.toFixed?.(2) || '0.00'
    },
    {
      title: '可用工时（小时）',
      dataIndex: 'available_hours',
      key: 'available_hours'
    },
    {
      title: '利用率',
      dataIndex: 'rate',
      key: 'rate',
      render: (val) => (
        <Progress
          percent={Math.round((val || 0) * 100)}
          size="small"
          status={val >= 0.8 ? 'exception' : val >= 0.5 ? 'active' : 'normal'}
        />
      )
    }
  ]

  const complaintColumns = [
    {
      title: 'ID',
      dataIndex: 'id',
      key: 'id',
      width: 200,
      ellipsis: true,
      render: (text) => text?.substring?.(0, 8) || '-'
    },
    {
      title: '订单ID',
      dataIndex: 'order_id',
      key: 'order_id',
      width: 200,
      ellipsis: true,
      render: (text) => text?.substring?.(0, 8) || '-'
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 100
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status) => {
        const info = complaintStatusMap[status] || { color: 'default', text: status }
        return <Tag color={info.color}>{info.text}</Tag>
      }
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 180,
      render: (time) => time ? dayjs(time).format('YYYY-MM-DD HH:mm:ss') : '-'
    }
  ]

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>运营看板</Title>
        <Button
          icon={<ReloadOutlined />}
          onClick={handleRefresh}
          loading={loading}
        >
          刷新数据
        </Button>
      </div>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={4}>
          <Card loading={loading}>
            <Statistic
              title="总订单数"
              value={overview.total_orders || 0}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card loading={loading}>
            <Statistic
              title="已完成订单"
              value={overview.completed_orders || 0}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card loading={loading}>
            <div style={{ fontSize: 14, color: 'rgba(0, 0, 0, 0.45)', marginBottom: 8 }}>准时率</div>
            <Progress
              percent={Math.round((overview.on_time_rate || 0) * 100)}
              status="active"
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card loading={loading}>
            <Statistic
              title="总营收"
              value={overview.total_revenue || 0}
              precision={2}
              prefix="¥"
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card loading={loading}>
            <Statistic
              title="客诉数"
              value={overview.complaint_count || 0}
              valueStyle={{ color: '#f5222d' }}
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card loading={loading}>
            <div style={{ fontSize: 14, color: 'rgba(0, 0, 0, 0.45)', marginBottom: 8 }}>车辆利用率</div>
            <Progress
              percent={Math.round((overview.vehicle_utilization || 0) * 100)}
              strokeColor={{
                '0%': '#108ee9',
                '100%': '#87d068'
              }}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={12}>
          <Card loading={loading}>
            {ordersByStatus.length > 0 ? (
              <ReactECharts option={statusPieOption} style={{ height: 350 }} />
            ) : (
              <div style={{ height: 350, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
                暂无数据
              </div>
            )}
          </Card>
        </Col>
        <Col span={12}>
          <Card loading={loading}>
            {ordersTrend.length > 0 ? (
              <ReactECharts option={trendLineOption} style={{ height: 350 }} />
            ) : (
              <div style={{ height: 350, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
                暂无数据
              </div>
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={12}>
          <Card title="工人工时排行" loading={loading}>
            <Table
              columns={workerColumns}
              dataSource={workerWorkload}
              rowKey="worker_id"
              pagination={false}
              size="small"
              locale={{ emptyText: '暂无数据' }}
            />
          </Card>
        </Col>
        <Col span={12}>
          <Card title="车辆利用率详情" loading={loading}>
            <Table
              columns={vehicleColumns}
              dataSource={vehicleUtilization}
              rowKey="vehicle_id"
              pagination={false}
              size="small"
              locale={{ emptyText: '暂无数据' }}
            />
          </Card>
        </Col>
      </Row>

      <Card title="最近客诉列表" loading={loading}>
        <Table
          columns={complaintColumns}
          dataSource={recentComplaints}
          rowKey="id"
          pagination={false}
          size="small"
          locale={{ emptyText: '暂无数据' }}
        />
      </Card>
    </div>
  )
}

export default OperationsDashboard
