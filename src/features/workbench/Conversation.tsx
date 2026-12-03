import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Alert, App, Button, Input, Tooltip } from 'antd';
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CheckOutlined,
  CloseOutlined,
  EnterOutlined,
  ClockCircleOutlined,
  LoadingOutlined,
} from '@ant-design/icons';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  active,
  api,
  statusLabels,
  type ActivityEvent,
  type NodeInfo,
  type PendingMessage,
  type Project,
  type ProjectFile,
  type UserQuestion,
} from '../../api/client';
import { formatDate } from '../../lib/date';
import { reports } from './stages';
import { TaskQuestion } from './TaskQuestion';
import { AgentStatus } from './AgentStatus';
import {
  agentActivity,
  agentNames,
  currentActor,
  visibleAgent,
  eventActor,
  eventMatches,
} from './agents';
import { activityLabel, conversationEvents } from './chat/activity';
import { ProcessGroup } from './chat/ProcessGroup';
import { ExecutionJourney } from './chat/ExecutionJourney';
import { toolStep, type Step } from './chat/steps';
import { StreamingMarkdown } from './chat/StreamingMarkdown';
import { ThinkingBubble } from './chat/ThinkingBubble';
import { ReasoningBlock } from './chat/ReasoningBlock';
import { MessageActions } from './chat/MessageActions';
import { ChatArtifactCard } from './chat/ChatArtifactCard';
import { ModeSwitch } from '../../components/ModeSwitch';
import './chat/conversation.css';
import './chat/process.css';
import { useActivity } from './useActivity';
import { ProjectFileLink } from '../../shared/file-preview/ProjectFileLink';
import { ProjectImage } from '../../shared/file-preview/ProjectImage';
import { runIssue } from './runIssue';

function visibleText(value: unknown) {
  return typeof value === 'string'
    ? value.replace(/<think>[\s\S]*?<\/think>|<think>[\s\S]*$/gi, '').trim()
    : '';
}

