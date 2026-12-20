import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Collapse,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
} from 'antd';
import {
  ApiOutlined,
  DeleteOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import { ApiError } from '../../api/client';
import {
  modelConnections,
  type ConnectionTest,
  type ModelProfile,
  type ModelSettings as Settings,
} from '../../api/modelConnections';
import type { Health } from '../../api/client';
import './model-settings.css';

const roleLabels: Record<string, string> = {
  main: '主控 Agent',
  idea_generator: 'Idea 与研究',
  experiment: '实验',
  wiki_agent: 'Wiki',
  paper_writer: '论文写作',
};
const protocolLabels = {
  openai_chat: 'OpenAI Chat Completions',
  anthropic_messages: 'Anthropic Messages',
};

function serviceType(profile: ModelProfile) {
  if (
    profile.protocol === 'anthropic_messages' &&
    profile.base_url.replace(/\/$/, '') === 'https://api.anthropic.com'
  )
    return 'anthropic';
  if (
    profile.protocol === 'openai_chat' &&
    profile.base_url.replace(/\/$/, '') === 'https://api.openai.com/v1'
  )
    return 'openai';
  return 'custom';
}

function SettingsDraftGuard() {
  const { modal } = App.useApp();
  const blocker = useBlocker(true);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, []);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    const dialog = modal.confirm({
      title: '模型配置尚未保存',
      content: '离开后会丢失当前修改。',
      okText: '放弃修改并离开',
      cancelText: '继续编辑',
      onOk: () => blocker.proceed(),
      onCancel: () => blocker.reset(),
    });
    return () => dialog.destroy();
  }, [blocker, modal]);
  return null;
}

