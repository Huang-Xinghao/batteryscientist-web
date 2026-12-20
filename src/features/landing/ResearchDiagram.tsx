import { useEffect, useRef, useState } from 'react';
import { PauseOutlined, CaretRightOutlined, ReloadOutlined } from '@ant-design/icons';
import { useReducedMotion } from '../../components/fx/motion';
import type { ArtHandle } from './researchMotion';
import workflowSvg from './research-workflow.svg?raw';
import './research-workflow.css';

/** Trusted, repo-owned SVG; the original StoraGent artwork is retained under MIT. */
export function ResearchDiagram() {
  const root = useRef<HTMLElement>(null);
  const controller = useRef<ArtHandle | null>(null);
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const syncMotion = useRef<() => void>(() => {});

  useEffect(() => {
    const figure = root.current;
    const svg = figure?.querySelector<SVGSVGElement>('svg.hero-art');
    if (!figure || !svg || reduced) return;
    let disposed = false;
    let visible = false;
    const sync = () => {
      const playing = visible && !document.hidden && !pausedRef.current;
      figure.dataset.motion = playing ? 'playing' : 'paused';
      if (playing) controller.current?.play();
      else controller.current?.pause();
    };
    syncMotion.current = sync;
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        sync();
      },
      { threshold: 0.08 },
    );
    observer.observe(figure);
    document.addEventListener('visibilitychange', sync);
    void import('./researchMotion').then(({ mountResearchMotion }) => {
      if (disposed) return;
      controller.current = mountResearchMotion(svg);
      sync();
    });
    return () => {
      disposed = true;
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
      controller.current?.destroy();
      controller.current = null;
      syncMotion.current = () => {};
    };
  }, [reduced]);

  return (
    <figure
      ref={root}
      className="research-workflow"
      aria-label="科研工作流动态示意图"
      data-motion={reduced ? 'reduced' : 'paused'}
    >
      <div className="figure-corners" aria-hidden="true">
        {['tl', 'tr', 'br', 'bl'].map((corner) => (
          <svg key={corner} className={corner} viewBox="0 0 24 24">
            <path d="M1 23V1h22" pathLength="1" />
          </svg>
        ))}
      </div>
      <figcaption>
        FIG. 00 <span>·</span> INTEGRATED WORKFLOW
      </figcaption>
      <div className="workflow-camera">
        <div className="workflow-sheet" dangerouslySetInnerHTML={{ __html: workflowSvg }} />
        <span className="workflow-scan" aria-hidden="true" />
      </div>
      <div className="workflow-controls">
        <span>RESEARCH QUESTION · DATA · SIMULATION · AUTOLAB · AUTOPAPER</span>
        {!reduced && (
          <div>
            <button
              type="button"
              aria-label={paused ? '播放研究流程动画' : '暂停研究流程动画'}
              onClick={() => {
                pausedRef.current = !pausedRef.current;
                setPaused(pausedRef.current);
                syncMotion.current();
              }}
            >
              {paused ? <CaretRightOutlined /> : <PauseOutlined />}
            </button>
            <button
              type="button"
              aria-label="重新播放研究流程动画"
              onClick={() => {
                pausedRef.current = false;
                setPaused(false);
                controller.current?.restart();
                syncMotion.current();
              }}
            >
              <ReloadOutlined />
            </button>
          </div>
        )}
      </div>
    </figure>
  );
}
