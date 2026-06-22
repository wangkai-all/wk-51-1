import React, { useState, useEffect } from 'react'
import {
  Card, Descriptions, Typography, Table, Tag, Button, Space, Divider,
  message, Modal, Input, Rate, Select, DatePicker, Spin
} from 'antd'
import { useParams } from 'react-router-dom'
import request from '../../utils/request.js'
import { getUser } from '../../utils/auth.js'
import dayjs from 'dayjs'

const { Title } = Typography
const { TextArea } = Input
const { Option } = Select

const statusMap = {
  pending_deposit: { color: 'orange', text: '待支付定金' },
  deposit_paid: { color: 'blue', text: '定金已付' },
  scheduled: { color: 'cyan', text: '已预约' },
  dispatched: { color: 'purple', text: '已调度' },
  in_progress: { color: 'processing', text: '作业中' },
  completed: { color: 'geekblue', text: '已完成' },
  pending_balance: { color: 'gold', text: '待支付尾款' },
  paid: { color: 'green', text: '已结清' },
  cancelled: { color: 'red', text: '已取消' }
}

const extraTypeMap = {
  large_item: '大件物品',
  overtime: '加班费',
  other: '其他'
}

const extraStatusMap = {
  pending: { color: 'orange', text: '待确认' },
  confirmed: { color: 'green', text: '已确认' },
  rejected: { color: 'red', text: '已拒绝' }
}

const dispatchStatusMap = {
  pending: { color: 'orange', text: '待确认' },
  confirmed: { color: 'blue', text: '已确认' },
  in_progress: { color: 'processing', text: '执行中' },
  completed: { color: 'green', text: '已完成' },
  cancelled: { color: 'red', text: '已取消' }
}

const complaintTypeOptions = [
  { value: 'damage', label: '物品损坏' },
  { value: 'delay', label: '服务延迟' },
  { value: 'attitude', label: '服务态度' },
  { value: 'overcharge', label: '乱收费' },
  { value: 'other', label: '其他' }
]

