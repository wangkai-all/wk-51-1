import React, { useState, useEffect, useCallback } from 'react'
import {
  Table, Card, Typography, Tag, Button, Space, message,
  Row, Col, Statistic, Spin
} from 'antd'
import { useNavigate } from 'react-router-dom'
import request from '../../utils/request.js'
import dayjs from 'dayjs'
import { getUser } from '../../utils/auth.js'

const { Title } = Typography

const statusMap = {
  pending: { color: 'default', text: '待执行' },
  confirmed: { color: 'processing', text: '已确认' },
  in_progress: { color: 'warning', text: '进行中' },
  completed: { color: 'success', text: '已完成' },
  cancelled: { color: 'error', text: '已取消' }
}

function TaskList() {
  const navigate = useNavigate()
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)

  const currentUser = getUser()

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await request.get('/dispatches')
      const allDispatches = res.data || []
      const myTasks = allDispatches.filter(dispatch => {
        const workers = dispatch.workers || []
        return workers.some(w => w.user_id === currentUser?.id)
      })
      setData(myTasks)
    } catch (err) {
      message.error('获取任务列表失败')
    } finally {
      setLoading(false)
    }
  }, [currentUser?.id])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const pendingCount = data.filter(d => d.status === 'pending' || d.status === 'confirmed').length
  const inProgressCount = data.filter(d => d.status === 'in_progress').length
  const completedCount = data.filter(d => d.status === 'completed').length

  const columns = [
    {
      title: '订单ID',
      dataIndex: 'order_id',
      key: 'order_id',
      render: (text) => <span>{text?.slice(0, 12)}...</span>
    },
    {
      title: '预约时间',
      key: 'scheduled_time',
      render: (_, record) => {
        const time = record.start_time || record.order?.scheduled_start_time
        return time ? dayjs(time).format('YYYY-MM-DD HH:mm') : '-'
      }
    },
    {
      title: '地址',
      key: 'address',
      render: (_, record) => record.order?.estimate?.from_address || '-'
    },
    {
      title: '车辆',
      dataIndex: 'vehicle',
      key: 'vehicle',
      render: (vehicle) => vehicle?.plate_no || '-'
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status) => {
        const info = statusMap[status] || { color: 'default', text: status }
        return <Tag color={info.color}>{info.text}</Tag>
      }
    },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => (
        <Space size="small">
          {(record.status === 'pending' || record.status === 'confirmed') && (
            <Button
              type="primary"
              size="small"
              onClick={() => navigate(`/worker/fulfillment/${record.id}`)}
            >
              开始作业
            </Button>
          )}
          {record.status === 'in_progress' && (
            <Button
              type="primary"
              size="small"
              onClick={() => navigate(`/worker/fulfillment/${record.id}`)}
            >
              继续作业
            </Button>
          )}
          {record.status === 'completed' && (
            <Button
              size="small"
              onClick={() => navigate(`/worker/fulfillment/${record.id}`)}
            >
              查看详情
            </Button>
          )}
        </Space>
      )
    }
  ]

  return (
    <Spin spinning={loading}>
      <div>
        <Title level={4} style={{ marginBottom: 16 }}>我的任务</Title>

        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={8}>
            <Card>
              <Statistic
                title="待执行"
                value={pendingCount}
                valueStyle={{ color: '#8c8c8c' }}
              />
            </Card>
          </Col>
          <Col span={8}>
            <Card>
              <Statistic
                title="进行中"
                value={inProgressCount}
                valueStyle={{ color: '#faad14' }}
              />
            </Card>
          </Col>
          <Col span={8}>
            <Card>
              <Statistic
                title="已完成"
                value={completedCount}
                valueStyle={{ color: '#52c41a' }}
              />
            </Card>
          </Col>
        </Row>

        <Card>
          <Table
            columns={columns}
            dataSource={data}
            rowKey="id"
            loading={loading}
            pagination={{ pageSize: 10 }}
          />
        </Card>
      </div>
    </Spin>
  )
}

export default TaskList
