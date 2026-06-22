import React, { useState, useEffect } from 'react'
import { 
  Table, Card, Typography, Tag, Button, Space, message, Drawer, 
  Descriptions, Spin, Empty, Row, Col, Statistic, Divider, Alert
} from 'antd'
import { PlusOutlined, EyeOutlined, ShoppingOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import request from '../../utils/request.js'
import dayjs from 'dayjs'
import { getUser } from '../../utils/auth.js'

const { Title, Text } = Typography

const LARGE_ITEM_LABELS = {
  piano: '钢琴',
  fridge: '冰箱',
  washing_machine: '洗衣机',
  air_conditioner: '空调',
  wardrobe: '衣柜',
  bed: '床',
  sofa: '沙发',
  tv: '电视',
  dining_table: '餐桌',
  bookshelf: '书架'
}

const DISASSEMBLY_LABELS = {
  wardrobe: '衣柜',
  bed: '床',
  air_conditioner: '空调',
  tv: '电视',
  bookshelf: '书架'
}

const STATUS_MAP = {
  pending: { color: 'default', text: '待审核' },
  reviewing: { color: 'processing', text: '审核中' },
  confirmed: { color: 'success', text: '已通过' },
  rejected: { color: 'error', text: '已拒绝' }
}

function EstimateList() {
  const navigate = useNavigate()
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [currentRecord, setCurrentRecord] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [createOrderLoading, setCreateOrderLoading] = useState(false)

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const user = getUser()
      const res = await request.get('/estimates', { params: { customer_id: user?.id } })
      setData(res || [])
    } catch (err) {
    } finally {
      setLoading(false)
    }
  }

  const handleViewDetail = async (record) => {
    setCurrentRecord(record)
    setDrawerOpen(true)
  }

  const handleCreateOrder = async (record) => {
    setCreateOrderLoading(true)
    try {
      await request.post('/orders', { estimate_id: record.id })
      message.success('订单创建成功')
      navigate('/customer/order-list')
    } catch (err) {
    } finally {
      setCreateOrderLoading(false)
    }
  }

  const columns = [
    {
      title: '编号',
      dataIndex: 'id',
      key: 'id',
      width: 100,
      render: (text) => <Text copyable>{text?.substring(0, 8)}...</Text>
    },
    {
      title: '出发地址',
      dataIndex: 'from_address',
      key: 'from_address',
      ellipsis: true
    },
    {
      title: '到达地址',
      dataIndex: 'to_address',
      key: 'to_address',
      ellipsis: true
    },
    {
      title: '预估总价',
      dataIndex: 'total_price',
      key: 'total_price',
      width: 120,
      render: (text) => <span style={{ fontWeight: 'bold', color: '#cf1322' }}>¥{text || 0}</span>
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status) => {
        const info = STATUS_MAP[status] || { color: 'default', text: status }
        return <Tag color={info.color}>{info.text}</Tag>
      }
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 170,
      render: (text) => dayjs(text).format('YYYY-MM-DD HH:mm')
    },
    {
      title: '操作',
      key: 'action',
      width: 200,
      render: (_, record) => (
        <Space>
          {(record.status === 'pending' || record.status === 'reviewing') && (
            <Button 
              type="link" 
              size="small" 
              icon={<EyeOutlined />}
              onClick={() => handleViewDetail(record)}
            >
              查看
            </Button>
          )}
          {record.status === 'confirmed' && (
            <>
              <Button 
                type="primary" 
                size="small" 
                icon={<ShoppingOutlined />}
                loading={createOrderLoading}
                onClick={() => handleCreateOrder(record)}
              >
                下单
              </Button>
              <Button 
                type="link" 
                size="small" 
                icon={<EyeOutlined />}
                onClick={() => handleViewDetail(record)}
              >
                查看
              </Button>
            </>
          )}
          {record.status === 'rejected' && (
            <Button 
              type="link" 
              size="small" 
              icon={<EyeOutlined />}
              onClick={() => handleViewDetail(record)}
            >
              查看
            </Button>
          )}
        </Space>
      )
    }
  ]

  const renderItemLabels = (items, labelMap) => {
    if (!items || items.length === 0) return '-'
    return items.map(item => labelMap[item] || item).join('、')
  }

  return (
    <div>
      <Space style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }}>
        <Title level={4} style={{ margin: 0 }}>估价列表</Title>
        <Button 
          type="primary" 
          icon={<PlusOutlined />} 
          onClick={() => navigate('/customer/estimate-form')}
        >
          新建估价
        </Button>
      </Space>
      <Card>
        <Table
          columns={columns}
          dataSource={data}
          rowKey="id"
          loading={loading}
          pagination={{ pageSize: 10 }}
          locale={{
            emptyText: <Empty description="暂无估价记录" />
          }}
        />
      </Card>

      <Drawer
        title="估价详情"
        placement="right"
        width={560}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      >
        <Spin spinning={detailLoading}>
          {currentRecord && (
            <div>
              {currentRecord.status === 'rejected' && currentRecord.review_note && (
                <Alert
                  message="审核不通过原因"
                  description={currentRecord.review_note}
                  type="error"
                  showIcon
                  style={{ marginBottom: 16 }}
                />
              )}
              
              <Descriptions title="基本信息" column={1} bordered size="small">
                <Descriptions.Item label="编号">{currentRecord.id}</Descriptions.Item>
                <Descriptions.Item label="状态">
                  <Tag color={STATUS_MAP[currentRecord.status]?.color}>
                    {STATUS_MAP[currentRecord.status]?.text}
                  </Tag>
                </Descriptions.Item>
                <Descriptions.Item label="出发地址">{currentRecord.from_address}</Descriptions.Item>
                <Descriptions.Item label="到达地址">{currentRecord.to_address}</Descriptions.Item>
                <Descriptions.Item label="搬家距离">{currentRecord.distance_km} 公里</Descriptions.Item>
                <Descriptions.Item label="出发楼层">
                  {currentRecord.from_floor} 楼 {currentRecord.from_elevator ? '(有电梯)' : '(无电梯)'}
                </Descriptions.Item>
                <Descriptions.Item label="到达楼层">
                  {currentRecord.to_floor} 楼 {currentRecord.to_elevator ? '(有电梯)' : '(无电梯)'}
                </Descriptions.Item>
                <Descriptions.Item label="大件物品">
                  {renderItemLabels(currentRecord.large_items, LARGE_ITEM_LABELS)}
                </Descriptions.Item>
                <Descriptions.Item label="拆装需求">
                  {renderItemLabels(currentRecord.disassembly_items, DISASSEMBLY_LABELS)}
                </Descriptions.Item>
                <Descriptions.Item label="创建时间">
                  {dayjs(currentRecord.created_at).format('YYYY-MM-DD HH:mm:ss')}
                </Descriptions.Item>
              </Descriptions>

              <Divider />
              <Title level={5}>价格明细</Title>
              <Row gutter={[16, 16]}>
                <Col span={12}>
                  <Statistic title="基础费用" value={currentRecord.base_price} prefix="¥" />
                </Col>
                <Col span={12}>
                  <Statistic title="距离费用" value={currentRecord.distance_price} prefix="¥" />
                </Col>
                <Col span={12}>
                  <Statistic title="楼层费用" value={currentRecord.floor_price} prefix="¥" />
                </Col>
                <Col span={12}>
                  <Statistic title="大件搬运费" value={currentRecord.large_item_price} prefix="¥" />
                </Col>
                <Col span={12}>
                  <Statistic title="拆装费用" value={currentRecord.disassembly_price} prefix="¥" />
                </Col>
                <Col span={12}>
                  <Statistic 
                    title="预估总价" 
                    value={currentRecord.total_price} 
                    prefix="¥" 
                    valueStyle={{ color: '#cf1322', fontWeight: 'bold' }}
                  />
                </Col>
              </Row>

              {currentRecord.status === 'confirmed' && (
                <div style={{ marginTop: 24 }}>
                  <Button 
                    type="primary" 
                    block 
                    size="large"
                    icon={<ShoppingOutlined />}
                    loading={createOrderLoading}
                    onClick={() => handleCreateOrder(currentRecord)}
                  >
                    立即下单
                  </Button>
                </div>
              )}
            </div>
          )}
        </Spin>
      </Drawer>
    </div>
  )
}

export default EstimateList
