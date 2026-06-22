import React, { useState } from 'react'
import { Form, Input, Button, Card, Typography, message, Spin } from 'antd'
import { UserOutlined, LockOutlined, TruckOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import request from '../utils/request.js'
import { setToken, setUser } from '../utils/auth.js'

const { Title, Text } = Typography

function Login() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)

  const onFinish = async (values) => {
    setLoading(true)
    try {
      const res = await request.post('/users/login', values)
      setToken(res.token)
      setUser(res.user)
      message.success('登录成功')
      const role = res.user?.role
      if (role === 'customer') {
        navigate('/customer/estimate-form')
      } else if (role === 'dispatcher') {
        navigate('/dispatcher/dashboard')
      } else if (role === 'worker') {
        navigate('/worker/task-list')
      } else if (role === 'admin') {
        navigate('/admin/operations-dashboard')
      } else {
        navigate('/customer/estimate-form')
      }
    } catch (err) {
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
    }}>
      <Spin spinning={loading}>
        <Card style={{ width: 420, boxShadow: '0 10px 40px rgba(0,0,0,0.15)', borderRadius: 12 }}>
          <div style={{ textAlign: 'center', marginBottom: 32 }}>
            <div style={{ 
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 64,
              height: 64,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #1890ff 0%, #722ed1 100%)',
              marginBottom: 16
            }}>
              <TruckOutlined style={{ fontSize: 32, color: '#fff' }} />
            </div>
            <Title level={3} style={{ marginBottom: 8, color: '#262626' }}>安心搬家公司</Title>
            <Text style={{ color: '#8c8c8c', fontSize: 14 }}>专业搬家，省心省力</Text>
          </div>
          <Form
            name="login"
            onFinish={onFinish}
            size="large"
          >
            <Form.Item
              name="username"
              rules={[{ required: true, message: '请输入用户名' }]}
            >
              <Input prefix={<UserOutlined style={{ color: '#bfbfbf' }} />} placeholder="请输入用户名" />
            </Form.Item>
            <Form.Item
              name="password"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password prefix={<LockOutlined style={{ color: '#bfbfbf' }} />} placeholder="请输入密码" />
            </Form.Item>
            <Form.Item style={{ marginBottom: 0 }}>
              <Button 
                type="primary" 
                htmlType="submit" 
                loading={loading} 
                block
                style={{ height: 44, borderRadius: 6 }}
              >
                登录
              </Button>
            </Form.Item>
          </Form>
        </Card>
      </Spin>
    </div>
  )
}

export default Login
