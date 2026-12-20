import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Collapse, Empty, Select, Slider, Spin, Tag } from 'antd';
import { DatabaseOutlined, ReloadOutlined } from '@ant-design/icons';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { request } from '../../api/client';
import './data-overview.css';

type Dataset = {
  name: string;
  description: string;
  evidence: string[];
  cells: string[];
  availability: string;
};
type Overview = {
  reportExists: boolean;
  datasets: Dataset[];
  sections: { title: string; content: string }[];
};
type Point = { cycle: number; capacity: number; soh: number | null };
type Sample = {
  points: Point[];
  nominalCapacity: number | null;
  method: string;
  dataset: string;
  cell: string;
};
function CapacityChart({ sample }: { sample: Sample }) {
  const [split, setSplit] = useState(20);
  const [metric, setMetric] = useState('capacity');
  const points = sample.points;
  if (points.length < 2) return <Empty description="有效循环不足，暂无法绘制轨迹" />;
  const useSoh = metric === 'soh' && sample.nominalCapacity !== null;
  const values = points.map((p) => (useSoh ? p.soh! : p.capacity));
  const xs = points.map((p) => p.cycle);
  const xmin = Math.min(...xs),
    xmax = Math.max(...xs);
  const ymin = Math.min(...values),
    ymax = Math.max(...values);
  const pad = Math.max((ymax - ymin) * 0.12, 0.01);
  const x = (v: number) => 62 + ((v - xmin) / (xmax - xmin || 1)) * 624;
  const y = (v: number) => 32 + ((ymax + pad - v) / (ymax - ymin + 2 * pad)) * 210;
  const boundary = xmin + ((xmax - xmin) * split) / 100;
  const polyline = points.map((p, i) => `${x(p.cycle)},${y(values[i])}`).join(' ');
  return (
    <div className="data-curve">
      <div className="data-section-heading">
        <div>
          <h3>真实电芯 · 退化轨迹</h3>
          <p>
            {sample.dataset} / {sample.cell} · {points.length} 个有效循环
          </p>
        </div>
        <Select
          aria-label="曲线纵轴"
          value={metric}
          onChange={setMetric}
          options={[
            { value: 'capacity', label: '放电容量 / Ah' },
            { value: 'soh', label: 'SOH', disabled: sample.nominalCapacity === null },
          ]}
        />
      </div>
      <svg
        viewBox="0 0 720 290"
        role="img"
        aria-label="真实容量退化轨迹，展示观测区间与后续目标区间"
      >
        <defs>
          <clipPath id="data-observed">
            <rect x="62" y="25" width={x(boundary) - 62} height="230" />
          </clipPath>
        </defs>
        <rect x="62" y="25" width={x(boundary) - 62} height="230" fill="rgba(62,204,187,.08)" />
        {[0, 1, 2, 3].map((i) => {
          const v = ymin - pad + ((ymax - ymin + 2 * pad) * i) / 3;
          return (
            <g key={i}>
              <line x1="62" x2="686" y1={y(v)} y2={y(v)} stroke="currentColor" opacity=".12" />
              <text x="52" y={y(v) + 4} textAnchor="end">
                {v.toFixed(2)}
              </text>
            </g>
          );
        })}
        <polyline points={polyline} fill="none" stroke="#9f96e8" strokeWidth="2" />
        <polyline
          points={polyline}
          fill="none"
          stroke="#4bd2bc"
          strokeWidth="2"
          clipPath="url(#data-observed)"
        />
        <line
          x1={x(boundary)}
          x2={x(boundary)}
          y1="25"
          y2="255"
          stroke="#4bd2bc"
          strokeDasharray="4 5"
        />
        {[xmin, (xmin + xmax) / 2, xmax].map((v) => (
          <text key={v} x={x(v)} y="274" textAnchor="middle">
            {Math.round(v)}
          </text>
        ))}
        <text x="374" y="289" textAnchor="middle">
          原始循环编号
        </text>
      </svg>
      <div className="data-curve-legend">
        <span>● 观测区间</span>
        <span>● 后续真实轨迹（预测目标）</span>
      </div>
      <label>
        观测区间示意 · 截止循环约 {Math.round(boundary)}
        <Slider
          ariaLabelForHandle="观测区间占比"
          min={5}
          max={90}
          value={split}
          onChange={setSplit}
        />
      </label>
    </div>
  );
}

