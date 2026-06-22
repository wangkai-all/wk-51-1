import React, { useState } from 'react'
import { 
  Form, Input, InputNumber, Switch, Button, Card, Typography, 
  Space, message, Spin, Col, Row, Divider, Statistic, Checkbox
} from 'antd'
import { useNavigate } from 'react-router-dom'
import request from '../../utils/request.js'
import { getUser } from '../../utils/auth.js'
import { CalculatorOutlined, SendOutlined } from '@ant-design/icons'

const { Title, Text } = Typography

const LARGE_ITEM_OPTIONS = [
  { label: '钢琴', value: 'piano' },
  { label: '冰箱', value: 'fridge' },
  { label: '洗衣机', value: 'washing_machine' },
  { label: '空调', value: 'air_conditioner' },
  { label: '衣柜', value: 'wardrobe' },
  { label: '床', value: 'bed' },
  { label: '沙发', value: 'sofa' },
  { label: '电视', value: 'tv' },
  { label: '餐桌', value: 'dining_table' },
  { label: '书架', value: 'bookshelf' }
]

const DISASSEMBLY_OPTIONS = [
  { label: '衣柜', value: 'wardrobe' },
  { label: '床', value: 'bed' },
  { label: '空调', value: 'air_conditioner' },
  { label: '电视', value: 'tv' },
  { label: '书架', value: 'bookshelf' }
]

