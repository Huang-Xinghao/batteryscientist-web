import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, List, Progress, Select, Tag } from 'antd';
import { api, request } from '../../api/client';
import './execution.css';

type Job = {
  id: string;
  status: string;
  error?: string;
  oom_retries?: number;
  gpu_index?: number | null;
};
type Monitor = {
  devices: {
    index: number;
    name: string;
    utilization: number | null;
    used: number;
    total: number;
  }[];
  points: {
    epoch: number;
    total?: number;
    loss?: number;
    trainloss?: number;
    valloss?: number;
    valrmse?: number;
    rmse?: number;
    trainrmse?: number;
  }[];
  log: string;
};
const metrics = {
  trainloss: '训练 Loss',
  loss: 'Loss',
  valloss: '验证 Loss',
  valrmse: '验证 RMSE',
  rmse: 'RMSE',
  trainrmse: '训练 RMSE',
};
type Metric = keyof typeof metrics;

function Training({ points }: Pick<Monitor, 'points'>) {
  const [selected, setSelected] = useState<Metric>();
  const keys = (Object.keys(metrics) as Metric[]).filter((key) =>
    points.some((point) => point[key] !== undefined),
  );
  const metric = selected && keys.includes(selected) ? selected : keys[0];
  const latest = points.at(-1);
  const series = points.filter((point) => point[metric] !== undefined);
  const values = series.map((point) => point[metric]!);
  const min = Math.min(...values),
    max = Math.max(...values);
  return (
    <>
      <h3>
        训练进度{' '}
        {latest && (
          <span>
            Epoch {latest.epoch}
            {latest.total ? ` / ${latest.total}` : ''}
          </span>
        )}
      </h3>
      {!metric ? (
        <p>日志中尚未检测到带 Epoch 的 Loss 或 RMSE。</p>
      ) : (
        <>
          <div className="training-metrics">
            {keys.map((key) => (
              <button key={key} aria-pressed={key === metric} onClick={() => setSelected(key)}>
                {metrics[key]}{' '}
                <strong>
                  {[...points].reverse().find((point) => point[key] !== undefined)?.[key]}
                </strong>
              </button>
            ))}
          </div>
          {values.length > 1 && (
            <figure>
              <svg
                viewBox="0 0 500 108"
                preserveAspectRatio="none"
                role="img"
                aria-label={`${metrics[metric]} 训练曲线`}
              >
                <path d="M0 4H500 M0 54H500 M0 104H500" stroke="var(--line)" />
                <polyline
                  stroke="var(--brand)"
                  strokeWidth="2"
                  fill="none"
                  points={values
                    .map(
                      (value, index) =>
                        `${(index * 500) / (values.length - 1)},${min === max ? 54 : 104 - ((value - min) * 100) / (max - min)}`,
                    )
                    .join(' ')}
                />
              </svg>
              <figcaption>
                Epoch {series[0].epoch} – {series.at(-1)?.epoch} · {metrics[metric]} {min} – {max}
              </figcaption>
            </figure>
          )}
        </>
      )}
    </>
  );
}

const labels: Record<string, string> = {
  completed: '成功',
  running: '运行中',
  failed: '失败',
  blocked: '阻塞',
  pending: '等待中',
  artifact_invalid: '产物无效',
};

export function ExecutionDetails({
  projectId,
  hasQueue,
}: {
  projectId: string;
  hasQueue: boolean;
}) {
  const [selected, setSelected] = useState('');
  const queue = useQuery({
    queryKey: ['execution-details', projectId],
    enabled: hasQueue,
    refetchInterval: 5000,
    queryFn: async () => {
      const file = await api.file(projectId, 'experiment-queue-state.json');
      const parsed = JSON.parse(file.content || '{}');
      if (!Array.isArray(parsed.jobs)) throw new Error('未找到实验队列');
      return parsed.jobs as Job[];
    },
  });
  const jobs = queue.data || [];
  const current =
    jobs.find((job) => job.id === selected) ||
    jobs.find((job) => job.status === 'running') ||
    jobs[0];
  const monitor = useQuery({
    queryKey: ['execution-monitor', projectId, current?.id],
    enabled: !queue.isLoading,
    queryFn: () =>
      request<Monitor>(
        `/projects/${projectId}/execution/monitor?job=${encodeURIComponent(current?.id ?? '')}`,
      ),
    refetchInterval: 5000,
    retry: false,
  });
  const counts = new Map<string, number>();
  for (const job of jobs) counts.set(job.status, (counts.get(job.status) || 0) + 1);
  return (
    <section className="execution-monitor" aria-label="实验执行监控">
      <h3>
        实验队列 <span>每 5 秒刷新</span>
      </h3>
      {queue.isError && <Alert type="error" message="未能读取实验队列" />}
      {[...counts].map(([status, count]) => (
        <Tag key={status}>
          {labels[status] || status} {count}
        </Tag>
      ))}
      {current ? (
        <Select
          aria-label="选择训练任务"
          showSearch
          value={current.id}
          onChange={setSelected}
          options={jobs.map((job) => ({ value: job.id, label: job.id }))}
        />
      ) : (
        <p>等待实验任务进入队列</p>
      )}
      <h3>
        GPU 监控 <span>执行主机整卡占用，含其他进程</span>
      </h3>
      {monitor.isError && (
        <Alert
          type="warning"
          message="监控暂不可用"
          action={<Button onClick={() => monitor.refetch()}>重试</Button>}
        />
      )}
      {monitor.data && (
        <>
          {!monitor.data.devices.length && <p>未检测到可用的 GPU 遥测数据。</p>}
          <div className="gpu-grid">
            {monitor.data.devices.map((device) => (
              <div className="gpu-sample" key={device.index}>
                <strong>
                  GPU {device.index} · {device.name}
                </strong>
                {current?.gpu_index === device.index && <Tag>当前任务</Tag>}
                <div>
                  利用率 {device.utilization === null ? '未知' : `${device.utilization}%`} · 显存{' '}
                  {device.used} / {device.total} MiB
                </div>
                <Progress
                  percent={Math.round((device.used * 100) / device.total)}
                  showInfo={false}
                  size="small"
                />
              </div>
            ))}
          </div>
          {current && (
            <>
              <Training points={monitor.data.points} />
              <details>
                <summary>任务日志 · 末尾片段</summary>
                <pre>{monitor.data.log || '暂无日志输出'}</pre>
              </details>
            </>
          )}
        </>
      )}
      <List
        loading={queue.isLoading}
        dataSource={jobs}
        pagination={{ pageSize: 15 }}
        renderItem={(job) => (
          <List.Item key={job.id}>
            <List.Item.Meta
              title={<button onClick={() => setSelected(job.id)}>{job.id}</button>}
              description={
                job.error || (job.oom_retries ? `显存不足重试 ${job.oom_retries} 次` : null)
              }
            />
            <Tag>{labels[job.status] || job.status}</Tag>
          </List.Item>
        )}
      />
    </section>
  );
}
