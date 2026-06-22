import React, { useState } from 'react'
import { Layout, Menu, Dropdown, Avatar, Space } from 'antd'
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import {
  UserOutlined,
  LogoutOutlined,
  FormOutlined,
  UnorderedListOutlined,
  DashboardOutlined,
  CarOutlined,
  SolutionOutlined,
  ProfileOutlined,
  BarChartOutlined
} from '@ant-design/icons'
import { getUser, removeToken } from '../utils/auth.js'

const { Header, Sider, Content } = Layout

const menuItems = [
  {
    key: 'customer',
    icon: <UserOutlined />,
    label: '客户中心',
    children: [
      { key: '/customer/estimate-form', icon: <FormOutlined />, label: '估价表单' },
      { key: '/customer/estimate-list', icon: <UnorderedListOutlined />, label: '估价列表' },
      { key: '/customer/order-list', icon: <ProfileOutlined />, label: '我的订单' }
    ]
  },
  {
    key: 'dispatcher',
    icon: <CarOutlined />,
    label: '调度中心',
    children: [
      { key: '/dispatcher/dashboard', icon: <DashboardOutlined />, label: '调度看板' },
      { key: '/dispatcher/order-dispatch', icon: <SolutionOutlined />, label: '订单调度' }
    ]
  },
  {
    key: 'worker',
    icon: <SolutionOutlined />,
    label: '工人中心',
    children: [
      { key: '/worker/task-list', icon: <UnorderedListOutlined />, label: '工人任务' },
      { key: '/worker/fulfillment', icon: <ProfileOutlined />, label: '现场履约' }
    ]
  },
  {
    key: 'admin',
    icon: <BarChartOutlined />,
    label: '运营管理',
    children: [
      { key: '/admin/operations-dashboard', icon: <DashboardOutlined />, label: '运营看板' }
    ]
  }
]

function MainLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(false)
  const user = getUser()

  const handleMenuClick = ({ key }) => {
    navigate(key)
  }

  const handleLogout = () => {
    removeToken()
    navigate('/login')
  }

  const userMenuItems = [
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      onClick: handleLogout
    }
  ]

  const getSelectedKey = () => {
    if (location.pathname.startsWith('/worker/fulfillment')) {
      return '/worker/fulfillment'
    }
    if (location.pathname.startsWith('/customer/order-detail')) {
      return '/customer/order-list'
    }
    return location.pathname
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider collapsible collapsed={collapsed} onCollapse={setCollapsed}>
        <div style={{ height: 32, margin: 16, background: 'rgba(255, 255, 255, 0.2)' }} />
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[getSelectedKey()]}
          items={menuItems}
          onClick={handleMenuClick}
        />
      </Sider>
      <Layout>
        <Header style={{ padding: '0 24px', background: '#fff', display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
          <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
            <Space style={{ cursor: 'pointer' }}>
              <Avatar icon={<UserOutlined />} />
              <span>{user?.name || '用户'}</span>
            </Space>
          </Dropdown>
        </Header>
        <Content style={{ margin: '24px 16px', padding: 24, background: '#fff', minHeight: 280 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}

export default MainLayout
