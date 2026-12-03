import { useEffect, useState, type ReactNode } from 'react';
import { DownOutlined, LoadingOutlined } from '@ant-design/icons';
import { useNow } from './useNow';

/** User-facing progress and operations, kept together after the final reply arrives. */
export function ExecutionJourney({
  live,
  startedAt,
  endedAt,
  interrupted,
  children,
}: {
  live: boolean;
  startedAt: string;
  endedAt: string;
  interrupted: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(live);
  const now = useNow(live);
  useEffect(() => {
    setOpen(live);
  }, [live]);
  const seconds = Math.max(
    0,
    Math.round(((live ? now : Date.parse(endedAt)) - Date.parse(startedAt)) / 1000),
  );
  const elapsed = seconds < 60 ? `${seconds}秒` : `${Math.floor(seconds / 60)}分${seconds % 60}秒`;
  return (
    <section className={`execution-journey ${live ? 'is-live' : ''}`} aria-label="任务过程">
      <button
        className="journey-summary"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {live && <LoadingOutlined spin />}
        <span>
          {live ? '正在处理' : interrupted ? '运行记录' : '用时'} {elapsed}
        </span>
        <DownOutlined className={open ? 'is-open' : ''} />
      </button>
      <div className="journey-content" hidden={!open}>
        {children}
      </div>
    </section>
  );
}