export function Conversation({
  mode,
  onModeChange,
  project,
  files,
  nodes,
  events,
  connection,
  activityError,
  hasOlder,
  loadingOlder,
  loadOlder,
  onOpen,
  onReviewProposal,
  onSend,
  onAnswer,
  onStop,
  stopping = false,
  pendingMessages,
  onSteer,
  onRemovePending,
  steeringId,
  removingId,
  pending,
}: {
  mode: 'auto' | 'expert';
  onModeChange: (mode: 'auto' | 'expert') => void;
  project: Project;
  files: ProjectFile[];
  nodes: NodeInfo[];
  events: ActivityEvent[];
  connection: string;
  activityError: string;
  hasOlder: boolean;
  loadingOlder: boolean;
  loadOlder: () => Promise<void>;
  onOpen: (path: string) => void;
  onReviewProposal: () => void;
  onSend: (text: string, mode: 'auto' | 'expert') => Promise<void>;
  onAnswer: (question: UserQuestion, answer: string) => Promise<void>;
  onStop: () => void;
  stopping?: boolean;
  pendingMessages: PendingMessage[];
  onSteer: (id: string) => void;
  onRemovePending: (id: string) => void;
  steeringId?: string;
  removingId?: string;
  pending: boolean;
}) {
  const { modal } = App.useApp();
  const renderImage = useCallback(
    ({ src, alt, title }: { src?: string; alt?: string; title?: string }) => (
      <ProjectImage
        projectId={project.id}
        projectRoot={project.path}
        files={files}
        src={src}
        alt={alt}
        title={title}
      />
    ),
    [project.id, project.path, files],
  );
  const messages = useInfiniteQuery({
    queryKey: ['messages', project.id],
    queryFn: ({ pageParam }) => api.messages(project.id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor || undefined,
    refetchInterval: 30000,
  });
  const [text, setText] = useState('');
  const [answerDraft, setAnswerDraft] = useState<{ key: string; values: string[] }>({
    key: '',
    values: [],
  });
  const [atBottom, setAtBottom] = useState(true);
  const visibleRole = visibleAgent(project, events);
  const roleHistory = useActivity(project.id, visibleRole, visibleRole !== 'all');
  // Keep the global stream for actor tracking; page each role's history independently.
  const historyEvents = visibleRole === 'all' ? events : roleHistory.events;
  const historyHasOlder =
    (visibleRole === 'all' ? hasOlder : roleHistory.hasOlder) || messages.hasNextPage;
  const historyLoadingOlder =
    (visibleRole === 'all' ? loadingOlder : roleHistory.loadingOlder) ||
    messages.isFetchingNextPage;
  const input = useRef<import('antd').InputRef>(null);
  const stick = useRef(true);
  const scroller = useRef<HTMLDivElement>(null);
  const paging = useRef(false);
  const scrollTop = useRef(0);
  const [restoreHistory, setRestoreHistory] = useState<{
    height: number;
    role: string;
  }>();
  const restoredHistory = useRef<typeof restoreHistory>(undefined);
  async function loadHistory() {
    const element = scroller.current;
    if (!element || paging.current || historyLoadingOlder || !historyHasOlder) return;
    paging.current = true;
    stick.current = false;
    const snapshot = {
      height: element.scrollHeight,
      role: visibleRole,
    };
    try {
      await Promise.all([
        (visibleRole === 'all' ? hasOlder : roleHistory.hasOlder)
          ? visibleRole === 'all'
            ? loadOlder()
            : roleHistory.loadOlder()
          : Promise.resolve(),
        messages.hasNextPage ? messages.fetchNextPage() : Promise.resolve(),
      ]);
    } finally {
      setRestoreHistory(snapshot);
    }
  }
  useLayoutEffect(() => {
    if (!restoreHistory || restoredHistory.current === restoreHistory) return;
    restoredHistory.current = restoreHistory;
    const { height, role } = restoreHistory;
    const element = scroller.current;
    if (element && role === visibleRole) {
      element.scrollTop += element.scrollHeight - height;
      scrollTop.current = element.scrollTop;
    }
    paging.current = false;
  }, [restoreHistory, visibleRole]);
  const running = active(project.status);
  const issue = runIssue(project);
  const checkpoint =
    project.status === 'awaiting_user' && project.state.mode === 'expert'
      ? project.state.expert_checkpoint
      : undefined;
  const reviewingProposal = checkpoint?.node === 'refine';
  const questions = checkpoint?.questions || [];
  const checkpointKey = JSON.stringify([
    project.runs[0]?.id,
    checkpoint?.node,
    checkpoint?.summary,
    questions,
  ]);
  const answers = answerDraft.key === checkpointKey ? answerDraft.values : [];
  const answered = questions.filter((_, index) => answers[index]?.trim()).length;
  const feedback = checkpoint
    ? [
        ...questions.flatMap((question, index) =>
          answers[index]?.trim()
            ? [`问题 ${index + 1}：${question}\n回答：${answers[index].trim()}`]
            : [],
        ),
        ...(text.trim() ? [answered ? `补充意见：${text.trim()}` : text.trim()] : []),
      ].join('\n\n')
    : text;
  const tooLong = feedback.length > 20000;
  const nodeLabel = (id: unknown) =>
    nodes.find((node) => node.id === id)?.label || String(id || '研究');
  useEffect(() => {
    if (stick.current && scroller.current)
      scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [events, historyEvents, visibleRole, project.status, project.runs.length, messages.data]);
  async function send() {
    if (pending || tooLong || (!checkpoint && !text.trim())) return;
    try {
      await onSend(feedback, mode);
      await messages.refetch();
      setText('');
      setAnswerDraft({ key: '', values: [] });
      stick.current = true;
    } catch {
      // Keep the draft when submission or version validation fails.
    }
  }
  function reuseInstruction(value: string) {
    if (text.trim() && text !== value) {
      modal.confirm({
        title: '替换输入框中未发送的草稿？',
        content: '当前草稿将被这条指令替换。',
        onOk: () => {
          setText(value);
          input.current?.focus();
        },
      });
    } else {
      setText(value);
      input.current?.focus();
    }
  }
  const completedTools = new Set(
    historyEvents
      .filter((event) => event.kind === 'tool_end' && event.data.call_id)
      .map(
        (event) =>
          `${event.run_id}:${event.data.phase}:${event.data.iteration}:${event.data.call_id}`,
      ),
  );
  const eventViews = conversationEvents(historyEvents).filter((event) => {
    if (!eventMatches(event, visibleRole)) return false;
    if (event.kind === 'conversation_turn' && event.data.run_id) return false;
    if (
      [
        'operation_progress',
        'model_heartbeat',
        'project_registered',
        'file_saved',
        'run_requested',
        'run_started',
        'workflow_start',
        'phase_end',
        'workflow_end',
        'model_start',
        'model_end',
      ].includes(event.kind)
    )
      return false;
    if (
      event.kind === 'tool_start' &&
      completedTools.has(
        `${event.run_id}:${event.data.phase}:${event.data.iteration}:${event.data.call_id}`,
      )
    )
      return false;
    return true;
  });
  const recentTurns = project.runs
    .filter(
      (run) =>
        run.options.action === 'review' ||
        String(run.options.message_prompt || run.options.prompt || '').trim(),
    )
    .map((run) => ({
      key: `user-${run.id}`,
      time: run.created_at,
      text:
        run.options.action === 'review'
          ? String(run.options.answer || '确认当前产物，继续研究。')
          : String(run.options.message_prompt || run.options.prompt),
      label: run.options.action === 'review' ? '审阅反馈' : '研究指令',
    }));
  const turns = [
    ...new Map(
      [
        ...recentTurns,
        ...(messages.data?.pages
          .flatMap((page) => page.messages)
          .map((message) => ({
            key: `user-${message.id}`,
            time: message.created_at,
            text: message.content,
            label: message.label,
          })) || []),
      ].map((turn) => [turn.key, turn]),
    ).values(),
  ];
  const timeline = [
    ...turns.map((turn) => ({ ...turn, event: undefined as ActivityEvent | undefined })),
    ...eventViews.map((event) => ({
      key: `event-${event.id}`,
      time: event.created_at,
      event,
      text: '',
      label: '',
    })),
  ].sort((a, b) => a.time.localeCompare(b.time));
  const persistedStages = [
    ...new Set((project.state.history || []).map((entry) => entry.node).filter(Boolean)),
  ];
  const showHistory =
    (visibleRole === 'all' || visibleRole === 'main') &&
    !historyEvents.some((event) => event.kind === 'node_end');
  const initialPromptShown = turns.some((turn) => turn.text === project.state.project_goal);
  type TimelineItem = (typeof timeline)[number];
  const renderItem = (item: TimelineItem): ReactNode => {
    const event = item.event;
    if (!event)
      return (
        <article key={item.key} className="chat-message user-message">
          <div className="message-role">
            你 · {item.label}
            <time>{formatDate(item.time)}</time>
          </div>
          <p>{item.text}</p>
          <MessageActions
            content={item.text}
            onReuse={
              !running && !pending && !checkpoint ? () => reuseInstruction(item.text) : undefined
            }
          />
        </article>
      );
    const data = event.data;
    if (event.kind === 'conversation_turn')
      return (
        <div key={item.key}>
          <article className="chat-message user-message">
            <div className="message-role">
              你<time>{formatDate(item.time)}</time>
            </div>
            <p>{String(data.prompt || '')}</p>
            <MessageActions
              content={String(data.prompt || '')}
              onReuse={
                !running && !pending && !checkpoint
                  ? () => reuseInstruction(String(data.prompt || ''))
                  : undefined
              }
            />
          </article>
          <article className="chat-message agent-message">
            <div className="message-role">
              <span className="agent-symbol">✦</span> BatteryScientist
            </div>
            <div className="chat-markdown">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  img: renderImage,
                  a: ({ href, title, children }) => (
                    <ProjectFileLink
                      projectId={project.id}
                      onOpen={onOpen}
                      projectRoot={project.path}
                      href={href}
                      title={title}
                    >
                      {children}
                    </ProjectFileLink>
                  ),
                }}
              >
                {visibleText(data.reply)}
              </ReactMarkdown>
            </div>
            <MessageActions content={visibleText(data.reply)} />
          </article>
        </div>
      );
    const label = nodeLabel(data.node || data.phase);
    const round = data.iteration ? `第 ${data.iteration} 轮` : '';
    if (event.kind === 'assistant_reasoning') {
      const content = visibleText(data.content);
      if (!content) return null;
      const started = events.find(
        (record) =>
          record.kind === 'model_start' &&
          record.run_id === event.run_id &&
          record.data.phase === data.phase &&
          record.data.iteration === data.iteration,
      );
      return (
        <ReasoningBlock
          key={item.key}
          content={content}
          streaming={data.streaming === true}
          startedAt={started?.created_at}
          endedAt={event.created_at}
        />
      );
    }
    if (event.kind === 'assistant_output') {
      const content = visibleText(data.content);
      return content ? (
        <article key={item.key} className="chat-message agent-message">
          <div className="message-role">
            <span className="agent-symbol">✦</span> {agentNames[eventActor(event) || 'main']}{' '}
            <small>
              {label}
              {data.streaming ? <span className="streaming-tag"> · 正在回复</span> : ''}
            </small>
          </div>
          <StreamingMarkdown
            content={content}
            streaming={data.streaming === true}
            components={{
              img: renderImage,
              a: ({ href, title, children }) => (
                <ProjectFileLink
                  projectId={project.id}
                  onOpen={onOpen}
                  projectRoot={project.path}
                  href={href}
                  title={title}
                >
                  {children}
                </ProjectFileLink>
              ),
            }}
          />
          {data.truncated === true && <small>输出较长，此处展示前 20,000 字符。</small>}
          <MessageActions content={content} />
        </article>
      ) : null;
    }
    if (event.kind === 'tool_start' || event.kind === 'tool_end') {
      const started = events.find(
        (record) =>
          record.kind === 'tool_start' &&
          record.run_id === event.run_id &&
          record.data.call_id === data.call_id &&
          record.data.iteration === data.iteration &&
          record.data.phase === data.phase,
      );
      const working =
        event.kind === 'tool_start' && running && event.run_id === project.runs[0]?.id;
      return (
        <details className={`tool-activity ${data.is_error ? 'has-error' : ''}`} key={item.key}>
          <summary>
            {working ? (
              <LoadingOutlined spin />
            ) : data.is_error ? (
              <span>!</span>
            ) : (
              <CheckOutlined />
            )}
            <span>{String(data.tool || '工具调用')}</span>
            <small>
              {event.kind === 'tool_end'
                ? data.is_error
                  ? '执行失败'
                  : '执行完成'
                : working
                  ? '执行中'
                  : '已记录调用'}
            </small>
          </summary>
          <div className="tool-activity-body">
            <p>
              {agentNames[eventActor(event) || 'main']} · {label} · {round}
            </p>
            {data.arguments || started?.data.arguments ? (
              <>
                <strong>调用参数</strong>
                <pre>{String(data.arguments || started?.data.arguments)}</pre>
              </>
            ) : null}
            {data.output ? (
              <>
                <strong>工具输出</strong>
                <pre>{visibleText(data.output)}</pre>
              </>
            ) : null}
            {data.truncated === true && <small>输出已截取，完整产物可在工作区查看。</small>}
          </div>
        </details>
      );
    }
    if (event.kind === 'node_end')
      return (
        <article key={item.key} className="chat-message agent-message">
          <div className="message-role">
            <span className="agent-symbol">✦</span> {agentNames[eventActor(event) || 'main']}{' '}
            <small>{formatDate(event.created_at)}</small>
          </div>
          <p>
            <strong>{label}</strong>阶段执行完成。
          </p>
          {visibleText(data.artifact) && (
            <p className="stage-excerpt">{visibleText(data.artifact)}</p>
          )}
          {reports[String(data.node)] && (
            <ChatArtifactCard
              projectId={project.id}
              path={reports[String(data.node)]}
              title={label}
              file={files.find((file) => file.path === reports[String(data.node)])}
              onOpen={onOpen}
            />
          )}
        </article>
      );
    if (event.kind === 'assignment_start' || event.kind === 'assignment_end') {
      const assignment = data.assignment as Record<string, unknown> | undefined;
      const role = event.kind === 'assignment_start' ? eventActor(event) : undefined;
      return (
        <div className="agent-handoff" key={item.key}>
          <strong>
            {event.kind === 'assignment_start'
              ? `主控 → ${agentNames[role || 'main']}`
              : '角色 → 主控 · 已交接'}
          </strong>
          <p>
            {event.kind === 'assignment_start'
              ? `${nodeLabel(assignment?.node)} · ${String(assignment?.instruction || '')}`
              : statusLabels[String(data.status)] || String(data.status || '已交付')}
          </p>
        </div>
      );
    }
    const labels: Record<string, string> = {
      herdr_submitted: `${label} · 已交给 Herdr 执行`,
      herdr_display_error: 'Herdr 状态显示异常，任务仍以执行回执为准',
      node_start: `开始${label}`,
      wiki_resumed: '已恢复 Wiki 来源、阅读进度和审阅记录',
      context_compacting: '正在压缩上下文',
      working_context_compacted: '上下文压缩完成，继续执行',
      model_start: `${label} · 正在分析 ${round}`,
      model_end: `${label} · 已完成本轮分析`,
      node_progress: `${label} · ${String(data.stage || '更新进度')}`,
      validation_failed: '产物校验需要修正',
      model_error: '模型请求失败',
      workflow_error: '研究执行失败',
      run_finished: `本次运行${statusLabels[String(data.status)] || '已结束'}`,
      stop_requested: '正在停止研究',
    };
    if (!labels[event.kind]) return null;
    return (
      <div key={item.key} className={`execution-step ${data.error ? 'has-error' : ''}`}>
        <span className="step-dot" />
        <div>
          {agentNames[eventActor(event) || 'main']} · {labels[event.kind]}
          {data.error ? <p>{String(data.error)}</p> : null}
        </div>
        <time>{formatDate(event.created_at)}</time>
      </div>
    );
  };
  const latestRun = project.runs[0]?.id;
  // Process notes fold into one steps block; errors and run results stay visible.
  const groupedKinds = new Set([
    'tool_start',
    'tool_end',
    'assignment_start',
    'assignment_end',
    'herdr_submitted',
    'herdr_display_error',
    'node_start',
    'wiki_resumed',
    'context_compacting',
    'working_context_compacted',
    'node_progress',
  ]);
  function processStep(event: ActivityEvent): Step | null {
    const data = event.data;
    const label = nodeLabel(data.node || data.phase);
    if (event.kind === 'tool_start' || event.kind === 'tool_end') {
      const start =
        event.kind === 'tool_end'
          ? events.find(
              (record) =>
                record.kind === 'tool_start' &&
                record.run_id === event.run_id &&
                record.data.call_id === data.call_id &&
                record.data.iteration === data.iteration &&
                record.data.phase === data.phase,
            )
          : undefined;
      const working = event.kind === 'tool_start' && running && event.run_id === latestRun;
      const step = toolStep(event, start, working);
      const args = data.arguments || start?.data.arguments;
      if (args || data.output)
        step.detail = (
          <>
            <p className="process-step-who">
              {agentNames[eventActor(event) || 'main']} · {label}
              {data.iteration ? ` · 第 ${data.iteration} 轮` : ''}
            </p>
            {args ? (
              <>
                <strong>调用参数</strong>
                <pre>{String(args)}</pre>
              </>
            ) : null}
            {data.output ? (
              <>
                <strong>工具输出</strong>
                <pre>{visibleText(data.output)}</pre>
              </>
            ) : null}
            {data.truncated === true && <small>输出已截取，完整产物可在工作区查看。</small>}
          </>
        );
      return step;
    }
    const base = { key: `step-${event.id}`, status: 'done' as const, time: event.created_at };
    if (event.kind === 'assignment_start') {
      const assignment = data.assignment as Record<string, unknown> | undefined;
      return {
        ...base,
        title: `派给${agentNames[eventActor(event) || 'main']}`,
        hint: `${nodeLabel(assignment?.node)} · ${String(assignment?.instruction || '')}`,
      };
    }
    if (event.kind === 'assignment_end')
      return {
        ...base,
        title: '交回主控',
        hint: statusLabels[String(data.status)] || String(data.status || '已交付'),
      };
    const titles: Record<string, string> = {
      herdr_submitted: '交给 Herdr 执行',
      herdr_display_error: 'Herdr 状态显示异常',
      node_start: `开始${label}`,
      wiki_resumed: '恢复 Wiki 阅读进度',
      context_compacting: '压缩上下文',
      working_context_compacted: '上下文压缩完成',
      node_progress: `${label} · ${String(data.stage || '更新进度')}`,
    };
    return titles[event.kind] ? { ...base, title: titles[event.kind] } : null;
  }
  function renderTimelineItems(items: TimelineItem[], segmentLive = running) {
    const blocks: ReactNode[] = [];
    let group: ActivityEvent[] = [];
    // An invisible marker where each stage first appears, so the progress track can scroll here.
    const anchored = new Set<string>();
    const anchor = (events: ActivityEvent[]) => {
      for (const event of events) {
        const stage = String(event.data.node || event.data.phase || '');
        if (!stage || anchored.has(stage) || !nodes.some((node) => node.id === stage)) continue;
        anchored.add(stage);
        blocks.push(
          <span
            key={`stage-${stage}`}
            className="stage-anchor"
            data-stage={stage}
            aria-hidden="true"
          />,
        );
      }
    };
    const flush = (trailing: boolean) => {
      const steps = group.map(processStep).filter((step): step is Step => !!step);
      if (steps.length) anchor(group);
      if (steps.length)
        blocks.push(
          <ProcessGroup
            key={`group-${group[0].id}`}
            steps={steps}
            live={trailing && segmentLive}
            endedAt={group.at(-1)?.created_at}
          />,
        );
      group = [];
    };
    for (const item of items) {
      if (item.event && groupedKinds.has(item.event.kind)) {
        group.push(item.event);
        continue;
      }
      flush(false);
      const block = renderItem(item);
      if (block && item.event) anchor([item.event]);
      blocks.push(block);
    }
    flush(true);
    return blocks;
  }
  function renderTimeline() {
    const blocks: ReactNode[] = [];
    let segment: TimelineItem[] = [];
    const flush = () => {
      if (!segment.length) return;
      const runId = segment[0].event?.run_id;
      const runLive = running && runId === latestRun;
      const outputs = segment.filter((item) => item.event?.kind === 'assistant_output');
      const hasProgress = outputs.some((item) => {
        const event = item.event!;
        return (
          event.data.output_kind === 'progress' ||
          (event.data.streaming === true && runLive) ||
          segment.some(
            (later) =>
              later.event &&
              later.event.id > event.id &&
              ['tool_start', 'tool_end'].includes(later.event.kind) &&
              later.event.data.task_id === event.data.task_id &&
              later.event.data.role === event.data.role,
          )
        );
      });
      if (!hasProgress) {
        blocks.push(...renderTimelineItems(segment, runLive));
        segment = [];
        return;
      }
      // A final reply remains outside the folded process. Worker milestones stay inside
      // the main conversation; in a worker view its own final reply remains visible.
      const candidate =
        [...outputs].reverse().find((item) => {
          const event = item.event!;
          return visibleRole !== 'all' || eventActor(event) === 'main';
        }) || (!runLive ? outputs.at(-1) : undefined);
      const final =
        candidate &&
        candidate.event!.data.streaming !== true &&
        candidate.event!.data.output_kind !== 'progress' &&
        !segment.some(
          (item) =>
            item.event &&
            item.event.id > candidate.event!.id &&
            ['tool_start', 'tool_end'].includes(item.event.kind) &&
            item.event.data.role === candidate.event!.data.role,
        )
          ? candidate
          : undefined;
      const process = segment.filter((item) => item !== final);
      if (process.length) {
        const run = project.runs.find((entry) => entry.id === runId);
        const last = segment.at(-1)!;
        blocks.push(
          <ExecutionJourney
            key={`journey-${runId}-${segment[0].key}`}
            live={runLive}
            startedAt={run?.created_at || segment[0].time}
            endedAt={String(run?.finished_at || last.time)}
            interrupted={!!run && !['completed', 'running'].includes(run.status)}
          >
            {renderTimelineItems(process, runLive)}
          </ExecutionJourney>,
        );
      }
      if (final) blocks.push(renderItem(final));
      segment = [];
    };
    for (const item of timeline) {
      if (!item.event || item.event.kind === 'conversation_turn') {
        flush();
        blocks.push(renderItem(item));
      } else {
        if (segment.length && segment[0].event?.run_id !== item.event.run_id) flush();
        segment.push(item);
      }
    }
    flush();
    return blocks;
  }
  // While an agent works and no reply is streaming yet, say so instead of going quiet.
  const tail = timeline.at(-1)?.event;
  const streamingTail =
    (tail?.kind === 'assistant_output' || tail?.kind === 'assistant_reasoning') &&
    tail.data.streaming === true;
  const groupTail = !!tail && groupedKinds.has(tail.kind);
  const actor = currentActor(project, events);
  const lastModelStart = [...events].reverse().find((event) => event.kind === 'model_start');
  const thinking =
    running && !checkpoint && !streamingTail && !groupTail ? (
      <ThinkingBubble
        agent={agentNames[actor]}
        activity={activityLabel(agentActivity(project, events, actor))}
        since={lastModelStart?.created_at || tail?.created_at}
      />
    ) : null;
  return (
    <section className="conversation-panel" aria-label="研究对话">
      <div className="conversation-heading">
        <span>
          <span className={`connection-dot ${connection === 'connected' ? 'online' : ''}`} />{' '}
          研究对话
        </span>
        <Tooltip
          title={connection === 'connected' ? '执行事件实时同步' : '连接重试中，每 5 秒自动同步'}
        >
          <small>
            {running ? 'Agent 正在工作' : connection === 'connected' ? '实时同步' : '正在同步'}
          </small>
        </Tooltip>
      </div>
      <AgentStatus project={project} events={events} />
      <div
        className="conversation-scroll"
        style={{ overflowAnchor: 'none' }}
        ref={scroller}
        onWheel={(event) => {
          if (event.deltaY < 0 && scroller.current && scroller.current.scrollTop < 160)
            void loadHistory();
        }}
        onScroll={() => {
          const element = scroller.current!;
          const upwards = element.scrollTop < scrollTop.current;
          scrollTop.current = element.scrollTop;
          stick.current =
            !paging.current && element.scrollHeight - element.scrollTop - element.clientHeight < 80;
          setAtBottom(stick.current);
          if (upwards && element.scrollTop < 160) void loadHistory();
        }}
      >
        <div className="conversation-messages">
          {messages.isError && (
            <Alert
              type="warning"
              message="用户消息历史加载失败"
              action={
                <Button size="small" onClick={() => messages.refetch()}>
                  重试
                </Button>
              }
            />
          )}
          {(visibleRole === 'all' || visibleRole === 'main') &&
            project.state.project_goal &&
            !initialPromptShown && (
              <details className="research-goal">
                <summary>主控整理的研究目标</summary>
                <p>{project.state.project_goal}</p>
                <small>由主控根据研究指令整理，原始指令保留在对话中。</small>
              </details>
            )}
          {!project.state.project_goal && !timeline.length && (
            <div className="conversation-welcome">
              <span className="agent-symbol">✦</span>
              <h2>从一个问题开始</h2>
              <p>
                可以先聊聊你的想法，也可以直接提出研究需求。确认研究目标后，研究进度和产物工作区会在这里展开。
              </p>
            </div>
          )}
          {showHistory && persistedStages.length > 0 && (
            <article className="chat-message agent-message">
              <div className="message-role">
                <span className="agent-symbol">✦</span> BatteryScientist <small>已有研究进展</small>
              </div>
              <p className="history-explanation">
                已载入项目保存的阶段产物。较早运行未记录的对话和模型输出无法还原。
              </p>
              <div className="chat-artifacts">
                {persistedStages.map(
                  (node) =>
                    reports[node!] && (
                      <ChatArtifactCard
                        key={node}
                        projectId={project.id}
                        path={reports[node!]}
                        title={nodeLabel(node)}
                        file={files.find((file) => file.path === reports[node!])}
                        onOpen={onOpen}
                        stage={node!}
                      />
                    ),
                )}
              </div>
            </article>
          )}
          {renderTimeline()}
          {thinking}
          {checkpoint && (
            <article className="chat-message agent-message checkpoint-message">
              <div className="message-role">
                <span className="agent-symbol">✦</span> BatteryScientist <small>等待你的判断</small>
              </div>
              <div className="review-heading">
                <h3>{reviewingProposal ? '请确认模型方案' : '一起确定下一步'}</h3>
                {!reviewingProposal && questions.length > 0 && (
                  <span>
                    已回答 {answered} / {questions.length}
                  </span>
                )}
              </div>
              <p className="review-summary">{checkpoint.summary}</p>
              {reviewingProposal ? (
                <>
                  <p>查看模型输入、架构和输出，在方案下方回答问题后继续。</p>
                  <Button onClick={onReviewProposal}>查看方案</Button>
                </>
              ) : (
                <div className="review-question-list">
                  {questions.map((question, index) => (
                    <div
                      className={`review-question ${answers[index]?.trim() ? 'answered' : ''}`}
                      key={index}
                    >
                      <label htmlFor={`review-answer-${index}`}>
                        <span className="review-question-number">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span>{question}</span>
                        {answers[index]?.trim() && (
                          <CheckOutlined className="review-answer-check" />
                        )}
                      </label>
                      <Input.TextArea
                        id={`review-answer-${index}`}
                        placeholder="写下你的想法、选择或具体要求…"
                        value={answers[index] || ''}
                        onChange={(event) => {
                          const values = [...answers];
                          values[index] = event.target.value;
                          setAnswerDraft({ key: checkpointKey, values });
                        }}
                        autoSize={{ minRows: 3, maxRows: 8 }}
                        maxLength={20000}
                        disabled={running || pending}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                            event.preventDefault();
                            void send();
                          }
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}
              {!reviewingProposal && questions.length > 0 && (
                <p className="review-note">
                  可只回答你关心的问题，留空表示接受当前建议。填写后在下方统一提交。
                </p>
              )}
            </article>
          )}
          {(project.pending_questions || []).map((question) => (
            <TaskQuestion
              key={question.id}
              question={question}
              stopping={project.status === 'stopping'}
              onAnswer={onAnswer}
            />
          ))}
          {pending && !running && (
            <div className="agent-working">
              <LoadingOutlined spin />
              <span>{checkpoint ? '正在提交回答…' : '正在理解你的请求…'}</span>
            </div>
          )}
          {!running && issue && (
            <Alert
              type={issue.type}
              showIcon
              message={issue.message}
              description={issue.description}
            />
          )}
          {(activityError || roleHistory.error) && (
            <Alert
              type="warning"
              showIcon
              message="执行记录暂时未同步，正在重试"
              description={activityError || roleHistory.error}
            />
          )}
        </div>
      </div>
      {!atBottom && (
        <Button
          className="jump-to-latest"
          shape="circle"
          icon={<ArrowDownOutlined />}
          aria-label="跳到最新消息"
          onClick={() => {
            stick.current = true;
            scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
          }}
        />
      )}
      <div className="composer-area">
        {reviewingProposal ? (
          <>
            <Button type="primary" block onClick={onReviewProposal}>
              查看方案问题
            </Button>
            <p className="composer-hint">在方案下方回答问题并继续。</p>
          </>
        ) : (
          <>
            {checkpoint && (
              <div className="review-composer-label">
                <span>
                  补充意见 <small>选填</small>
                </span>
                <span>{answered ? `${answered} 个回答待提交` : '审阅后可直接确认'}</span>
              </div>
            )}
            {tooLong && (
              <Alert
                type="warning"
                message="回答与补充意见合计不能超过 20,000 字，请精简后提交。"
              />
            )}
            {pendingMessages.length > 0 && (
              <div className="pending-messages" aria-label="待发送消息">
                <div className="pending-messages-label">
                  <span>
                    <ClockCircleOutlined /> 待发送
                    {pendingMessages.length > 1 && (
                      <span className="pending-count">{pendingMessages.length}</span>
                    )}
                  </span>
                  <span className="pending-messages-note">当前任务结束后发送</span>
                </div>
                {pendingMessages.map((item) => (
                  <div className="pending-message" key={item.id}>
                    <p>{item.prompt}</p>
                    <div className="pending-message-actions">
                      <Tooltip title="停止当前任务，并优先发送这条消息">
                        <Button
                          type="text"
                          className="pending-steer"
                          icon={<EnterOutlined />}
                          size="small"
                          aria-label="引导"
                          loading={steeringId === item.id}
                          disabled={
                            !!steeringId || !!removingId || project.status === 'external_running'
                          }
                          onClick={() => onSteer(item.id)}
                        >
                          引导
                        </Button>
                      </Tooltip>
                      <Button
                        type="text"
                        className="pending-remove"
                        icon={<CloseOutlined />}
                        size="small"
                        aria-label={`移除待发送消息：${item.prompt}`}
                        disabled={!!steeringId || !!removingId}
                        loading={removingId === item.id}
                        onClick={() => onRemovePending(item.id)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className={`chat-composer ${pending ? 'is-submitting' : ''}`}>
              <Input.TextArea
                ref={input}
                aria-label={checkpoint ? '专家反馈' : '研究指令'}
                placeholder={
                  checkpoint
                    ? '输入你的回答或修改意见；留空表示接受当前产物并继续。'
                    : running
                      ? '补充消息，当前任务结束后自动发送…'
                      : project.state.project_goal
                        ? '提问、修改指定产物，或继续中断的任务…'
                        : '聊聊你的想法，或提出一个问题…'
                }
                value={text}
                onChange={(event) => setText(event.target.value)}
                autoSize={{ minRows: 2, maxRows: 8 }}
                maxLength={20000}
                disabled={pending}
                onKeyDown={(event) => {
                  if (
                    event.key === 'Enter' &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing &&
                    event.nativeEvent.keyCode !== 229
                  ) {
                    event.preventDefault();
                    void send();
                  }
                }}
              />
              <div className="composer-tools">
                <div>
                  <ModeSwitch
                    ariaLabel="对话协作方式"
                    size="small"
                    value={mode}
                    disabled={running || !!checkpoint}
                    disabledReason={
                      running
                        ? '运行中不能切换，停止或本阶段结束后再切换'
                        : '请先完成当前审阅，再切换协作方式'
                    }
                    onChange={onModeChange}
                  />
                </div>
                {running && (
                  <Tooltip title={project.status === 'stopping' ? '正在停止' : '停止运行'}>
                    <Button
                      className="composer-stop"
                      type="text"
                      shape="circle"
                      aria-label="停止运行"
                      icon={<span className="composer-stop-icon" aria-hidden="true" />}
                      loading={stopping || project.status === 'stopping'}
                      disabled={
                        stopping || ['external_running', 'stopping'].includes(project.status)
                      }
                      onClick={onStop}
                    />
                  </Tooltip>
                )}
                {
                  <Button
                    type="primary"
                    data-burst
                    shape={checkpoint ? 'default' : 'circle'}
                    aria-label={
                      checkpoint
                        ? feedback.trim()
                          ? '提交意见并继续'
                          : '确认并继续'
                        : '发送研究指令'
                    }
                    icon={<ArrowUpOutlined />}
                    loading={pending}
                    disabled={tooLong || (!checkpoint && !text.trim())}
                    onClick={() => void send()}
                  >
                    {checkpoint ? (feedback.trim() ? '提交回答并继续' : '确认并继续') : null}
                  </Button>
                }
              </div>
            </div>
            <p className="composer-hint">
              {running
                ? project.status === 'external_running'
                  ? '任务由终端启动，请在原终端管理。'
                  : 'Enter 加入待发送 · 点击「引导」停止当前任务并优先发送'
                : checkpoint
                  ? '审阅右侧产物后提交反馈，或留空确认并继续。'
                  : 'Enter 发送 · Shift + Enter 换行 · 研究会调用模型与工具'}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
