import React, { useState, useEffect, useCallback } from 'react'
import {
  Row, Col, Card, List, Typography, Tag, Button, Space, Table,
  Select, Checkbox, DatePicker, Alert, Modal, Form, Spin, Empty,
  Descriptions, message, Divider
} from 'antd'
import request from '../../utils/request.js'
import dayjs from 'dayjs'

const { Title, Text } = Typography
const { RangePicker } = DatePicker
const { Option } = Select

const orderStatusMap = {
  scheduled: { color: 'orange', text: '待调度' },
  dispatched: { color: 'blue', text: '已派单' },
  in_progress: { color: 'cyan', text: '进行中' },
  completed: { color: 'green', text: '已完成' },
  cancelled: { color: 'red', text: '已取消' }
}

const dispatchStatusMap = {
  pending: { color: 'default', text: '待确认' },
  confirmed: { color: 'processing', text: '已确认' },
  in_progress: { color: 'warning', text: '进行中' },
  completed: { color: 'success', text: '已完成' },
  cancelled: { color: 'error', text: '已取消' }
}

function OrderDispatch() {
  const [scheduledOrders, setScheduledOrders] = useState([])
  const [dispatches, setDispatches] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [workers, setWorkers] = useState([])
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [orderDetail, setOrderDetail] = useState(null)
  const [loading, setLoading] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [conflicts, setConflicts] = useState(null)
  const [conflictLoading, setConflictLoading] = useState(false)

  const [selectedVehicle, setSelectedVehicle] = useState(null)
  const [selectedWorkers, setSelectedWorkers] = useState([])
  const [timeRange, setTimeRange] = useState(null)

  const [reassignModal, setReassignModal] = useState(false)
  const [reassignDispatch, setReassignDispatch] = useState(null)
  const [reassignForm] = Form.useForm()

  const fetchScheduledOrders = useCallback(async () => {
    try {
      const res = await request.get('/orders', { params: { status: 'scheduled' } })
      setScheduledOrders(res.data || [])
    } catch (err) {
      message.error('获取待调度订单失败')
    }
  }, [])

  const fetchDispatches = useCallback(async () => {
    try {
      const res = await request.get('/dispatches')
      setDispatches(res.data || [])
    } catch (err) {
      message.error('获取调度列表失败')
    }
  }, [])

  const fetchVehicles = useCallback(async () => {
    try {
      const res = await request.get('/vehicles/available')
      setVehicles(res.data || [])
    } catch (err) {
      message.error('获取可用车辆失败')
    }
  }, [])

  const fetchWorkers = useCallback(async () => {
    try {
      const res = await request.get('/users/workers/available')
      setWorkers(res.data || [])
    } catch (err) {
      message.error('获取可用工人失败')
    }
  }, [])

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      await Promise.all([fetchScheduledOrders(), fetchDispatches(), fetchVehicles(), fetchWorkers()])
    } finally {
      setLoading(false)
    }
  }, [fetchScheduledOrders, fetchDispatches, fetchVehicles, fetchWorkers])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  const handleSelectOrder = async (order) => {
    setSelectedOrder(order)
    setDetailLoading(true)
    setConflicts(null)
    setSelectedVehicle(null)
    setSelectedWorkers([])
    setTimeRange(null)
    try {
      const res = await request.get(`/orders/${order.id}`)
      setOrderDetail(res.data)
    } catch (err) {
      message.error('获取订单详情失败')
    } finally {
      setDetailLoading(false)
    }
  }

  const handleCheckConflict = async () => {
    if (!selectedVehicle || selectedWorkers.length === 0 || !timeRange || !timeRange[0] || !timeRange[1]) {
      message.warning('请选择车辆、工人和时间范围')
      return
    }
    setConflictLoading(true)
    setConflicts(null)
    try {
      const res = await request.get('/dispatches/conflicts/check', {
        params: {
          vehicle_id: selectedVehicle,
          worker_ids: JSON.stringify(selectedWorkers),
          start_time: timeRange[0].toISOString(),
          end_time: timeRange[1].toISOString()
        }
      })
      setConflicts(res.data)
      const hasConflict = (res.data?.vehicle_conflicts?.length || 0) > 0 || (res.data?.worker_conflicts?.length || 0) > 0
      if (hasConflict) {
        message.warning('存在时间冲突')
      } else {
        message.success('无时间冲突')
      }
    } catch (err) {
      message.error('检测冲突失败')
    } finally {
      setConflictLoading(false)
    }
  }

  const handleConfirmDispatch = async () => {
    if (!selectedOrder) {
      message.warning('请选择订单')
      return
    }
    if (!selectedVehicle || selectedWorkers.length === 0 || !timeRange || !timeRange[0] || !timeRange[1]) {
      message.warning('请选择车辆、工人和时间范围')
      return
    }
    try {
      await request.post('/dispatches', {
        order_id: selectedOrder.id,
        vehicle_id: selectedVehicle,
        workers: selectedWorkers,
        start_time: timeRange[0].toISOString(),
        end_time: timeRange[1].toISOString()
      })
      message.success('派单成功')
      setSelectedOrder(null)
      setOrderDetail(null)
      setConflicts(null)
      setSelectedVehicle(null)
      setSelectedWorkers([])
      setTimeRange(null)
      fetchAll()
    } catch (err) {
      message.error('派单失败')
    }
  }

  const handleReassign = (dispatch) => {
    setReassignDispatch(dispatch)
    reassignForm.resetFields()
    reassignForm.setFieldsValue({
      vehicle_id: dispatch.vehicle_id,
      workers: dispatch.workers?.map(w => w.id) || [],
      timeRange: [dayjs(dispatch.start_time), dayjs(dispatch.end_time)]
    })
    setReassignModal(true)
  }

  const handleReassignOk = async () => {
    try {
      const values = await reassignForm.validateFields()
      await request.put(`/dispatches/${reassignDispatch.id}/reassign`, {
        vehicle_id: values.vehicle_id,
        workers: values.workers,
        start_time: values.timeRange[0].toISOString(),
        end_time: values.timeRange[1].toISOString()
      })
      message.success('改派成功')
      setReassignModal(false)
      fetchAll()
    } catch (err) {
      if (err.errorFields) return
      message.error('改派失败')
    }
  }

  const handleCancelDispatch = async (dispatch) => {
    Modal.confirm({
      title: '确认取消调度',
      content: '确定要取消该调度吗？',
      onOk: async () => {
        try {
          await request.put(`/dispatches/${dispatch.id}/cancel`)
          message.success('取消成功')
          fetchAll()
        } catch (err) {
          message.error('取消失败')
        }
      }
    })
  }

  const handleCompleteDispatch = async (dispatch) => {
    Modal.confirm({
      title: '确认完成调度',
      content: '确定要标记该调度为完成吗？',
      onOk: async () => {
        try {
          await request.put(`/dispatches/${dispatch.id}/complete`)
          message.success('已完成')
          fetchAll()
        } catch (err) {
          message.error('操作失败')
        }
      }
    })
  }

  const dispatchColumns = [
    {
      title: '调度ID',
      dataIndex: 'id',
      key: 'id',
      render: (text) => <Text copyable style={{ fontSize: 12 }}>{text?.slice(0, 8)}...</Text>
    },
    {
      title: '订单ID',
      dataIndex: 'order_id',
      key: 'order_id',
      render: (text) => <Text copyable style={{ fontSize: 12 }}>{text?.slice(0, 8)}...</Text>
    },
    {
      title: '车辆',
      dataIndex: 'vehicle',
      key: 'vehicle',
      render: (vehicle) => vehicle?.plate_no || '-'
    },
    {
      title: '工人',
      dataIndex: 'workers',
      key: 'workers',
      render: (workers) => (
        <Space wrap>
          {(workers || []).map(w => (
            <Tag key={w.id} color="blue">{w.name}</Tag>
          ))}
        </Space>
      )
    },
    {
      title: '开始时间',
      dataIndex: 'start_time',
      key: 'start_time',
      render: (text) => text ? dayjs(text).format('YYYY-MM-DD HH:mm') : '-'
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status) => {
        const info = dispatchStatusMap[status] || { color: 'default', text: status }
        return <Tag color={info.color}>{info.text}</Tag>
      }
    },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => (
        <Space size="small">
          {record.status !== 'completed' && record.status !== 'cancelled' && (
            <Button size="small" onClick={() => handleReassign(record)}>改派</Button>
          )}
          {record.status !== 'completed' && record.status !== 'cancelled' && (
            <Button size="small" danger onClick={() => handleCancelDispatch(record)}>取消</Button>
          )}
          {record.status === 'in_progress' && (
            <Button size="small" type="primary" onClick={() => handleCompleteDispatch(record)}>完成</Button>
          )}
        </Space>
      )
    }
  ]

  return (
    <Spin spinning={loading}>
      <div>
        <Title level={4} style={{ marginBottom: 16 }}>订单调度</Title>

        <Row gutter={16}>
          <Col span={10}>
            <Card
              title="待调度订单"
              style={{ height: 500, overflow: 'auto' }}
              bodyStyle={{ padding: 0 }}
            >
              {scheduledOrders.length === 0 ? (
                <Empty description="暂无待调度订单" style={{ marginTop: 60 }} />
              ) : (
                <List
                  dataSource={scheduledOrders}
                  renderItem={(item) => (
                    <List.Item
                      key={item.id}
                      onClick={() => handleSelectOrder(item)}
                      style={{
                        cursor: 'pointer',
                        padding: '12px 16px',
                        background: selectedOrder?.id === item.id ? '#e6f7ff' : undefined,
                        borderLeft: selectedOrder?.id === item.id ? '3px solid #1890ff' : undefined
                      }}
                    >
                      <List.Item.Meta
                        title={
                          <Space>
                            <Text strong>订单 {item.id?.slice(0, 8)}</Text>
                            <Tag color={orderStatusMap[item.status]?.color || 'default'}>
                              {orderStatusMap[item.status]?.text || item.status}
                            </Tag>
                          </Space>
                        }
                        description={
                          <div>
                            <div>预约时间: {item.scheduled_start_time ? dayjs(item.scheduled_start_time).format('YYYY-MM-DD HH:mm') : '-'}</div>
                            <div>地址: {item.estimate?.from_address || '-'}</div>
                            <div>金额: ¥{item.final_amount || 0}</div>
                          </div>
                        }
                      />
                    </List.Item>
                  )}
                />
              )}
            </Card>
          </Col>

          <Col span={14}>
            <Card
              title="调度面板"
              style={{ height: 500, overflow: 'auto' }}
            >
              {!selectedOrder ? (
                <Empty description="请从左侧选择订单" style={{ marginTop: 100 }} />
              ) : (
                <Spin spinning={detailLoading}>
                  {orderDetail && (
                    <>
                      <Descriptions title="订单详情" column={2} size="small" bordered>
                        <Descriptions.Item label="订单ID">{orderDetail.id?.slice(0, 12)}...</Descriptions.Item>
                        <Descriptions.Item label="金额">¥{orderDetail.final_amount || 0}</Descriptions.Item>
                        <Descriptions.Item label="出发地" span={2}>{orderDetail.estimate?.from_address || '-'}</Descriptions.Item>
                        <Descriptions.Item label="目的地" span={2}>{orderDetail.estimate?.to_address || '-'}</Descriptions.Item>
                        <Descriptions.Item label="距离">{orderDetail.estimate?.distance_km || 0} km</Descriptions.Item>
                        <Descriptions.Item label="预约时间">
                          {orderDetail.scheduled_start_time ? dayjs(orderDetail.scheduled_start_time).format('YYYY-MM-DD HH:mm') : '-'}
                        </Descriptions.Item>
                      </Descriptions>

                      <Divider />

                      <Form layout="vertical">
                        <Form.Item label="选择车辆" required>
                          <Select
                            placeholder="请选择车辆"
                            value={selectedVehicle}
                            onChange={setSelectedVehicle}
                            allowClear
                          >
                            {vehicles.map(v => (
                              <Option key={v.id} value={v.id}>
                                {v.plate_no} - {v.capacity}吨
                              </Option>
                            ))}
                          </Select>
                        </Form.Item>

                        <Form.Item label="选择工人" required>
                          <Checkbox.Group
                            value={selectedWorkers}
                            onChange={setSelectedWorkers}
                            style={{ width: '100%' }}
                          >
                            <Space direction="vertical" style={{ width: '100%' }}>
                              {workers.map(w => (
                                <div key={w.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <Checkbox value={w.id}>
                                    <Text>{w.name}</Text>
                                    <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>{w.phone}</Text>
                                  </Checkbox>
                                  <Space size={4} wrap>
                                    {(w.skills || []).map(s => (
                                      <Tag key={s} color="purple" style={{ fontSize: 11 }}>{s}</Tag>
                                    ))}
                                  </Space>
                                </div>
                              ))}
                            </Space>
                          </Checkbox.Group>
                        </Form.Item>

                        <Form.Item label="时间范围" required>
                          <RangePicker
                            showTime
                            value={timeRange}
                            onChange={setTimeRange}
                            style={{ width: '100%' }}
                            format="YYYY-MM-DD HH:mm"
                          />
                        </Form.Item>

                        {conflicts && (
                          <Form.Item>
                            {conflicts.vehicle_conflicts?.length > 0 && (
                              <Alert
                                type="error"
                                showIcon
                                message="车辆时间冲突"
                                description={
                                  <ul>
                                    {conflicts.vehicle_conflicts.map((c, i) => (
                                      <li key={i}>
                                        订单 {c.order_id?.slice(0, 8)}: {dayjs(c.start_time).format('MM-DD HH:mm')} ~ {dayjs(c.end_time).format('MM-DD HH:mm')}
                                      </li>
                                    ))}
                                  </ul>
                                }
                                style={{ marginBottom: 8 }}
                              />
                            )}
                            {conflicts.worker_conflicts?.length > 0 && (
                              <Alert
                                type="error"
                                showIcon
                                message="工人时间冲突"
                                description={
                                  <ul>
                                    {conflicts.worker_conflicts.map((w, i) => (
                                      <li key={i}>
                                        工人ID {w.worker_id?.slice(0, 8)}:
                                        {w.conflicts.map((c, j) => (
                                          <div key={j}>
                                            订单 {c.order_id?.slice(0, 8)}: {dayjs(c.start_time).format('MM-DD HH:mm')} ~ {dayjs(c.end_time).format('MM-DD HH:mm')}
                                          </div>
                                        ))}
                                      </li>
                                    ))}
                                  </ul>
                                }
                              />
                            )}
                            {conflicts.vehicle_conflicts?.length === 0 && conflicts.worker_conflicts?.length === 0 && (
                              <Alert type="success" showIcon message="无时间冲突" />
                            )}
                          </Form.Item>
                        )}

                        <Form.Item>
                          <Space>
                            <Button onClick={handleCheckConflict} loading={conflictLoading}>
                              检测冲突
                            </Button>
                            <Button type="primary" onClick={handleConfirmDispatch}>
                              确认派单
                            </Button>
                          </Space>
                        </Form.Item>
                      </Form>
                    </>
                  )}
                </Spin>
              )}
            </Card>
          </Col>
        </Row>

        <Card title="已派单列表" style={{ marginTop: 16 }}>
          <Table
            columns={dispatchColumns}
            dataSource={dispatches}
            rowKey="id"
            loading={loading}
            pagination={{ pageSize: 10 }}
          />
        </Card>

        <Modal
          title="改派调度"
          open={reassignModal}
          onOk={handleReassignOk}
          onCancel={() => setReassignModal(false)}
          destroyOnClose
          width={600}
        >
          <Form form={reassignForm} layout="vertical">
            <Form.Item
              name="vehicle_id"
              label="选择车辆"
              rules={[{ required: true, message: '请选择车辆' }]}
            >
              <Select placeholder="请选择车辆">
                {vehicles.map(v => (
                  <Option key={v.id} value={v.id}>
                    {v.plate_no} - {v.capacity}吨
                  </Option>
                ))}
              </Select>
            </Form.Item>
            <Form.Item
              name="workers"
              label="选择工人"
              rules={[{ required: true, message: '请选择工人' }]}
            >
              <Checkbox.Group style={{ width: '100%' }}>
                <Space direction="vertical" style={{ width: '100%' }}>
                  {workers.map(w => (
                    <div key={w.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Checkbox value={w.id}>
                        <Text>{w.name}</Text>
                        <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>{w.phone}</Text>
                      </Checkbox>
                      <Space size={4} wrap>
                        {(w.skills || []).map(s => (
                          <Tag key={s} color="purple" style={{ fontSize: 11 }}>{s}</Tag>
                        ))}
                      </Space>
                    </div>
                  ))}
                </Space>
              </Checkbox.Group>
            </Form.Item>
            <Form.Item
              name="timeRange"
              label="时间范围"
              rules={[{ required: true, message: '请选择时间范围' }]}
            >
              <RangePicker
                showTime
                style={{ width: '100%' }}
                format="YYYY-MM-DD HH:mm"
              />
            </Form.Item>
          </Form>
        </Modal>
      </div>
    </Spin>
  )
}

export default OrderDispatch
