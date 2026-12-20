import type { ReactNode } from 'react';
import type { ActivityEvent } from '../../../api/client';

/** Friendly names for the tools agents call most; anything else shows its own name. */
const toolNames: Record<string, string> = {
  inverse_prepare: '准备标定数据',
  inverse_task: '读取辨识任务',
  inverse_evaluate: '仿真并比较曲线',
  inverse_finalize: '导出标定结果',
  search_wiki: '检索范式库',
  read_wiki: '阅读范式库条目',
  search_literature: '检索文献',
  read_paper: '阅读论文',
  read_project_file: '读取项目文件',
  read: '读取文件',
  write: '写入文件',
  edit: '修改文件',
  edit_project_markdown: '修改文档',
  ls: '查看目录',
  find: '查找文件',
  grep: '搜索内容',
  bash: '运行命令',
  delegate_stage: '派发任务',
  get_project_context: '查看项目状态',
  request_user_decision: '向你提问',
  laboratory_snapshot: '读取实验设备',
  skill: '加载技能说明',
};

export function toolName(tool: unknown) {
  const name = String(tool || '工具');
  return toolNames[name] || name;
}

/** The most telling argument of a call: what was searched, read or run. */
function argumentHint(raw: unknown) {
  if (!raw) return '';
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      for (const key of ['hypothesis', 'query', 'path', 'pattern', 'command', 'name', 'node', 'instruction']) {
        if (typeof record[key] === 'string' && record[key]) return String(record[key]);
      }
    }
  } catch {
    /* Arguments are shown raw in the step details. */
  }
  return '';
}

export type Step = {
  key: string;
  status: 'running' | 'done' | 'error';
  title: string;
  hint?: string;
  detail?: ReactNode;
  time: string;
  finishedAt?: string;
};

export type Calibration = {
  iteration: number;
  rmse: number;
  best: number;
  target: [number, number][];
  fitted: [number, number][];
  initial?: [number, number][];
};

/** Builds one step per tool call (start and end merged) or per other process event. */
export function toolStep(
  event: ActivityEvent,
  start: ActivityEvent | undefined,
  live: boolean,
): Step {
  const data = event.data;
  const finished = event.kind === 'tool_end';
  const fit = data.calibration as Calibration | undefined;
  return {
    key: `step-${event.id}`,
    status: finished ? (data.is_error ? 'error' : 'done') : live ? 'running' : 'done',
    title: fit
      ? `第 ${fit.iteration} 次仿真 · ${fit.rmse.toFixed(2)} mV · 已选 ${fit.best.toFixed(2)} mV`
      : toolName(data.tool),
    hint: argumentHint(data.arguments || start?.data.arguments),
    time: (start || event).created_at,
    finishedAt: finished && start ? event.created_at : undefined,
  };
}
