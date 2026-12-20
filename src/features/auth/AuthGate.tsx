import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Spin } from 'antd';
import { request, type Session } from '../../api/client';
import { BrandSymbol } from '../../components/BrandSymbol';
import { ArrowRightOutlined, ReloadOutlined, DisconnectOutlined } from '@ant-design/icons';
import './auth-connection.css';
import './login.css';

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
      <main className="login-page">
        <div className="login-brand">
          <BrandSymbol /> BatteryScientist
        </div>
        <svg
          className="login-curves"
          viewBox="0 0 1200 250"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {Array.from({ length: 32 }, (_, index) => (
            <path
              key={index}
              d={`M -10 ${32 + index * 6} C 200 ${40 + index * 9} 300 ${230 - index * 3} 570 ${204 + index * 2} S 950 ${index * 10} 1210 ${90 - index * 2}`}
              opacity={0.36 - index * 0.009}
            />
          ))}
        </svg>
        <section className="login-content" aria-labelledby="login-title">
          <h1 id="login-title">登录你的研究空间</h1>
          <Form layout="vertical" requiredMark={false} onFinish={(values) => login.mutate(values)}>
            <Form.Item
              name="username"
              label="用户名"
              rules={[{ required: true, message: '请输入用户名' }]}
            >
              <Input autoComplete="username" placeholder="请输入用户名" maxLength={128} />
            </Form.Item>
            <Form.Item
              name="password"
              label="密码"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password
                autoComplete="current-password"
                placeholder="请输入密码"
                maxLength={1024}
              />
            </Form.Item>
            {login.isError && <Alert type="error" message={login.error.message} />}
            <Button className="login-submit" htmlType="submit" loading={login.isPending} block>
              <span>登录</span>
              {!login.isPending && <ArrowRightOutlined aria-hidden="true" />}
            </Button>
          </Form>
        </section>
      </main>
    );
  return <>{children}</>;
}
