import type { Project } from '../../api/client';
export function projectUpdatedAt(project: Project) {
  const times = [
    project.created_at,
    ...project.runs.flatMap((run) => [run.created_at, run.finished_at]),
    ...(project.state.history || []).map((entry) => entry.timestamp),
  ];
  return Math.max(0, ...times.map((time) => (time ? Date.parse(time) || 0 : 0)));
}
export function projectPriority(project: Project) {
  if (['awaiting_user', 'awaiting_answer', 'failed', 'interrupted'].includes(project.status))
    return 0;
  if (['queued', 'running', 'external_running', 'stopping'].includes(project.status)) return 1;
  return 2;
}
export function sortProjects(projects: Project[], order: string) {
  return [...projects].sort(
    (a, b) =>
      (order === 'attention' ? projectPriority(a) - projectPriority(b) : 0) ||
      projectUpdatedAt(b) - projectUpdatedAt(a) ||
      a.id.localeCompare(b.id),
  );
}