export default function DataOverview({
  projectId,
  running,
}: {
  projectId: string;
  running: boolean;
}) {
  const endpoint = `/projects/${projectId}/data-overview`;
  const overview = useQuery({
    queryKey: ['data-overview', projectId],
    queryFn: () => request<Overview>(endpoint),
    refetchInterval: running ? 10000 : false,
  });
  const [dataset, setDataset] = useState('');
  const [cell, setCell] = useState('');
  const sampleSection = useRef<HTMLElement>(null);
  const currentDataset =
    overview.data?.datasets.find((d) => d.name === dataset) || overview.data?.datasets[0];
  const currentCell = currentDataset?.cells.includes(cell) ? cell : currentDataset?.cells[0];
  const sample = useQuery({
    queryKey: ['data-sample', projectId, currentDataset?.name, currentCell],
    queryFn: () =>
      request<Sample>(
        `/projects/${projectId}/data-sample?dataset=${encodeURIComponent(currentDataset!.name)}&cell=${encodeURIComponent(currentCell!)}`,
      ),
    enabled: !!currentDataset && !!currentCell,
    staleTime: 60000,
    retry: false,
  });
  if (overview.isPending) return <Spin className="editor-loading" />;
  if (overview.isError)
    return (
      <Alert
        type="error"
        message="数据概览加载失败"
        description={overview.error.message}
        action={<Button onClick={() => overview.refetch()}>重试</Button>}
      />
    );
  const data = overview.data;
  return (
    <div className="data-overview">
      <header className="data-overview-header">
        <div>
          <span className="data-eyebrow">
            <DatabaseOutlined /> DATA EXPLORER
          </span>
          <h2>从数据到预测任务</h2>
          <p>查看数据集介绍与真实电芯轨迹。</p>
        </div>
        <Button
          aria-label="刷新数据概览"
          icon={<ReloadOutlined />}
          onClick={() => overview.refetch()}
        />
      </header>
      {!data.reportExists && <Empty description="数据检索正在进行，报告生成后会自动展示数据概览" />}
      {!data.datasets.length && data.reportExists && (
        <Empty description="报告中尚未识别到本地 BatteryLife 数据集，请在产物中查看完整数据来源" />
      )}
      <div className="dataset-cards">
        {data.datasets.map((item) => (
          <article className="dataset-card" key={item.name}>
            <div className="dataset-card-heading">
              <h3>{item.name}</h3>
              <Tag>{item.availability}</Tag>
            </div>
            <div className="dataset-description">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{item.description}</ReactMarkdown>
            </div>
            <div className="dataset-actions">
              <Button
                onClick={() => {
                  setDataset(item.name);
                  setCell('');
                  sampleSection.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                查看样本
              </Button>
            </div>
          </article>
        ))}
      </div>
      {!!data.sections.length && (
        <section className="data-task">
          <h3>任务匹配 · 报告依据</h3>
          <p className="data-muted">
            输入、目标和适用范围保留报告原文，尚未核实的细节以报告说明为准。
          </p>
          <Collapse
            items={data.sections.map((section, i) => ({
              key: String(i),
              label: section.title,
              children: (
                <div className="markdown">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{section.content}</ReactMarkdown>
                </div>
              ),
            }))}
          />
        </section>
      )}
      {!!currentDataset && (
        <section className="data-samples" ref={sampleSection}>
          <div className="data-section-heading">
            <div>
              <h3>真实样本预览</h3>
              <p>读取只读数据源，检查单个电芯的循环容量。</p>
            </div>
          </div>
          <div className="data-sample-selectors">
            <Select
              aria-label="预览数据集"
              value={currentDataset.name}
              options={data.datasets.map((d) => ({ value: d.name, label: d.name }))}
              onChange={(value) => {
                setDataset(value);
                setCell('');
              }}
            />
            <Select
              aria-label="预览电芯"
              value={currentCell}
              placeholder="暂无样本"
              options={currentDataset.cells.map((c) => ({ value: c, label: c }))}
              onChange={setCell}
            />
          </div>
          {sample.isFetching ? (
            <Spin className="editor-loading" />
          ) : sample.isError ? (
            <Alert
              type="warning"
              message={sample.error.message}
              action={<Button onClick={() => sample.refetch()}>重试</Button>}
            />
          ) : sample.data ? (
            <CapacityChart key={`${currentDataset.name}:${currentCell}`} sample={sample.data} />
          ) : (
            <Empty description="当前数据集没有可读取样本" />
          )}
        </section>
      )}
    </div>
  );
}
