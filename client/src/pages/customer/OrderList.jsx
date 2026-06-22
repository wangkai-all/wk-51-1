import React, { useState, useEffect } from 'react'
import { 
  Table, Card, Typography, Tag, Button, Space, message, Modal, 
  DatePicker, TimePicker, Row, Col, Statistic, Spin, Empty, Input, Form
} from 'antd'
import { 
  EyeOutlined, PayCircleOutlined, CalendarOutlined, 
  EditOutlined, StopOutlined, StarOutlined, FileTextOutlined
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import request from '../../utils/request.js'
import dayjs from 'dayjs'
import { getUser } from '../../utils/auth.js'

const { Title, Text } = Typography
const { RangePicker } = TimePicker
const { TextArea } = Input

const STATUS_MAP = {
  pending_deposit: { color: 'warning', text: '待支付定金' },
  deposit_paid: { color: 'processing', text: '定金已付' },
  scheduled: { color: 'blue', text: '已预约' },
  dispatched: { color: 'cyan', text: '已派单' },
  in_progress: { color: 'magenta', text: '进行中' },
  completed: { color: 'geekblue', text: '已完成' },
  pending_balance: { color: 'orange', text: '待支付尾款' },
  paid: { color: 'success', text: '已结清' },
  cancelled: { color: 'error', text: '已取消' }
}

function OrderList() {
  const navigate = useNavigate()
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false)
  const [rescheduleModalOpen, setRescheduleModalOpen] = useState(false)
  const [cancelModalOpen, setCancelModalOpen] = useState(false)
  const [reviewModalOpen, setReviewModalOpen] = useState(false)
  const [claimModalOpen, setClaimModalOpen] = useState(false)
  const [currentOrder, setCurrentOrder] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [scheduleForm] = Form.useForm()
  const [cancelForm] = Form.useForm()
  const [reviewForm] = Form.useForm()
  const [claimForm] = Form.useForm()

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const user = getUser()
      const res = await request.get('/orders', { params: { customer_id: user?.id } })
      setData(res || [])
    } catch (err) {
    } finally {
      setLoading(false)
    }
  }

  const handlePayDeposit = async (record) => {
    setActionLoading(true)
    try {
      await request.post(`/orders/${record.id}/pay-deposit`)
      message.success('定金支付成功')
      fetchData()
    } catch (err) {
    } finally {
      setActionLoading(false)
    }
  }

  const handlePayBalance = async (record) => {
    setActionLoading(true)
    try {
      await request.post(`/orders/${record.id}/pay-balance`)
      message.success('尾款支付成功')
      fetchData()
    } catch (err) {
    } finally {
      setActionLoading(false)
    }
  }

  const openScheduleModal = (record) => {
    setCurrentOrder(record)
    scheduleForm.resetFields()
    setScheduleModalOpen(true)
  }

  const handleSchedule = async () => {
    try {
      const values = await scheduleForm.validateFields()
      setActionLoading(true)
      const scheduledDate = values.scheduled_date.format('YYYY-MM-DD')
      const startTime = values.time_range[0].format('HH:mm:ss')
      const endTime = values.time_range[1].format('HH:mm:ss')
      await request.post(`/orders/${currentOrder.id}/schedule`, {
        scheduled_date: scheduledDate,
        scheduled_start_time: startTime,
        scheduled_end_time: endTime
      })
      message.success('预约成功')
      setScheduleModalOpen(false)
      fetchData()
    } catch (err) {
    } finally {
      setActionLoading(false)
    }
  }

  const openRescheduleModal = (record) => {
    setCurrentOrder(record)
    scheduleForm.resetFields()
    setRescheduleModalOpen(true)
  }

  const handleReschedule = async () => {
    try {
      const values = await scheduleForm.validateFields()
      setActionLoading(true)
      const scheduledDate = values.scheduled_date.format('YYYY-MM-DD')
      const startTime = values.time_range[0].format('HH:mm:ss')
      const endTime = values.time_range[1].format('HH:mm:ss')
      await request.post(`/orders/${currentOrder.id}/reschedule`, {
        scheduled_date: scheduledDate,
        scheduled_start_time: startTime,
        scheduled_end_time: endTime
      })
      message.success('改期成功')
      setRescheduleModalOpen(false)
      fetchData()
    } catch (err) {
    } finally {
      setActionLoading(false)
    }
  }

  const openCancelModal = (record) => {
    setCurrentOrder(record)
    cancelForm.resetFields()
    setCancelModalOpen(true)
  }

  const handleCancel = async () => {
    try {
      const values = await cancelForm.validateFields()
      setActionLoading(true)
      await request.post(`/orders/${currentOrder.id}/cancel`, {
        reason: values.reason
      })
      message.success('订单已取消')
      setCancelModalOpen(false)
      fetchData()
    } catch (err) {
    } finally {
      setActionLoading(false)
    }
  }

  const openReviewModal = (record) => {
    setCurrentOrder(record)
    reviewForm.resetFields()
    setReviewModalOpen(true)
  }

  const handleReview = async () => {
    try {
      const values = await reviewForm.validateFields()
      setActionLoading(true)
      await request.post('/reviews', {
        order_id: currentOrder.id,
        rating: values.rating,
        comment: values.comment
      })
      message.success('评价提交成功')
      setReviewModalOpen(false)
      fetchData()
    } catch (err) {
    } finally {
      setActionLoading(false)
    }
  }

  const openClaimModal = (record) => {
    setCurrentOrder(record)
    claimForm.resetFields()
    setClaimModalOpen(true)
  }

  const handleClaim = async () => {
    try {
      const values = await claimForm.validateFields()
      setActionLoading(true)
      await request.post('/claims', {
        order_id: currentOrder.id,
        description: values.description,
        amount: values.amount
      })
      message.success('理赔申请已提交')
      setClaimModalOpen(false)
      fetchData()
    } catch (err) {
    } finally {
      setActionLoading(false)
    }
  }

  const columns = [
    {
      title: '订单编号',
      dataIndex: 'id',
      key: 'id',
      width: 100,
      render: (text) => <Text copyable>{text?.substring(0, 8)}...</Text>
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (status) => {
        const info = STATUS_MAP[status] || { color: 'default', text: status }
        return <Tag color={info.color}>{info.text}</Tag>
      }
    },
    {
      title: '定金',
      dataIndex: 'deposit_amount',
      key: 'deposit_amount',
      width: 100,
      render: (text) => `¥${text || 0}`
    },
    {
      title: '尾款',
      dataIndex: 'balance_amount',
      key: 'balance_amount',
      width: 100,
      render: (text) => `¥${text || 0}`
    },
    {
      title: '最终金额',
      dataIndex: 'final_amount',
      key: 'final_amount',
      width: 110,
      render: (text) => <span style={{ fontWeight: 'bold', color: '#cf1322' }}>¥{text || 0}</span>
    },
    {
      title: '预约时间',
      dataIndex: 'scheduled_date',
      key: 'scheduled_date',
      width: 170,
      render: (text, record) => {
        if (!text) return '-'
        return `${dayjs(text).format('YYYY-MM-DD')} ${record.scheduled_start_time || ''}`
      }
    },
    {
      title: '操作',
      key: 'action',
      width: 320,
      render: (_, record) => (
        <Space size="small" wrap>
          {record.status === 'pending_deposit' && (
            <Button 
              type="primary" 
              size="small" 
              icon={<PayCircleOutlined />}
              loading={actionLoading}
              onClick={() => handlePayDeposit(record)}
            >
              支付定金
            </Button>
          )}
          {record.status === 'deposit_paid' && (
            <Button 
              type="primary" 
              size="small" 
              icon={<CalendarOutlined />}
              onClick={() => openScheduleModal(record)}
            >
              预约时间
            </Button>
          )}
          {record.status === 'scheduled' && (
            <>
              <Button 
                size="small" 
                icon={<EditOutlined />}
                onClick={() => openRescheduleModal(record)}
              >
                改期
              </Button>
              <Button 
                size="small" 
                danger
                icon={<StopOutlined />}
                onClick={() => openCancelModal(record)}
              >
                取消订单
              </Button>
            </>
          )}
          {record.status === 'in_progress' && (
            <Button 
              type="link" 
              size="small" 
              icon={<EyeOutlined />}
              onClick={() => navigate(`/customer/order-detail/${record.id}`)}
            >
              查看详情
            </Button>
          )}
          {(record.status === 'completed' || record.status === 'pending_balance') && (
            <>
              <Button 
                type="primary" 
                size="small" 
                icon={<PayCircleOutlined />}
                loading={actionLoading}
                onClick={() => handlePayBalance(record)}
              >
                支付尾款
              </Button>
              <Button 
                size="small" 
                icon={<FileTextOutlined />}
                onClick={() => navigate(`/customer/order-detail/${record.id}`)}
              >
                增项确认
              </Button>
            </>
          )}
          {record.status === 'paid' && (
            <>
              <Button 
                size="small" 
                icon={<StarOutlined />}
                onClick={() => openReviewModal(record)}
              >
                评价
              </Button>
              <Button 
                size="small" 
                icon={<FileTextOutlined />}
                onClick={() => openClaimModal(record)}
              >
                申请理赔
              </Button>
            </>
          )}
          <Button 
            type="link" 
            size="small" 
            icon={<EyeOutlined />}
            onClick={() => navigate(`/customer/order-detail/${record.id}`)}
          >
            详情
          </Button>
        </Space>
      )
    }
  ]

  const totalOrders = data.length
  const pendingOrders = data.filter(o => o.status !== 'paid' && o.status !== 'cancelled').length
  const completedOrders = data.filter(o => o.status === 'paid' || o.status === 'completed').length
  const totalAmount = data.reduce((sum, o) => sum + (o.final_amount || 0), 0)

  return (
    <div>
      <Title level={4} style={{ marginBottom: 16 }}>我的订单</Title>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic title="订单总数" value={totalOrders} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="进行中" value={pendingOrders} valueStyle={{ color: '#1890ff' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="已完成" value={completedOrders} valueStyle={{ color: '#52c41a' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="累计金额" value={totalAmount} prefix="¥" valueStyle={{ color: '#cf1322' }} />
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
          locale={{
            emptyText: <Empty description="暂无订单" />
          }}
        />
      </Card>

      <Modal
        title="预约搬家时间"
        open={scheduleModalOpen}
        onOk={handleSchedule}
        onCancel={() => setScheduleModalOpen(false)}
        confirmLoading={actionLoading}
        okText="确认预约"
      >
        <Form form={scheduleForm} layout="vertical">
          <Form.Item
            name="scheduled_date"
            label="预约日期"
            rules={[{ required: true, message: '请选择预约日期' }]}
          >
            <DatePicker style={{ width: '100%' }} disabledDate={(d) => d && d.isBefore(dayjs().startOf('day'))} />
          </Form.Item>
          <Form.Item
            name="time_range"
            label="时间段"
            rules={[{ required: true, message: '请选择时间段' }]}
          >
            <RangePicker style={{ width: '100%' }} format="HH:mm" minuteStep={30} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="改期"
        open={rescheduleModalOpen}
        onOk={handleReschedule}
        onCancel={() => setRescheduleModalOpen(false)}
        confirmLoading={actionLoading}
        okText="确认改期"
      >
        <Form form={scheduleForm} layout="vertical">
          <Form.Item
            name="scheduled_date"
            label="新预约日期"
            rules={[{ required: true, message: '请选择预约日期' }]}
          >
            <DatePicker style={{ width: '100%' }} disabledDate={(d) => d && d.isBefore(dayjs().startOf('day'))} />
          </Form.Item>
          <Form.Item
            name="time_range"
            label="新时间段"
            rules={[{ required: true, message: '请选择时间段' }]}
          >
            <RangePicker style={{ width: '100%' }} format="HH:mm" minuteStep={30} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="取消订单"
        open={cancelModalOpen}
        onOk={handleCancel}
        onCancel={() => setCancelModalOpen(false)}
        confirmLoading={actionLoading}
        okText="确认取消"
        okButtonProps={{ danger: true }}
      >
        <Form form={cancelForm} layout="vertical">
          <Form.Item
            name="reason"
            label="取消原因"
            rules={[{ required: true, message: '请输入取消原因' }]}
          >
            <TextArea rows={4} placeholder="请说明取消订单的原因" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="订单评价"
        open={reviewModalOpen}
        onOk={handleReview}
        onCancel={() => setReviewModalOpen(false)}
        confirmLoading={actionLoading}
        okText="提交评价"
      >
        <Form form={reviewForm} layout="vertical">
          <Form.Item
            name="rating"
            label="评分"
            rules={[{ required: true, message: '请选择评分' }]}
          >
            <InputNumber min={1} max={5} style={{ width: '100%' }} placeholder="请输入1-5的评分" />
          </Form.Item>
          <Form.Item
            name="comment"
            label="评价内容"
            rules={[{ required: true, message: '请输入评价内容' }]}
          >
            <TextArea rows={4} placeholder="请分享您的服务体验" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="申请理赔"
        open={claimModalOpen}
        onOk={handleClaim}
        onCancel={() => setClaimModalOpen(false)}
        confirmLoading={actionLoading}
        okText="提交申请"
      >
        <Form form={claimForm} layout="vertical">
          <Form.Item
            name="amount"
            label="理赔金额"
            rules={[{ required: true, message: '请输入理赔金额' }]}
          >
            <InputNumber min={0} style={{ width: '100%' }} placeholder="请输入期望的理赔金额" prefix="¥" />
          </Form.Item>
          <Form.Item
            name="description"
            label="理赔说明"
            rules={[{ required: true, message: '请输入理赔说明' }]}
          >
            <TextArea rows={4} placeholder="请详细描述需要理赔的问题" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default OrderList