function EstimateForm() {
  const navigate = useNavigate()
  const [form] = Form.useForm()
  const [loading, setLoading] = useState(false)
  const [calcLoading, setCalcLoading] = useState(false)
  const [priceDetail, setPriceDetail] = useState(null)

  const handleCalculate = async () => {
    try {
      const values = await form.validateFields(['distance_km', 'from_floor', 'to_floor'])
      setCalcLoading(true)
      const allValues = form.getFieldsValue()
      const res = await request.post('/estimates/calculate', {
        distance_km: values.distance_km,
        from_floor: values.from_floor || 0,
        to_floor: values.to_floor || 0,
        from_elevator: allValues.from_elevator || false,
        to_elevator: allValues.to_elevator || false,
        large_items: allValues.large_items || [],
        disassembly_items: allValues.disassembly_items || []
      })
      setPriceDetail(res)
      message.success('价格计算完成')
    } catch (err) {
    } finally {
      setCalcLoading(false)
    }
  }

  const onFinish = async (values) => {
    setLoading(true)
    try {
      const user = getUser()
      await request.post('/estimates', {
        ...values,
        customer_id: user?.id,
        from_elevator: values.from_elevator || false,
        to_elevator: values.to_elevator || false,
        large_items: values.large_items || [],
        disassembly_items: values.disassembly_items || []
      })
      message.success('估价申请提交成功')
      navigate('/customer/estimate-list')
    } catch (err) {
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <Title level={4} style={{ marginBottom: 24 }}>在线估价</Title>
      <Row gutter={24}>
        <Col span={14}>
          <Card>
            <Spin spinning={loading}>
              <Form
                form={form}
                layout="vertical"
                onFinish={onFinish}
                initialValues={{
                  from_elevator: false,
                  to_elevator: false,
                  large_items: [],
                  disassembly_items: []
                }}
              >
                <Title level={5}>搬家信息</Title>
                <Row gutter={16}>
                  <Col span={12}>
                    <Form.Item
                      name="from_address"
                      label="出发地址"
                      rules={[{ required: true, message: '请输入出发地址' }]}
                    >
                      <Input placeholder="请输入详细出发地址" />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      name="to_address"
                      label="到达地址"
                      rules={[{ required: true, message: '请输入到达地址' }]}
                    >
                      <Input placeholder="请输入详细到达地址" />
                    </Form.Item>
                  </Col>
                </Row>
                <Form.Item
                  name="distance_km"
                  label="搬家距离（公里）"
                  rules={[{ required: true, message: '请输入搬家距离' }]}
                >
                  <InputNumber min={0} style={{ width: '100%' }} placeholder="请输入搬家距离" />
                </Form.Item>

                <Divider style={{ margin: '16px 0' }} />
                <Title level={5}>楼层信息</Title>
                <Row gutter={16}>
                  <Col span={12}>
                    <Form.Item
                      name="from_floor"
                      label="出发楼层"
                      rules={[{ required: true, message: '请输入出发楼层' }]}
                    >
                      <InputNumber min={0} style={{ width: '100%' }} placeholder="请输入楼层数" />
                    </Form.Item>
                    <Form.Item
                      name="from_elevator"
                      label="出发楼层是否有电梯"
                      valuePropName="checked"
                    >
                      <Switch checkedChildren="有" unCheckedChildren="无" />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      name="to_floor"
                      label="到达楼层"
                      rules={[{ required: true, message: '请输入到达楼层' }]}
                    >
                      <InputNumber min={0} style={{ width: '100%' }} placeholder="请输入楼层数" />
                    </Form.Item>
                    <Form.Item
                      name="to_elevator"
                      label="到达楼层是否有电梯"
                      valuePropName="checked"
                    >
                      <Switch checkedChildren="有" unCheckedChildren="无" />
                    </Form.Item>
                  </Col>
                </Row>

                <Divider style={{ margin: '16px 0' }} />
                <Title level={5}>大件清单</Title>
                <Form.Item
                  name="large_items"
                  label="请选择需要搬运的大件物品"
                >
                  <Checkbox.Group style={{ width: '100%' }}>
                    <Space wrap>
                      {LARGE_ITEM_OPTIONS.map(item => (
                        <Checkbox key={item.value} value={item.value} style={{ width: 120, marginBottom: 8 }}>
                          {item.label}
                        </Checkbox>
                      ))}
                    </Space>
                  </Checkbox.Group>
                </Form.Item>

                <Divider style={{ margin: '16px 0' }} />
                <Title level={5}>拆装需求</Title>
                <Form.Item
                  name="disassembly_items"
                  label="请选择需要拆装的家具"
                >
                  <Checkbox.Group style={{ width: '100%' }}>
                    <Space wrap>
                      {DISASSEMBLY_OPTIONS.map(item => (
                        <Checkbox key={item.value} value={item.value} style={{ width: 120, marginBottom: 8 }}>
                          {item.label}
                        </Checkbox>
                      ))}
                    </Space>
                  </Checkbox.Group>
                </Form.Item>

                <Divider style={{ margin: '16px 0' }} />
                <Form.Item style={{ marginBottom: 0 }}>
                  <Space>
                    <Button 
                      icon={<CalculatorOutlined />} 
                      onClick={handleCalculate} 
                      loading={calcLoading}
                    >
                      试算价格
                    </Button>
                    <Button 
                      type="primary" 
                      htmlType="submit" 
                      loading={loading}
                      icon={<SendOutlined />}
                    >
                      提交估价
                    </Button>
                  </Space>
                </Form.Item>
              </Form>
            </Spin>
          </Card>
        </Col>
        <Col span={10}>
          <Card title="价格明细" style={{ position: 'sticky', top: 24 }}>
            <Spin spinning={calcLoading}>
              {priceDetail ? (
                <div>
                  <Row gutter={[16, 16]}>
                    <Col span={24}>
                      <Statistic title="基础费用" value={priceDetail.base_price} prefix="¥" />
                    </Col>
                    <Col span={24}>
                      <Statistic title="距离费用" value={priceDetail.distance_price} prefix="¥" />
                    </Col>
                    <Col span={24}>
                      <Statistic title="楼层费用" value={priceDetail.floor_price} prefix="¥" />
                    </Col>
                    <Col span={24}>
                      <Statistic title="大件搬运费" value={priceDetail.large_item_price} prefix="¥" />
                    </Col>
                    <Col span={24}>
                      <Statistic title="拆装费用" value={priceDetail.disassembly_price} prefix="¥" />
                    </Col>
                  </Row>
                  <Divider />
                  <Statistic 
                    title="预估总价" 
                    value={priceDetail.total_price} 
                    prefix="¥" 
                    valueStyle={{ color: '#cf1322', fontSize: 28, fontWeight: 'bold' }}
                  />
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '40px 0', color: '#8c8c8c' }}>
                  <CalculatorOutlined style={{ fontSize: 48, marginBottom: 16, color: '#d9d9d9' }} />
                  <div>填写信息后点击"试算价格"查看明细</div>
                </div>
              )}
            </Spin>
          </Card>
        </Col>
      </Row>
    </div>
  )
}

export default EstimateForm
