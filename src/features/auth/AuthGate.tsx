import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Form, Input, Spin } from 'antd';
import { request, type Session } from '../../api/client';
import { ParticleField } from '../../components/fx/ParticleField';
import { ReloadOutlined, DisconnectOutlined } from '@ant-design/icons';
import './auth-connection.css';

export function AuthGate({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [connectionFailed, setConnectionFailed] = useState(false);
  const session = useQuery({
    queryKey: ['session'],
    queryFn: () => request<Session>('/auth/session'),
    refetchInterval: 60000,
  });
  const login = useMutation({
    mutationFn: (body: { username: string; password: string }) =>
      request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['session'] }),
  });
  useEffect(() => {
    if (session.isError) setConnectionFailed(true);
    else if (session.data) setConnectionFailed(false);
  }, [session.isError, session.data]);
  useEffect(() => {
    const expired = () => {
      client.clear();
      client.setQueryData(['session'], { enabled: true, authenticated: false });
    };
    window.addEventListener('session-expired', expired);
    return () => window.removeEventListener('session-expired', expired);
  }, [client]);
  if (session.isPending && !connectionFailed)
    return (
      <div className="auth-screen">
        <Spin size="large" />
      </div>
    );
  if (session.isError || (!session.data && connectionFailed))
    return (
      <div className="auth-screen">
        <section className="connection-card" aria-labelledby="connection-title">
          <div className="connection-brand">
            <span aria-hidden="true" />
            BatteryScientist
          </div>
          <div
            className={`connection-symbol ${session.isFetching ? 'is-retrying' : ''}`}
            aria-hidden="true"
          >
            <DisconnectOutlined />
          </div>
          <h1 id="connection-title">连接暂时中断</h1>
          <p>暂时无法连接研究服务，请稍后重试。</p>
          <Button
            className="connection-retry"
            icon={<ReloadOutlined />}
            loading={session.isFetching}
            onClick={() => session.refetch()}
          >
            {session.isFetching ? '正在连接' : '重新连接'}
          </Button>
          <small role="status" aria-live="polite">
            {session.isFetching ? '正在尝试恢复连接…' : '连接恢复后，即可继续进入研究空间'}
          </small>
        </section>
      </div>
    );
  if (!session.data?.authenticated)
    return (
      <div className="auth-screen">
        <ParticleField density={1.2} />
        <Card title="BatteryScientist · 科研工作台" className="auth-card spotlight">
          <p>登录你的研究空间</p>
          <Form layout="vertical" onFinish={(values) => login.mutate(values)}>
            <Form.Item
              name="username"
              label="用户名"
              rules={[{ required: true, message: '请输入用户名' }]}
            >
              <Input autoComplete="username" maxLength={128} />
            </Form.Item>
            <Form.Item
              name="password"
              label="密码"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password autoComplete="current-password" maxLength={1024} />
            </Form.Item>
            {login.isError && <Alert type="error" message={login.error.message} />}
            <Button type="primary" htmlType="submit" loading={login.isPending} block>
              登录
            </Button>
          </Form>
        </Card>
      </div>
    );
  return <>{children}</>;
}