export function ModelSettings({ health }: { health?: Health }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['model-connections'],
    queryFn: modelConnections.get,
    refetchOnWindowFocus: false,
  });
  // 草稿独立于查询缓存：后台刷新、测试结果或 409 都不能覆盖正在编辑的内容。
  const [draft, setDraft] = useState<Settings | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showValidation, setShowValidation] = useState(false);
  const [testing, setTesting] = useState<'text' | 'tools' | null>(null);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);
  const [testResult, setTestResult] = useState<ConnectionTest | null>(null);
  const data = draft || query.data;
  const profile = data?.profiles.find((p) => p.id === activeId) || data?.profiles[0];
  const busy = saving || testing !== null;

  function updateProfile(patch: Partial<ModelProfile>) {
    if (!data || !profile) return;
    setDraft({
      ...data,
      profiles: data.profiles.map((p) => (p.id === profile.id ? { ...p, ...patch } : p)),
    });
    setTestResult(null);
    setNotice(null);
  }

  function addConnection() {
    if (!data) return;
    const id = `connection_${crypto.randomUUID().slice(0, 8)}`;
    setDraft({
      ...data,
      profiles: [
        ...data.profiles,
        {
          id,
          name: '新模型连接',
          protocol: 'openai_chat',
          base_url: '',
          model: '',
          api_key_env: '',
          timeout: 120,
          stream: true,
        },
      ],
    });
    setActiveId(id);
    setTestResult(null);
    setNotice(null);
  }

  async function save(): Promise<Settings | undefined> {
    setShowValidation(true);
    if (!data) return;
    const invalid = data.profiles.find(
      (p) =>
        !p.name.trim() ||
        !p.model.trim() ||
        (() => {
          try {
            const url = new URL(p.base_url);
            return !['http:', 'https:'].includes(url.protocol) || !url.hostname;
          } catch {
            return true;
          }
        })(),
    );
    if (invalid) {
      setActiveId(invalid.id);
      setNotice({
        type: 'error',
        text: '请填写连接名称、有效的服务地址和模型名称。',
      });
      return;
    }
    setSaving(true);
    setNotice(null);
    setTestResult(null);
    try {
      const saved = await modelConnections.save(data);
      // 服务端响应不含 Key；保存后同时清除浏览器草稿中的新 Key。
      queryClient.setQueryData(['model-connections'], saved);
      setDraft(null);
      setNotice({ type: 'success', text: '配置已保存。' });
      setShowValidation(false);
      return saved;
    } catch (error) {
      setNotice({
        type: error instanceof ApiError && error.status === 409 ? 'warning' : 'error',
        text: error instanceof Error ? error.message : '保存失败，草稿已保留。',
      });
    } finally {
      setSaving(false);
    }
  }

  async function test(kind: 'text' | 'tools', saved = data) {
    if (!saved || !profile) return;
    setTesting(kind);
    setTestResult(null);
    setNotice(null);
    try {
      setTestResult(await modelConnections.test(saved.revision, profile.id, kind));
    } catch (error) {
      setTestResult({
        ok: false,
        message: error instanceof Error ? error.message : '测试失败，请稍后重试。',
      });
    } finally {
      setTesting(null);
    }
  }

  async function saveAndTest() {
    const saved = await save();
    if (saved) await test('tools', saved);
  }
  const fieldError = (field: 'name' | 'model' | 'base_url') => {
    if (!showValidation || !profile) return undefined;
    if (field === 'base_url') {
      try {
        const url = new URL(profile.base_url);
        if (['http:', 'https:'].includes(url.protocol) && url.hostname) return undefined;
      } catch {
        /* Show inline error below. */
      }
      return '请输入完整的 HTTP 或 HTTPS 服务地址';
    }
    return profile[field].trim()
      ? undefined
      : field === 'name'
        ? '请填写连接名称'
        : '请填写模型名称';
  };

  function removeConnection() {
    if (!data || !profile || data.profiles.length < 2) return;
    const profiles = data.profiles.filter((p) => p.id !== profile.id);
    const roles = Object.fromEntries(
      Object.entries(data.roles).filter(([, id]) => id !== profile.id),
    );
    setDraft({
      ...data,
      profiles,
      roles,
      default: data.default === profile.id ? profiles[0].id : data.default,
    });
    setActiveId(profiles[0].id);
    setTestResult(null);
    setNotice(null);
  }

  return (
    <div className="page model-settings-page">
      {draft && <SettingsDraftGuard />}
      <div className="eyebrow">PREFERENCES</div>
      <div className="page-heading">
        <div>
          <h1>模型配置</h1>
          <p className="page-description">连接你的模型服务，为研究工作流选择合适的模型。</p>
        </div>
        <Button
          icon={<PlusOutlined aria-hidden />}
          onClick={addConnection}
          disabled={!data || busy}
        >
          添加连接
        </Button>
      </div>
      {query.isPending && (
        <div className="model-loading">
          <Spin tip="正在加载">
            <div />
          </Spin>
        </div>
      )}
      {query.isError && (
        <Alert
          type="error"
          showIcon
          message="无法读取模型配置"
          description={query.error.message}
          action={<Button onClick={() => query.refetch()}>重试</Button>}
        />
      )}
      {data && profile && (
        <>
          <div className="model-settings-meta">
            <span>所有项目共用这些模型设置</span>
            {draft && <Tag color="gold">有未保存的修改</Tag>}
          </div>
          <div className="model-settings-layout">
            <nav className="model-connection-list" aria-label="模型连接列表">
              {data.profiles.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={busy}
                  aria-pressed={item.id === profile.id}
                  className={`model-connection-item ${item.id === profile.id ? 'selected' : ''}`}
                  onClick={() => {
                    setActiveId(item.id);
                    setTestResult(null);
                    setNotice(null);
                  }}
                >
                  <span className="model-connection-name">
                    <ApiOutlined aria-hidden />
                    {item.name || '未命名连接'}
                  </span>
                  <span className="model-connection-model">{item.model || '尚未填写模型'}</span>
                  <span>
                    {item.id === data.default && <Tag>默认</Tag>}
                    {item.has_api_key || item.api_key ? 'Key 已配置' : '待配置 Key'}
                  </span>
                </button>
              ))}
            </nav>
            <section className="model-connection-editor" aria-label="编辑模型连接" aria-busy={busy}>
              <div className="model-editor-heading">
                <div>
                  <h2>{profile.name || '新模型连接'}</h2>
                </div>
                <Space wrap>
                  {profile.id !== data.default && (
                    <Button
                      size="small"
                      disabled={busy}
                      onClick={() => {
                        setDraft({ ...data, default: profile.id });
                        setTestResult(null);
                      }}
                    >
                      设为默认
                    </Button>
                  )}
                  {data.profiles.length > 1 && (
                    <Popconfirm
                      title="删除这个连接？"
                      description="引用它的角色将改为使用默认连接；保存后生效。"
                      onConfirm={removeConnection}
                      okText="删除"
                      cancelText="取消"
                    >
                      <Button
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        disabled={busy}
                        aria-label="删除当前连接"
                      />
                    </Popconfirm>
                  )}
                </Space>
              </div>
              <Form layout="vertical" disabled={busy} className="model-connection-form">
                <Form.Item
                  label="连接名称"
                  required
                  htmlFor="connection-name"
                  validateStatus={fieldError('name') ? 'error' : undefined}
                  help={fieldError('name')}
                >
                  <Input
                    id="connection-name"
                    value={profile.name}
                    maxLength={100}
                    onChange={(e) => updateProfile({ name: e.target.value })}
                  />
                </Form.Item>
                <Form.Item label="服务类型" htmlFor="connection-provider">
                  <Select
                    id="connection-provider"
                    value={serviceType(profile)}
                    options={[
                      {
                        value: 'openai',
                        label: 'OpenAI',
                      },
                      {
                        value: 'anthropic',
                        label: 'Anthropic',
                      },
                      {
                        value: 'custom',
                        label: '自定义服务',
                      },
                    ]}
                    onChange={(value) => {
                      if (value === 'openai')
                        updateProfile({
                          protocol: 'openai_chat',
                          base_url: 'https://api.openai.com/v1',
                          model: '',
                        });
                      else if (value === 'anthropic')
                        updateProfile({
                          protocol: 'anthropic_messages',
                          base_url: 'https://api.anthropic.com',
                          model: '',
                        });
                      else updateProfile({ base_url: '', model: '' });
                    }}
                  />
                </Form.Item>
                <Form.Item
                  label="服务地址"
                  validateStatus={fieldError('base_url') ? 'error' : undefined}
                  help={fieldError('base_url')}
                  required
                  htmlFor="connection-url"
                >
                  <Input
                    id="connection-url"
                    value={profile.base_url}
                    placeholder="https://your-provider.example/v1"
                    autoComplete="off"
                    onChange={(e) => updateProfile({ base_url: e.target.value })}
                  />
                </Form.Item>
                <Form.Item label="API Key" htmlFor="connection-key">
                  <Input.Password
                    id="connection-key"
                    value={profile.api_key || ''}
                    autoComplete="new-password"
                    placeholder={
                      profile.has_api_key ? '已配置；填写新 Key 才会替换' : '填写你的 API Key'
                    }
                    onChange={(e) => updateProfile({ api_key: e.target.value })}
                  />
                </Form.Item>
                <Form.Item
                  label="模型名称"
                  validateStatus={fieldError('model') ? 'error' : undefined}
                  help={fieldError('model')}
                  required
                  htmlFor="connection-model"
                >
                  <Input
                    id="connection-model"
                    value={profile.model}
                    placeholder="例如 gpt-6.1-sol"
                    onChange={(e) => updateProfile({ model: e.target.value })}
                  />
                </Form.Item>
                <Collapse
                  ghost
                  items={[
                    {
                      key: 'advanced',
                      label: '高级参数',
                      children: (
                        <>
                          <Form.Item label="接口协议" htmlFor="connection-protocol">
                            <Select
                              id="connection-protocol"
                              value={profile.protocol}
                              options={Object.entries(protocolLabels).map(([value, label]) => ({
                                value,
                                label,
                              }))}
                              onChange={(protocol) => updateProfile({ protocol })}
                            />
                          </Form.Item>
                          <div className="model-advanced-grid">
                            <Form.Item label="请求超时（秒）" htmlFor="connection-timeout">
                              <InputNumber
                                id="connection-timeout"
                                min={1}
                                max={1800}
                                value={profile.timeout || 120}
                                onChange={(value) => updateProfile({ timeout: value || 120 })}
                              />
                            </Form.Item>
                            <Form.Item
                              label="最大输出 Token"
                              htmlFor="connection-tokens"
                              extra="留空使用服务商或平台默认值。"
                            >
                              <InputNumber
                                id="connection-tokens"
                                min={1}
                                max={1000000}
                                value={profile.max_tokens}
                                onChange={(value) => updateProfile({ max_tokens: value })}
                              />
                            </Form.Item>
                          </div>
                          <Form.Item label="流式输出" htmlFor="connection-stream">
                            <Switch
                              id="connection-stream"
                              checked={profile.stream !== false}
                              onChange={(stream) => updateProfile({ stream })}
                            />
                          </Form.Item>
                          <Form.Item
                            label="Key 环境变量"
                            htmlFor="connection-key-env"
                            extra="填写后使用该环境变量中的 Key。"
                          >
                            <Input
                              id="connection-key-env"
                              value={profile.api_key_env || ''}
                              placeholder="例如 MODEL_API_KEY"
                              onChange={(e) =>
                                updateProfile({
                                  api_key_env: e.target.value,
                                  api_key: '',
                                })
                              }
                            />
                          </Form.Item>
                          <Form.Item label="User-Agent" htmlFor="connection-ua">
                            <Input
                              id="connection-ua"
                              value={profile.user_agent || ''}
                              onChange={(e) =>
                                updateProfile({
                                  user_agent: e.target.value || null,
                                })
                              }
                            />
                          </Form.Item>
                        </>
                      ),
                    },
                  ]}
                />
              </Form>
              {notice && <Alert showIcon type={notice.type} message={notice.text} role="status" />}
              {testing && (
                <Alert
                  showIcon
                  type="info"
                  role="status"
                  message={
                    testing === 'text' ? '正在验证文本响应…' : '正在验证工具调用与工具结果续接…'
                  }
                />
              )}
              {testResult && (
                <Alert
                  showIcon
                  type={testResult.ok ? 'success' : 'error'}
                  role="status"
                  message={testResult.message}
                  description={
                    <>
                      {testResult.http_status && <span>HTTP {testResult.http_status} · </span>}
                      {testResult.elapsed_seconds !== undefined && (
                        <span>耗时 {testResult.elapsed_seconds} 秒</span>
                      )}
                      {testResult.request_id && (
                        <div className="model-request-id">请求编号：{testResult.request_id}</div>
                      )}
                    </>
                  }
                />
              )}
            </section>
          </div>
          <Collapse
            className="model-settings-sections"
            items={[
              {
                key: 'roles',
                label: '不同 Agent 使用不同模型',
                children: (
                  <>
                    <p className="model-settings-hint">未单独设置的 Agent 使用默认连接。</p>
                    <div className="model-role-grid">
                      {Object.entries(roleLabels).map(([role, label]) => (
                        <div key={role}>
                          <label htmlFor={`model-role-${role}`}>{label}</label>
                          <Select
                            id={`model-role-${role}`}
                            value={data.roles[role] || ''}
                            disabled={busy}
                            options={[
                              { value: '', label: '使用默认连接' },
                              ...data.profiles.map((p) => ({
                                value: p.id,
                                label: p.name,
                              })),
                            ]}
                            onChange={(id) => {
                              const roles = { ...data.roles };
                              if (id) roles[role] = id;
                              else delete roles[role];
                              setDraft({ ...data, roles });
                              setTestResult(null);
                            }}
                          />
                        </div>
                      ))}
                    </div>
                    <p className="model-settings-hint">审稿和图片生成不在此处设置。</p>
                  </>
                ),
              },
              {
                key: 'engine',
                label: '研究引擎运行信息',
                children: health ? (
                  <dl className="model-engine-info">
                    <dt>运行解释器</dt>
                    <dd>
                      <code>{health.runtime}</code>
                    </dd>
                    <dt>项目根目录</dt>
                    <dd>
                      {health.project_roots.map((p) => (
                        <div key={p}>
                          <code>{p}</code>
                        </div>
                      ))}
                    </dd>
                    <dt>并发策略</dt>
                    <dd>同时运行 {health.concurrency} 个项目</dd>
                  </dl>
                ) : (
                  <p>研究引擎暂时不可用。</p>
                ),
              },
            ]}
          />
          <div className="model-actions-dock" aria-label="配置保存与测试">
            <div className="model-save-status" role="status">
              {draft ? '修改尚未保存' : '当前配置已保存'}
              <small>保存后用于后续新请求</small>
            </div>
            <div className="model-editor-actions">
              <Button
                type="primary"
                icon={<SaveOutlined aria-hidden />}
                loading={saving}
                disabled={testing !== null || !draft}
                onClick={() => void save()}
              >
                保存配置
              </Button>
              <Button
                loading={saving || testing === 'tools'}
                disabled={busy || !draft}
                onClick={() => void saveAndTest()}
              >
                保存并测试
              </Button>
              <Button
                loading={testing === 'text'}
                disabled={busy || !!draft}
                onClick={() => test('text')}
              >
                测试文本
              </Button>
              <Button
                loading={testing === 'tools'}
                disabled={busy || !!draft}
                onClick={() => test('tools')}
              >
                测试工具调用
              </Button>
              <Popconfirm
                title="重新加载配置？"
                description={draft ? '将放弃所有未保存的修改。' : '将获取最新配置。'}
                okText="重新加载"
                cancelText="取消"
                onConfirm={async () => {
                  const refreshed = await query.refetch();
                  if (refreshed.isError) {
                    setNotice({
                      type: 'error',
                      text: '重新加载失败，草稿已保留。',
                    });
                    return;
                  }
                  setDraft(null);
                  setTestResult(null);
                  setNotice(null);
                }}
              >
                <Button icon={<ReloadOutlined aria-hidden />} disabled={busy}>
                  重新加载
                </Button>
              </Popconfirm>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