function OrderDetail() {
  const { id } = useParams()
  const user = getUser()
  const [loading, setLoading] = useState(false)
  const [order, setOrder] = useState(null)
  const [extras, setExtras] = useState([])
  const [dispatches, setDispatches] = useState([])
  const [fulfillments, setFulfillments] = useState([])

  const [rescheduleOpen, setRescheduleOpen] = useState(false)
  const [rescheduleDate, setRescheduleDate] = useState(null)
  const [rescheduleStartTime, setRescheduleStartTime] = useState(null)
  const [rescheduleEndTime, setRescheduleEndTime] = useState(null)

  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')

  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [scheduleDate, setScheduleDate] = useState(null)
  const [scheduleStartTime, setScheduleStartTime] = useState(null)
  const [scheduleEndTime, setScheduleEndTime] = useState(null)

  const [reviewOpen, setReviewOpen] = useState(false)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')

  const [claimOpen, setClaimOpen] = useState(false)
  const [claimType, setClaimType] = useState('')
  const [claimDescription, setClaimDescription] = useState('')

  const [actionLoading, setActionLoading] = useState(false)

  useEffect(() => {
    fetchAllData()
  }, [id])

  const fetchAllData = async () => {
    setLoading(true)
    try {
      const [orderRes, extrasRes, dispatchesRes, fulfillmentsRes] = await Promise.all([
        request.get(`/orders/${id}`),
        request.get('/extras', { params: { order_id: id } }),
        request.get('/dispatches', { params: { order_id: id } }),
        request.get('/fulfillments', { params: { order_id: id } })
      ])
      setOrder(orderRes.data)
      setExtras(Array.isArray(extrasRes.data) ? extrasRes.data : [])
      setDispatches(Array.isArray(dispatchesRes.data) ? dispatchesRes.data : [])
      setFulfillments(Array.isArray(fulfillmentsRes.data) ? fulfillmentsRes.data : [])
    } catch (err) {
      message.error('获取订单详情失败')
    } finally {
      setLoading(false)
    }
  }

  const formatTime = (time) => time ? dayjs(time).format('YYYY-MM-DD HH:mm:ss') : '-'

  const handlePayDeposit = async () => {
    setActionLoading(true)
    try {
      await request.post(`/orders/${id}/pay-deposit`)
      message.success('定金支付成功')
      fetchAllData()
    } catch (err) {
      message.error('支付失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleSchedule = async () => {
    if (!scheduleDate || !scheduleStartTime || !scheduleEndTime) {
      message.warning('请选择预约日期和时间段')
      return
    }
    setActionLoading(true)
    try {
      await request.post(`/orders/${id}/schedule`, {
        scheduled_date: scheduleDate.format('YYYY-MM-DD'),
        scheduled_start_time: scheduleStartTime.format('HH:mm:ss'),
        scheduled_end_time: scheduleEndTime.format('HH:mm:ss')
      })
      message.success('预约成功')
      setScheduleOpen(false)
      setScheduleDate(null)
      setScheduleStartTime(null)
      setScheduleEndTime(null)
      fetchAllData()
    } catch (err) {
      message.error('预约失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleReschedule = async () => {
    if (!rescheduleDate || !rescheduleStartTime || !rescheduleEndTime) {
      message.warning('请选择新的预约日期和时间段')
      return
    }
    setActionLoading(true)
    try {
      await request.post(`/orders/${id}/reschedule`, {
        scheduled_date: rescheduleDate.format('YYYY-MM-DD'),
        scheduled_start_time: rescheduleStartTime.format('HH:mm:ss'),
        scheduled_end_time: rescheduleEndTime.format('HH:mm:ss')
      })
      message.success('改期成功')
      setRescheduleOpen(false)
      setRescheduleDate(null)
      setRescheduleStartTime(null)
      setRescheduleEndTime(null)
      fetchAllData()
    } catch (err) {
      message.error('改期失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleCancel = async () => {
    if (!cancelReason.trim()) {
      message.warning('请输入取消原因')
      return
    }
    setActionLoading(true)
    try {
      await request.post(`/orders/${id}/cancel`, { reason: cancelReason.trim() })
      message.success('订单已取消')
      setCancelOpen(false)
      setCancelReason('')
      fetchAllData()
    } catch (err) {
      message.error('取消失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleStart = async () => {
    setActionLoading(true)
    try {
      await request.post(`/orders/${id}/start`)
      message.success('已开始作业')
      fetchAllData()
    } catch (err) {
      message.error('开始作业失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleComplete = async () => {
    setActionLoading(true)
    try {
      await request.post(`/orders/${id}/complete`)
      message.success('作业已完成')
      fetchAllData()
    } catch (err) {
      message.error('完成作业失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handlePayBalance = async () => {
    setActionLoading(true)
    try {
      await request.post(`/orders/${id}/pay-balance`)
      message.success('尾款支付成功')
      fetchAllData()
    } catch (err) {
      message.error('支付失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleConfirmExtra = async (extraId) => {
    setActionLoading(true)
    try {
      await request.put(`/extras/${extraId}/confirm`, { confirmed_by: user?.id })
      message.success('增项已确认')
      fetchAllData()
    } catch (err) {
      message.error('确认失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleRejectExtra = async (extraId) => {
    setActionLoading(true)
    try {
      await request.put(`/extras/${extraId}/reject`)
      message.success('已拒绝增项')
      fetchAllData()
    } catch (err) {
      message.error('操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleSubmitReview = async () => {
    if (!reviewRating) {
      message.warning('请选择评分')
      return
    }
    setActionLoading(true)
    try {
      await request.post('/reviews', {
        order_id: id,
        customer_id: user?.id,
        rating: reviewRating,
        comment: reviewComment.trim() || null
      })
      message.success('评价提交成功')
      setReviewOpen(false)
      setReviewRating(5)
      setReviewComment('')
    } catch (err) {
      message.error('提交失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleSubmitClaim = async () => {
    if (!claimType || !claimDescription.trim()) {
      message.warning('请填写理赔类型和描述')
      return
    }
    setActionLoading(true)
    try {
      await request.post('/claims', {
        order_id: id,
        customer_id: user?.id,
        type: claimType,
        description: claimDescription.trim()
      })
      message.success('理赔申请已提交')
      setClaimOpen(false)
      setClaimType('')
      setClaimDescription('')
    } catch (err) {
      message.error('提交失败')
    } finally {
      setActionLoading(false)
    }
  }

  const renderActionButtons = () => {
    if (!order) return null
    const status = order.status
    const buttons = []

    if (status === 'pending_deposit') {
      buttons.push(
        <Button key="pay-deposit" type="primary" onClick={handlePayDeposit} loading={actionLoading}>
          支付定金
        </Button>
      )
    }
    if (status === 'deposit_paid') {
      buttons.push(
        <Button key="schedule" type="primary" onClick={() => setScheduleOpen(true)}>
          预约时间
        </Button>
      )
    }
    if (['scheduled', 'dispatched'].includes(status)) {
      buttons.push(
        <Button key="reschedule" onClick={() => setRescheduleOpen(true)} loading={actionLoading}>
          改期
        </Button>
      )
    }
    if (['pending_deposit', 'deposit_paid', 'scheduled', 'dispatched', 'in_progress'].includes(status)) {
      buttons.push(
        <Button key="cancel" danger onClick={() => setCancelOpen(true)} loading={actionLoading}>
          取消订单
        </Button>
      )
    }
    if (status === 'dispatched') {
      buttons.push(
        <Button key="start" type="primary" onClick={handleStart} loading={actionLoading}>
          开始作业
        </Button>
      )
    }
    if (status === 'in_progress') {
      buttons.push(
        <Button key="complete" type="primary" onClick={handleComplete} loading={actionLoading}>
          完成作业
        </Button>
      )
    }
    if (status === 'pending_balance') {
      buttons.push(
        <Button key="pay-balance" type="primary" onClick={handlePayBalance} loading={actionLoading}>
          支付尾款
        </Button>
      )
    }
    if (status === 'paid') {
      buttons.push(
        <Button key="review" type="primary" onClick={() => setReviewOpen(true)}>
          评价订单
        </Button>
      )
      buttons.push(
        <Button key="claim" onClick={() => setClaimOpen(true)}>
          申请理赔
        </Button>
      )
    }

    return buttons.length > 0 ? <Space wrap>{buttons}</Space> : <span style={{ color: '#999' }}>暂无可用操作</span>
  }

  const extraColumns = [
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      render: (type) => extraTypeMap[type] || type
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      render: (text) => text || '-'
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      key: 'quantity'
    },
    {
      title: '单价',
      dataIndex: 'unit_price',
      key: 'unit_price',
      render: (text) => `¥${text || 0}`
    },
    {
      title: '小计',
      dataIndex: 'total_price',
      key: 'total_price',
      render: (text) => `¥${text || 0}`
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status) => {
        const info = extraStatusMap[status] || { color: 'default', text: status }
        return <Tag color={info.color}>{info.text}</Tag>
      }
    },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => record.status === 'pending' && (
        <Space>
          <Button type="primary" size="small" onClick={() => handleConfirmExtra(record.id)} loading={actionLoading}>
            确认
          </Button>
          <Button danger size="small" onClick={() => handleRejectExtra(record.id)} loading={actionLoading}>
            拒绝
          </Button>
        </Space>
      )
    }
  ]

  const workerColumns = [
    {
      title: '姓名',
      dataIndex: 'name',
      key: 'name'
    },
    {
      title: '电话',
      dataIndex: 'phone',
      key: 'phone'
    },
    {
      title: '技能',
      dataIndex: 'skills',
      key: 'skills',
      render: (skills) => (
        <Space wrap>
          {(skills || []).map((s, i) => <Tag key={i}>{s}</Tag>)}
        </Space>
      )
    }
  ]

  const itemCheckColumns = [
    {
      title: '物品名称',
      dataIndex: 'name',
      key: 'name'
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      key: 'quantity'
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status) => {
        const map = {
          checked: { color: 'green', text: '已核对' },
          missing: { color: 'red', text: '缺失' },
          damaged: { color: 'orange', text: '损坏' }
        }
        const info = map[status] || { color: 'default', text: status }
        return <Tag color={info.color}>{info.text}</Tag>
      }
    }
  ]

  if (loading && !order) {
    return (
      <div style={{ textAlign: 'center', padding: 80 }}>
        <Spin size="large" />
      </div>
    )
  }

  if (!order) {
    return <Card><div style={{ textAlign: 'center', color: '#999' }}>订单不存在</div></Card>
  }

  const estimate = order.estimate || {}
  const latestDispatch = dispatches[0] || {}
  const latestFulfillment = fulfillments[0] || {}
  const confirmedExtrasTotal = extras
    .filter(e => e.status === 'confirmed')
    .reduce((sum, e) => sum + (e.total_price || 0), 0)
  const allExtrasTotal = extras
    .reduce((sum, e) => sum + (e.total_price || 0), 0)

  return (
    <div>
      <Title level={4} style={{ marginBottom: 16 }}>订单详情</Title>

      <Card loading={loading} style={{ marginBottom: 16 }}>
        <Title level={5} style={{ marginTop: 0 }}>订单基本信息</Title>
        <Descriptions bordered column={2} size="small">
          <Descriptions.Item label="订单状态" span={2}>
            <Tag color={statusMap[order.status]?.color || 'default'}>
              {statusMap[order.status]?.text || order.status}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="预约时间">
            {order.scheduled_date && order.scheduled_start_time
              ? `${order.scheduled_date} ${order.scheduled_start_time} ~ ${order.scheduled_end_time || ''}`
              : '-'}
          </Descriptions.Item>
          <Descriptions.Item label="改期次数">{order.reschedule_count || 0} 次</Descriptions.Item>
          <Descriptions.Item label="实际开始时间">{formatTime(order.actual_start_time)}</Descriptions.Item>
          <Descriptions.Item label="实际结束时间">{formatTime(order.actual_end_time)}</Descriptions.Item>
          <Descriptions.Item label="搬离地址" span={2}>{estimate.from_address || '-'}</Descriptions.Item>
          <Descriptions.Item label="搬入地址" span={2}>{estimate.to_address || '-'}</Descriptions.Item>
          <Descriptions.Item label="距离">{estimate.distance_km || 0} 公里</Descriptions.Item>
          <Descriptions.Item label="楼层">
            {estimate.from_floor || 0}楼 → {estimate.to_floor || 0}楼
            {estimate.from_elevator ? '（有电梯）' : '（无电梯）'}
            →
            {estimate.to_elevator ? '（有电梯）' : '（无电梯）'}
          </Descriptions.Item>
        </Descriptions>

        <Divider />

        <Title level={5}>价格明细</Title>
        <Descriptions bordered column={2} size="small">
          <Descriptions.Item label="基础价">¥{estimate.base_price || 0}</Descriptions.Item>
          <Descriptions.Item label="距离价">¥{estimate.distance_price || 0}</Descriptions.Item>
          <Descriptions.Item label="楼层价">¥{estimate.floor_price || 0}</Descriptions.Item>
          <Descriptions.Item label="大件费">¥{estimate.large_item_price || 0}</Descriptions.Item>
          <Descriptions.Item label="拆装费">¥{estimate.disassembly_price || 0}</Descriptions.Item>
          <Descriptions.Item label="估价总价">
            <strong style={{ color: '#1890ff' }}>¥{estimate.total_price || 0}</strong>
          </Descriptions.Item>
        </Descriptions>
      </Card>

      <Card loading={loading} style={{ marginBottom: 16 }}>
        <Title level={5} style={{ marginTop: 0 }}>支付信息</Title>
        <Descriptions bordered column={3} size="small">
          <Descriptions.Item label="定金金额">¥{order.deposit_amount || 0}</Descriptions.Item>
          <Descriptions.Item label="尾款金额">¥{order.balance_amount || 0}</Descriptions.Item>
          <Descriptions.Item label="最终金额">
            <strong style={{ color: '#f5222d' }}>¥{order.final_amount || 0}</strong>
          </Descriptions.Item>
        </Descriptions>

        {extras.length > 0 && (
          <>
            <Divider />
            <Title level={5}>增项列表</Title>
            <Table
              columns={extraColumns}
              dataSource={extras}
              rowKey="id"
              pagination={false}
              size="small"
            />
            <div style={{ marginTop: 12, textAlign: 'right' }}>
              <span style={{ marginRight: 24 }}>
                已确认增项：<strong style={{ color: '#52c41a' }}>¥{confirmedExtrasTotal.toFixed(2)}</strong>
              </span>
              <span>
                增项总计：<strong style={{ color: '#1890ff' }}>¥{allExtrasTotal.toFixed(2)}</strong>
              </span>
            </div>
          </>
        )}
      </Card>

      <Card loading={loading} style={{ marginBottom: 16 }}>
        <Title level={5} style={{ marginTop: 0 }}>调度信息</Title>
        {latestDispatch && latestDispatch.id ? (
          <>
            <Descriptions bordered column={2} size="small">
              <Descriptions.Item label="调度状态">
                <Tag color={dispatchStatusMap[latestDispatch.status]?.color || 'default'}>
                  {dispatchStatusMap[latestDispatch.status]?.text || latestDispatch.status}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="车辆">
                {latestDispatch.vehicle
                  ? `${latestDispatch.vehicle.plate_no || '-'}（${latestDispatch.vehicle.capacity || 0}吨）`
                  : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="调度时间">
                {latestDispatch.start_time
                  ? `${formatTime(latestDispatch.start_time)} ~ ${formatTime(latestDispatch.end_time)}`
                  : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="备注">{latestDispatch.notes || '-'}</Descriptions.Item>
            </Descriptions>
            <Divider />
            <Title level={5}>工人列表</Title>
            <Table
              columns={workerColumns}
              dataSource={latestDispatch.workers || []}
              rowKey="id"
              pagination={false}
              size="small"
            />
          </>
        ) : (
          <div style={{ color: '#999', textAlign: 'center', padding: 20 }}>暂无调度信息</div>
        )}
      </Card>

      <Card loading={loading} style={{ marginBottom: 16 }}>
        <Title level={5} style={{ marginTop: 0 }}>履约信息</Title>
        {latestFulfillment && latestFulfillment.id ? (
          <>
            <Descriptions bordered column={2} size="small">
              <Descriptions.Item label="签到时间">{formatTime(latestFulfillment.check_in_time)}</Descriptions.Item>
              <Descriptions.Item label="签退时间">{formatTime(latestFulfillment.check_out_time)}</Descriptions.Item>
              <Descriptions.Item label="客户签字" span={2}>
                {latestFulfillment.customer_signature ? '已签字' : '未签字'}
              </Descriptions.Item>
            </Descriptions>

            {(latestFulfillment.item_checked || []).length > 0 && (
              <>
                <Divider />
                <Title level={5}>物品清单核对</Title>
                <Table
                  columns={itemCheckColumns}
                  dataSource={latestFulfillment.item_checked || []}
                  rowKey={(item, idx) => idx}
                  pagination={false}
                  size="small"
                />
              </>
            )}

            {(latestFulfillment.damage_photos || []).length > 0 && (
              <>
                <Divider />
                <Title level={5}>损坏记录</Title>
                <div style={{ color: '#faad14' }}>
                  发现 {latestFulfillment.damage_photos.length} 处损坏，已拍照记录
                </div>
              </>
            )}
          </>
        ) : (
          <div style={{ color: '#999', textAlign: 'center', padding: 20 }}>暂无履约信息</div>
        )}
      </Card>

      <Card loading={loading} style={{ marginBottom: 16 }}>
        <Title level={5} style={{ marginTop: 0 }}>操作</Title>
        {renderActionButtons()}
      </Card>

      <Modal
        title="预约时间"
        open={scheduleOpen}
        onOk={handleSchedule}
        onCancel={() => setScheduleOpen(false)}
        confirmLoading={actionLoading}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <div>
            <div style={{ marginBottom: 4 }}>预约日期：</div>
            <DatePicker
              style={{ width: '100%' }}
              value={scheduleDate}
              onChange={setScheduleDate}
              disabledDate={(current) => current && current < dayjs().startOf('day')}
            />
          </div>
          <div>
            <div style={{ marginBottom: 4 }}>开始时间：</div>
            <DatePicker.TimePicker
              style={{ width: '100%' }}
              value={scheduleStartTime}
              onChange={setScheduleStartTime}
              format="HH:mm:ss"
            />
          </div>
          <div>
            <div style={{ marginBottom: 4 }}>结束时间：</div>
            <DatePicker.TimePicker
              style={{ width: '100%' }}
              value={scheduleEndTime}
              onChange={setScheduleEndTime}
              format="HH:mm:ss"
            />
          </div>
        </Space>
      </Modal>

      <Modal
        title="改期"
        open={rescheduleOpen}
        onOk={handleReschedule}
        onCancel={() => setRescheduleOpen(false)}
        confirmLoading={actionLoading}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <div>
            <div style={{ marginBottom: 4 }}>新的预约日期：</div>
            <DatePicker
              style={{ width: '100%' }}
              value={rescheduleDate}
              onChange={setRescheduleDate}
              disabledDate={(current) => current && current < dayjs().startOf('day')}
            />
          </div>
          <div>
            <div style={{ marginBottom: 4 }}>开始时间：</div>
            <DatePicker.TimePicker
              style={{ width: '100%' }}
              value={rescheduleStartTime}
              onChange={setRescheduleStartTime}
              format="HH:mm:ss"
            />
          </div>
          <div>
            <div style={{ marginBottom: 4 }}>结束时间：</div>
            <DatePicker.TimePicker
              style={{ width: '100%' }}
              value={rescheduleEndTime}
              onChange={setRescheduleEndTime}
              format="HH:mm:ss"
            />
          </div>
        </Space>
      </Modal>

      <Modal
        title="取消订单"
        open={cancelOpen}
        onOk={handleCancel}
        onCancel={() => setCancelOpen(false)}
        confirmLoading={actionLoading}
      >
        <div style={{ marginBottom: 8 }}>取消原因：</div>
        <TextArea
          rows={4}
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="请输入取消原因"
        />
      </Modal>

      <Modal
        title="评价订单"
        open={reviewOpen}
        onOk={handleSubmitReview}
        onCancel={() => setReviewOpen(false)}
        confirmLoading={actionLoading}
      >
        <div style={{ marginBottom: 16 }}>
          <div style={{ marginBottom: 8 }}>评分：</div>
          <Rate value={reviewRating} onChange={setReviewRating} />
        </div>
        <div>
          <div style={{ marginBottom: 8 }}>评论：</div>
          <TextArea
            rows={4}
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder="请分享您的服务体验"
          />
        </div>
      </Modal>

      <Modal
        title="申请理赔"
        open={claimOpen}
        onOk={handleSubmitClaim}
        onCancel={() => setClaimOpen(false)}
        confirmLoading={actionLoading}
      >
        <div style={{ marginBottom: 16 }}>
          <div style={{ marginBottom: 8 }}>理赔类型：</div>
          <Select
            style={{ width: '100%' }}
            value={claimType}
            onChange={setClaimType}
            placeholder="请选择理赔类型"
          >
            {complaintTypeOptions.map(item => (
              <Option key={item.value} value={item.value}>{item.label}</Option>
            ))}
          </Select>
        </div>
        <div>
          <div style={{ marginBottom: 8 }}>详细描述：</div>
          <TextArea
            rows={4}
            value={claimDescription}
            onChange={(e) => setClaimDescription(e.target.value)}
            placeholder="请详细描述问题情况"
          />
        </div>
      </Modal>
    </div>
  )
}

export default OrderDetail
