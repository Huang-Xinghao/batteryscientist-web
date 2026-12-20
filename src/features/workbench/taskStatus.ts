import { active, type Project } from '../../api/client';
export function taskStatus(project: Project) {
  if (project.status === 'awaiting_answer') return '需要你回答问题';
  if (project.status === 'awaiting_user') return '需要你审阅当前产物';
  if (project.status === 'awaiting_results') return '等待实验结果';
  if (project.status === 'stopping') return '正在停止本次任务';
  if (active(project.status)) return '本次任务进行中';
  if (project.status === 'failed') return '本次任务失败，可查看原因后重试';
  if (project.status === 'interrupted') return '本次任务已中断';
  if (project.status === 'partial') return '本次任务部分完成';
  if (project.status === 'completed') return '本次任务已完成';
  return '等待你的研究指令';
}
