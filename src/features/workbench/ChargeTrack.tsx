import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { NodeInfo, Project } from '../../api/client';
import { Link } from 'react-router-dom';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { projectProgress, type StageStatus } from './stageStatus';
import { burstFrom } from '../../components/fx/burst';
import './charge-track.css';
import { taskStatus } from './taskStatus';

const statusText: Record<StageStatus, string> = {
  done: '已完成',
  running: '进行中',
  review: '等你审阅',
  stopped: '已中断',
  failed: '失败',
  pending: '',
};

// Stage ownership mirrors batteryscientist/agent/stages.py.
const groups = [
  { label: '构思 Agent', nodes: ['literature', 'data_search', 'ideas', 'refine'] },
  { label: '实验 Agent', nodes: ['experiment_plan', 'experiment_bridge'] },
  {
    label: '论文 Agent',
    nodes: ['paper_plan', 'paper_figure', 'paper_write', 'paper_compile', 'improvement'],
  },
];

/**
 * The research pipeline drawn as a segmented battery cell: finished stages charge
 * with the brand gradient, the running stage streams current, and the stage that
 * waits for the user glows amber. Each segment opens that stage's deliverable.
 */
const TRACK_KEY = 'batteryscientist.progress-track';

export function ChargeTrack({
  project,
  nodes: workflow,
  selected,
  onPick,
}: {
  project: Project;
  nodes: NodeInfo[];
  selected?: string;
  onPick: (node: string) => void;
}) {
  const {
    nodes,
    statuses,
    done: doneCount,
    title,
    metrics,
    inverse,
    current,
  } = projectProgress(project, workflow);
  const compact = nodes.length < 2;
  const visibleGroups = inverse
    ? [{ label: '实验 Agent', nodes }]
    : groups
        .map((group) => ({
          ...group,
          nodes: group.nodes.filter((id) => nodes.some((node) => node.id === id)),
        }))
        .filter((group) => group.nodes.length);
  const liveIndex = nodes.findIndex((node) => node === current);
  const running = liveIndex >= 0 && statuses[nodes[liveIndex].id] === 'running';
  const segments = useRef<Record<string, HTMLButtonElement | null>>({});
  const previousDone = useRef<number | null>(null);
  const [bump, setBump] = useState(0);
  // Collapsed by default so the conversation and workspace get the height;
  // the choice is remembered in this browser.
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(TRACK_KEY) !== 'expanded';
    } catch {
      return true;
    }
  });
  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(TRACK_KEY, next ? 'collapsed' : 'expanded');
    } catch {
      /* Storage can be unavailable; the toggle still works for this page. */
    }
  }

  // Celebrate a stage that just finished while the page was open.
  useEffect(() => {
    if (previousDone.current !== null && doneCount > previousDone.current) {
      const finished = [...nodes].reverse().find((node) => statuses[node.id] === 'done');
      if (finished) burstFrom(segments.current[finished.id], { count: 54, power: 0.8 });
      setBump((value) => value + 1);
    }
    previousDone.current = doneCount;
  }, [doneCount, nodes, statuses]);

  const summary =
    liveIndex >= 0
      ? `${nodes[liveIndex].label}${statusText[statuses[nodes[liveIndex].id]] || '待开始'}`
      : doneCount === nodes.length && nodes.length
        ? '全部阶段已完成'
        : doneCount
          ? '已保留已完成的研究阶段'
          : '尚未开始';
  return (
    <section
      className={`charge-track ${collapsed || compact ? 'is-collapsed' : ''}`}
      aria-label="研究进度"
    >
      <div className="charge-track-heading">
        <Link to="/projects" className="back-link" aria-label="返回研究项目" title="返回研究项目">
          <ArrowLeftOutlined />
        </Link>
        <h1 className="charge-project" title={project.name}>
          {project.name}
        </h1>
        {!compact && <h2>{inverse ? '仿真进度' : '研究进度'}</h2>}
        <p>
          <span className="task-outcome">{taskStatus(project)}</span>
          {compact ? (
            <span>{nodes[0]?.label || '主控 Agent'}</span>
          ) : (
            <span>
              {title} <strong>{doneCount}</strong> / {nodes.length}，{summary}
            </span>
          )}
          {metrics && <span>{metrics}</span>}
        </p>
        {collapsed && !compact && (
          <div className="charge-mini" role="group" aria-label="阶段">
            {nodes.map((node) => {
              const status = statuses[node.id];
              return (
                <button
                  key={node.id}
                  type="button"
                  className={`charge-mini-seg is-${status} ${selected === node.id ? 'is-selected' : ''}`}
                  aria-label={`${node.label}，${statusText[status] || '未开始'}`}
                  title={`${node.label}${statusText[status] ? ` · ${statusText[status]}` : ''}`}
                  onClick={() => onPick(node.id)}
                />
              );
            })}
          </div>
        )}
        {!compact && (
          <button
            type="button"
            className="workbench-fold"
            aria-label={collapsed ? '展开研究进度' : '收起研究进度'}
            aria-expanded={!collapsed}
            onClick={toggle}
          >
            {collapsed ? '展开 ▾' : '收起 ▴'}
          </button>
        )}
        {bump > 0 && (
          <span key={bump} className="charge-bump" aria-hidden="true">
            +1 阶段完成
          </span>
        )}
      </div>
      <div className="charge-track-scroll" hidden={collapsed || compact}>
        <div
          className="charge-track-body"
          style={nodes.length <= 5 ? { minWidth: nodes.length * 76 } : undefined}
        >
          <div className="charge-cell">
            <div
              className="charge-groups"
              aria-hidden="true"
              style={{ gridTemplateColumns: `repeat(${nodes.length || 1}, minmax(0, 1fr))` }}
            >
              {visibleGroups.map((group) => (
                <span key={group.label} style={{ gridColumn: `span ${group.nodes.length}` }}>
                  {group.label}
                </span>
              ))}
            </div>
            <div
              className="charge-segments"
              style={{ gridTemplateColumns: `repeat(${nodes.length || 11}, minmax(0, 1fr))` }}
            >
              {nodes.map((node, index) => {
                const status = statuses[node.id];
                return (
                  <button
                    key={node.id}
                    ref={(element) => {
                      segments.current[node.id] = element;
                    }}
                    type="button"
                    className={`charge-stage is-${status} ${selected === node.id ? 'is-selected' : ''}`}
                    aria-label={`${node.label}，${statusText[status] || '未开始'}`}
                    aria-current={selected === node.id ? 'step' : undefined}
                    onClick={() => onPick(node.id)}
                    style={
                      {
                        '--d': `${index * 0.07}s`,
                        '--p': `${nodes.length > 1 ? (index / (nodes.length - 1)) * 100 : 0}%`,
                      } as CSSProperties
                    }
                  >
                    <span className="charge-seg">
                      <span className="charge-fill" />
                    </span>
                    <span className="charge-label">{node.label}</span>
                    <span className="charge-state">{statusText[status]}</span>
                  </button>
                );
              })}
              {running && (
                <span
                  className="charge-spark"
                  aria-hidden="true"
                  style={
                    {
                      '--to': `${((liveIndex + 0.5) / nodes.length) * 100}%`,
                    } as CSSProperties
                  }
                />
              )}
            </div>
          </div>
          <span className={`charge-cap ${running ? 'is-live' : ''}`} aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
