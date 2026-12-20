import { active, type NodeInfo, type Project } from '../../api/client';

export type StageStatus = 'done' | 'running' | 'review' | 'stopped' | 'failed' | 'pending';

type InverseProgress = {
  prefix: string;
  target: boolean;
  evaluations: number;
  successful: number;
  best_rmse_v: number | null;
  holdout: boolean;
  validated: boolean;
  delivered: boolean;
};

function currentStatus(status: string): StageStatus {
  if (active(status)) return 'running';
  if (status === 'failed') return 'failed';
  if (status === 'interrupted') return 'stopped';
  if (['awaiting_user', 'awaiting_answer'].includes(status)) return 'review';
  return 'pending';
}

export function projectProgress(project: Project, workflow: NodeInfo[]) {
  const standalone = !project.state.history?.length;
  const inverse = project.progress.inverse as InverseProgress | undefined;
  const scope = project.progress.task_scope as Record<string, string> | undefined;
  let nodes = workflow;
  let statuses = stageStatuses(project, workflow);
  let title = '研究阶段';
  let metrics = '';
  if (standalone && inverse) {
    title = '参数辨识';
    metrics = `已评估 ${inverse.evaluations} 次`;
    if (inverse.best_rmse_v != null)
      metrics += ` · 最佳 RMSE ${(inverse.best_rmse_v * 1000).toPrecision(3)} mV`;
    const steps = [
      { id: 'target', label: '读取目标', done: inverse.target },
      { id: 'baseline', label: '基线仿真', done: inverse.successful > 0 },
      { id: 'fit', label: '参数迭代', done: inverse.validated || inverse.delivered },
      ...(inverse.holdout
        ? [{ id: 'validation', label: '独立验证', done: inverse.validated }]
        : []),
      { id: 'delivery', label: '结果交付', done: inverse.delivered },
    ];
    nodes = steps;
    const current = steps.find((step) => !step.done);
    statuses = Object.fromEntries(
      steps.map((step) => [
        step.id,
        step.done ? 'done' : step === current ? currentStatus(project.status) : 'pending',
      ]),
    );
  } else if (standalone && scope) {
    title = '本次任务';
    nodes = workflow.filter((node) => node.id in scope);
    for (const node of nodes) {
      const value = scope[node.id];
      statuses[node.id] =
        value === 'completed'
          ? 'done'
          : currentStatus(value === 'running' ? project.status : value);
    }
  }
  const done = nodes.filter((node) => statuses[node.id] === 'done').length;
  const current =
    nodes.find((node) => ['running', 'review', 'stopped', 'failed'].includes(statuses[node.id])) ||
    nodes.find((node) => statuses[node.id] !== 'done');
  return {
    nodes,
    statuses,
    title,
    metrics,
    done,
    current,
    inverse: standalone ? inverse : undefined,
  };
}

export function stageStatuses(project: Project, nodes: NodeInfo[]) {
  const done = new Set(project.state.history?.map((entry) => entry.node));
  // Improvement recompiles the paper internally. Its successful completion and
  // pdf_ready receipt satisfy compilation even without a standalone compile run.
  if (done.has('improvement') && project.state.paper_status === 'pdf_ready') {
    done.add('paper_compile');
  }
  const coordinated =
    project.status !== 'external_running' && project.runs[0]?.options.action === 'coordinate';
  // Coordinator chats do not run the saved workflow node. A current worker
  // snapshot is evidence of an actual delegated stage, including genuine reruns.
  const worker = project.agents?.find((agent) => agent.is_active && agent.role !== 'main');
  const current = coordinated
    ? String(worker?.phase || '')
    : String(project.progress?.current_node || project.state.current_node || '');
  const running = active(project.status);
  const checkpointNode =
    project.status === 'awaiting_user' ? project.state.expert_checkpoint?.node : undefined;
  const result: Record<string, StageStatus> = {};
  for (const node of nodes) {
    let status: StageStatus = done.has(node.id) ? 'done' : 'pending';
    if (
      project.status === 'awaiting_answer' &&
      project.pending_questions?.some((q) => q.phase === node.id)
    )
      status = 'review';
    else if (node.id === checkpointNode) status = 'review';
    else if (node.id === current) {
      if (running) status = 'running';
      else if (project.status === 'failed') status = 'failed';
      else if (project.status === 'interrupted') status = 'stopped';
      else if (project.status === 'awaiting_user') status = 'review';
    }
    result[node.id] = status;
  }
  return result;
}
