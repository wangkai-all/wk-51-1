import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Card, Descriptions, Typography, Form, Input, InputNumber, Button, Space,
  message, Divider, Upload, Steps, Spin, Select, Table, Tag, Row, Col,
  Modal, List
} from 'antd'
import { useParams, useNavigate } from 'react-router-dom'
import { PlusOutlined, UploadOutlined, DeleteOutlined } from '@ant-design/icons'
import request from '../../utils/request.js'
import dayjs from 'dayjs'
import { getUser } from '../../utils/auth.js'

const { Title, Text } = Typography
const { TextArea } = Input
const { Option } = Select

const stepItems = [
  { title: '签到' },
  { title: '物品核对' },
  { title: '损坏记录' },
  { title: '客户签字' },
  { title: '完成' }
]

const typeMap = {
  large_item: '大件搬运',
  overtime: '超时费用',
  other: '其他'
}

function Fulfillment() {
  const { id } = useParams()
  const navigate = useNavigate()
  const currentUser = getUser()

  const [dispatch, setDispatch] = useState(null)
  const [order, setOrder] = useState(null)
  const [fulfillment, setFulfillment] = useState(null)
  const [loading, setLoading] = useState(false)
  const [workerId, setWorkerId] = useState(null)
  const [currentStep, setCurrentStep] = useState(0)

  const [itemList, setItemList] = useState([
    { key: 0, name: '', expected: 0, actual: 0, status: 'ok' }
  ])
  const [itemsSubmitting, setItemsSubmitting] = useState(false)

  const [damageFileList, setDamageFileList] = useState([])
  const [damageItemName, setDamageItemName] = useState('')
  const [damageDescription, setDamageDescription] = useState('')
  const [damageSubmitting, setDamageSubmitting] = useState(false)

  const [signature, setSignature] = useState('')
  const [signSubmitting, setSignSubmitting] = useState(false)

  const [checkingOut, setCheckingOut] = useState(false)

  const [extraForm] = Form.useForm()
  const [extraSubmitting, setExtraSubmitting] = useState(false)

  const fetchDispatch = useCallback(async () => {
    try {
      const res = await request.get(`/dispatches/${id}`)
      const dispatchData = res.data
      setDispatch(dispatchData)
      const workers = dispatchData.workers || []
      const me = workers.find(w => w.user_id === currentUser?.id)
      if (me) {
        setWorkerId(me.id)
      }
      if (dispatchData.order_id) {
        const orderRes = await request.get(`/orders/${dispatchData.order_id}`)
        setOrder(orderRes.data)
      }
      return dispatchData
    } catch (err) {
      message.error('获取调度详情失败')
      return null
    }
  }, [id, currentUser?.id])

  const fetchFulfillment = useCallback(async (orderId) => {
    if (!orderId || !workerId) return
    try {
      const res = await request.get('/fulfillments', {
        params: { order_id: orderId, worker_id: workerId }
      })
      const list = res.data || []
      if (list.length > 0) {
        const latest = list[0]
        setFulfillment(latest)
        const step = computeStep(latest)
        setCurrentStep(step)
      }
    } catch (err) {
      // 忽略错误，可能还没有签到
    }
  }, [workerId])

  const computeStep = (fulfillmentData) => {
    if (!fulfillmentData) return 0
    if (fulfillmentData.status === 'completed') return 4
    if (fulfillmentData.customer_signature) return 3
    if (fulfillmentData.damage_photos && fulfillmentData.damage_photos.length > 0) return 2
    if (fulfillmentData.item_checked && fulfillmentData.item_checked.length > 0) return 1
    if (fulfillmentData.check_in_time) return 1
    return 0
  }

  useEffect(() => {
    const init = async () => {
      setLoading(true)
      const dispatchData = await fetchDispatch()
      if (dispatchData && workerId) {
        await fetchFulfillment(dispatchData.order_id)
      }
      setLoading(false)
    }
    init()
  }, [fetchDispatch, workerId])

  useEffect(() => {
    if (dispatch && workerId) {
      fetchFulfillment(dispatch.order_id)
    }
  }, [dispatch, workerId, fetchFulfillment])

  useEffect(() => {
    if (fulfillment?.item_checked && fulfillment.item_checked.length > 0) {
      setItemList(fulfillment.item_checked.map((item, idx) => ({ key: idx, ...item })))
    }
    if (fulfillment?.damage_photos) {
      setDamageFileList(fulfillment.damage_photos.map((p, i) => ({
        uid: `-${i}`,
        name: p.url?.split('/').pop() || `damage_${i}.jpg`,
        status: 'done',
        url: p.url,
        description: p.description,
        item_name: p.item_name
      })))
    }
    if (fulfillment?.customer_signature) {
      setSignature(fulfillment.customer_signature)
    }
  }, [fulfillment])

  const handleCheckIn = async () => {
    if (!dispatch?.order_id || !workerId) {
      message.warning('缺少必要信息')
      return
    }
    try {
      const res = await request.post('/fulfillments/check-in', {
        order_id: dispatch.order_id,
        worker_id: workerId
      })
      message.success('签到成功')
      setFulfillment(res.data)
      setCurrentStep(1)
    } catch (err) {
      message.error('签到失败')
    }
  }

  const handleAddItem = () => {
    setItemList([...itemList, { key: Date.now(), name: '', expected: 0, actual: 0, status: 'ok' }])
  }

  const handleRemoveItem = (key) => {
    setItemList(itemList.filter(item => item.key !== key))
  }

  const handleItemChange = (key, field, value) => {
    setItemList(itemList.map(item =>
      item.key === key ? { ...item, [field]: value } : item
    ))
  }

  const handleSaveItems = async () => {
    if (!fulfillment) {
      message.warning('请先签到')
      return
    }
    const validItems = itemList.filter(item => item.name && item.name.trim())
    if (validItems.length === 0) {
      message.warning('请至少添加一个物品')
      return
    }
    setItemsSubmitting(true)
    try {
      const res = await request.post(`/fulfillments/${fulfillment.id}/check-items`, {
        item_checked: validItems.map(({ key, ...rest }) => rest)
      })
      message.success('物品核对已保存')
      setFulfillment(res.data)
      setCurrentStep(Math.max(currentStep, 2))
    } catch (err) {
      message.error('保存失败')
    } finally {
      setItemsSubmitting(false)
    }
  }

  const handleUploadDamage = async () => {
    if (!fulfillment) {
      message.warning('请先签到')
      return
    }
    if (damageFileList.length === 0) {
      message.warning('请上传损坏照片')
      return
    }
    setDamageSubmitting(true)
    try {
      const photos = damageFileList
        .filter(f => f.url || f.status === 'done')
        .map(f => ({
          url: f.url || `https://placeholder.damage/${f.uid}.jpg`,
          item_name: f.item_name || damageItemName,
          description: f.description || damageDescription
        }))
      const res = await request.post(`/fulfillments/${fulfillment.id}/upload-damage`, {
        damage_photos: photos
      })
      message.success('损坏记录已保存')
      setFulfillment(res.data)
      setCurrentStep(Math.max(currentStep, 3))
      setDamageItemName('')
      setDamageDescription('')
    } catch (err) {
      message.error('保存失败')
    } finally {
      setDamageSubmitting(false)
    }
  }

  const handleSign = async () => {
    if (!fulfillment) {
      message.warning('请先签到')
      return
    }
    if (!signature.trim()) {
      message.warning('请输入客户签字')
      return
    }
    setSignSubmitting(true)
    try {
      const res = await request.post(`/fulfillments/${fulfillment.id}/sign`, {
        customer_signature: signature.trim()
      })
      message.success('签字已确认')
      setFulfillment(res.data)
      setCurrentStep(3)
    } catch (err) {
      message.error('签字失败')
    } finally {
      setSignSubmitting(false)
    }
  }

  const handleCheckOut = async () => {
    if (!fulfillment) {
      message.warning('请先签到')
      return
    }
    Modal.confirm({
      title: '确认完成作业',
      content: '确定要完成作业吗？如有增项请先提交。',
      onOk: async () => {
        setCheckingOut(true)
        try {
          const res = await request.post(`/fulfillments/${fulfillment.id}/check-out`)
          message.success('作业已完成')
          setFulfillment(res.data)
          setCurrentStep(4)
        } catch (err) {
          message.error('操作失败')
        } finally {
          setCheckingOut(false)
        }
      }
    })
  }

  const handleSubmitExtra = async () => {
    if (!order) {
      message.warning('订单信息缺失')
      return
    }
    try {
      const values = await extraForm.validateFields()
      setExtraSubmitting(true)
      await request.post('/extras', {
        order_id: order.id,
        type: values.type,
        description: values.description,
        quantity: values.quantity,
        unit_price: values.unit_price
      })
      message.success('增项已提交，等待确认')
      extraForm.resetFields()
    } catch (err) {
      if (err.errorFields) return
      message.error('提交失败')
    } finally {
      setExtraSubmitting(false)
    }
  }

  const extraTotal = useMemo(() => {
    const qty = extraForm.getFieldValue('quantity') || 0
    const price = extraForm.getFieldValue('unit_price') || 0
    return qty * price
  }, [extraForm])

  const itemColumns = [
    {
      title: '物品名称',
      dataIndex: 'name',
      key: 'name',
      render: (_, record) => (
        <Input
          value={record.name}
          onChange={(e) => handleItemChange(record.key, 'name', e.target.value)}
          placeholder="请输入物品名称"
        />
      )
    },
    {
      title: '预期数量',
      dataIndex: 'expected',
      key: 'expected',
      width: 120,
      render: (_, record) => (
        <InputNumber
          min={0}
          value={record.expected}
          onChange={(v) => handleItemChange(record.key, 'expected', v || 0)}
          style={{ width: '100%' }}
        />
      )
    },
    {
      title: '实际数量',
      dataIndex: 'actual',
      key: 'actual',
      width: 120,
      render: (_, record) => (
        <InputNumber
          min={0}
          value={record.actual}
          onChange={(v) => handleItemChange(record.key, 'actual', v || 0)}
          style={{ width: '100%' }}
        />
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (_, record) => (
        <Select
          value={record.status}
          onChange={(v) => handleItemChange(record.key, 'status', v)}
          style={{ width: '100%' }}
        >
          <Option value="ok">完好</Option>
          <Option value="missing">缺失</Option>
          <Option value="damaged">损坏</Option>
        </Select>
      )
    },
    {
      title: '操作',
      key: 'action',
      width: 80,
      render: (_, record) => (
        itemList.length > 1 ? (
          <Button
            type="text"
            danger
            icon={<DeleteOutlined />}
            onClick={() => handleRemoveItem(record.key)}
          />
        ) : null
      )
    }
  ]

  const uploadProps = {
    beforeUpload: () => false,
    fileList: damageFileList,
    onChange: ({ fileList }) => {
      const newList = fileList.map(f => {
        if (f.originFileObj && !f.url) {
          return { ...f, url: `https://placeholder.damage/${f.uid || Date.now()}.jpg` }
        }
        return f
      })
      setDamageFileList(newList)
    }
  }

  if (loading) {
    return (
      <div style={{ padding: 24 }}>
        <Spin size="large" />
      </div>
    )
  }

  return (
    <div>
      <Title level={4} style={{ marginBottom: 16 }}>现场履约</Title>

      <Card style={{ marginBottom: 16 }}>
        <Steps current={currentStep} items={stepItems} />
      </Card>

      {order && dispatch && (
        <Card title="订单信息" style={{ marginBottom: 16 }}>
          <Descriptions bordered column={2} size="small">
            <Descriptions.Item label="订单ID">{order.id?.slice(0, 12)}...</Descriptions.Item>
            <Descriptions.Item label="金额">¥{order.final_amount || 0}</Descriptions.Item>
            <Descriptions.Item label="出发地" span={2}>
              {order.estimate?.from_address || '-'}
            </Descriptions.Item>
            <Descriptions.Item label="目的地" span={2}>
              {order.estimate?.to_address || '-'}
            </Descriptions.Item>
            <Descriptions.Item label="预约时间">
              {order.scheduled_start_time ? dayjs(order.scheduled_start_time).format('YYYY-MM-DD HH:mm') : '-'}
            </Descriptions.Item>
            <Descriptions.Item label="当前状态">
              <Tag color="blue">{dispatch.status}</Tag>
            </Descriptions.Item>
          </Descriptions>
        </Card>
      )}

      <Card
        title="签到"
        style={{ marginBottom: 16 }}
        extra={
          <Text type="secondary">
            签到时间: {fulfillment?.check_in_time ? dayjs(fulfillment.check_in_time).format('YYYY-MM-DD HH:mm:ss') : '未签到'}
          </Text>
        }
      >
        <Row gutter={16}>
          <Col span={12}>
            <Descriptions column={1} size="small">
              <Descriptions.Item label="当前时间">{dayjs().format('YYYY-MM-DD HH:mm:ss')}</Descriptions.Item>
              <Descriptions.Item label="签到位置">{order?.estimate?.from_address || '-'}</Descriptions.Item>
              <Descriptions.Item label="操作工人">{currentUser?.name || '-'}</Descriptions.Item>
            </Descriptions>
          </Col>
          <Col span={12} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Button
              type="primary"
              size="large"
              onClick={handleCheckIn}
              disabled={!!fulfillment?.check_in_time}
            >
              {fulfillment?.check_in_time ? '已签到' : '签到'}
            </Button>
          </Col>
        </Row>
      </Card>

      <Card title="物品核对" style={{ marginBottom: 16 }}>
        <Table
          columns={itemColumns}
          dataSource={itemList}
          rowKey="key"
          pagination={false}
          size="small"
        />
        <Space style={{ marginTop: 12 }}>
          <Button icon={<PlusOutlined />} onClick={handleAddItem}>添加物品</Button>
          <Button
            type="primary"
            onClick={handleSaveItems}
            loading={itemsSubmitting}
            disabled={!fulfillment}
          >
            保存物品核对
          </Button>
        </Space>
      </Card>

      <Card title="损坏拍照" style={{ marginBottom: 16 }}>
        <Form layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="物品名称">
                <Input
                  value={damageItemName}
                  onChange={(e) => setDamageItemName(e.target.value)}
                  placeholder="请输入损坏物品名称"
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="损坏描述">
                <Input
                  value={damageDescription}
                  onChange={(e) => setDamageDescription(e.target.value)}
                  placeholder="请输入损坏描述"
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item label="上传照片">
            <Upload
              {...uploadProps}
              listType="picture"
              multiple
              accept="image/*"
            >
              <Button icon={<UploadOutlined />}>上传图片</Button>
            </Upload>
          </Form.Item>
          {damageFileList.length > 0 && (
            <List
              size="small"
              dataSource={damageFileList}
              renderItem={(item) => (
                <List.Item>
                  <Space>
                    {item.url && <img src={item.url} alt="" style={{ width: 60, height: 60, objectFit: 'cover' }} />}
                    <div>
                      <div><Text strong>{item.item_name || damageItemName || '未命名'}</Text></div>
                      <div><Text type="secondary">{item.description || damageDescription || '无描述'}</Text></div>
                    </div>
                  </Space>
                </List.Item>
              )}
            />
          )}
          <Button
            type="primary"
            onClick={handleUploadDamage}
            loading={damageSubmitting}
            disabled={!fulfillment}
          >
            保存损坏记录
          </Button>
        </Form>
      </Card>

      <Card title="客户签字" style={{ marginBottom: 16 }}>
        <Form layout="vertical">
          <Form.Item label="客户签字（姓名或备注）">
            <TextArea
              rows={3}
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
              placeholder="请客户在此输入姓名或备注作为签字确认"
              disabled={!!fulfillment?.customer_signature}
            />
          </Form.Item>
          <Button
            type="primary"
            onClick={handleSign}
            loading={signSubmitting}
            disabled={!fulfillment || !!fulfillment?.customer_signature}
          >
            {fulfillment?.customer_signature ? '已确认签字' : '确认签字'}
          </Button>
        </Form>
      </Card>

      <Card title="增项提交" style={{ marginBottom: 16 }}>
        <Form form={extraForm} layout="vertical" onValuesChange={() => extraForm.setFieldsValue({})}>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                name="type"
                label="增项类型"
                rules={[{ required: true, message: '请选择类型' }]}
              >
                <Select placeholder="请选择类型">
                  <Option value="large_item">大件搬运</Option>
                  <Option value="overtime">超时费用</Option>
                  <Option value="other">其他</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="quantity"
                label="数量"
                rules={[{ required: true, message: '请输入数量' }]}
                initialValue={1}
              >
                <InputNumber min={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="unit_price"
                label="单价（元）"
                rules={[{ required: true, message: '请输入单价' }]}
                initialValue={0}
              >
                <InputNumber min={0} style={{ width: '100%' }} prefix="¥" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="description"
            label="描述"
            rules={[{ required: true, message: '请输入描述' }]}
          >
            <Input placeholder="请输入增项描述" />
          </Form.Item>
          <Form.Item>
            <Space>
              <Text strong>合计: ¥{extraTotal.toFixed(2)}</Text>
              <Button
                type="primary"
                onClick={handleSubmitExtra}
                loading={extraSubmitting}
              >
                提交增项
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      <Card>
        <Space>
          <Button onClick={() => navigate(-1)}>返回</Button>
          <Button
            type="primary"
            size="large"
            onClick={handleCheckOut}
            loading={checkingOut}
            disabled={!fulfillment || fulfillment.status === 'completed'}
          >
            {fulfillment?.status === 'completed' ? '已完成' : '完成作业'}
          </Button>
        </Space>
      </Card>
    </div>
  )
}

export default Fulfillment
