import { useEffect, useRef, useState } from 'react';
import { PauseOutlined, CaretRightOutlined } from '@ant-design/icons';
import { useReducedMotion } from '../../components/fx/motion';
import type { LoopArtHandle } from './loopMotion';
import loopSvg from './research-loop.svg?raw';
import './research-loop.css';

export function ResearchLoop() {
  const root = useRef<HTMLElement>(null);
  const art = useRef<LoopArtHandle | null>(null);
  const syncRef = useRef<() => void>(() => {});
  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  useEffect(() => {
    const section = root.current;
    const svg = section?.querySelector<SVGSVGElement>('svg.loop-svg');
    if (!section || !svg || reduced) return;
    let disposed = false;
    let visible = false;
    const sync = () => {
      const playing =
        visible && !document.hidden && !pausedRef.current && section.dataset.storyReady !== 'false';
      section.dataset.motion = playing ? 'playing' : 'paused';
      if (playing) art.current?.play();
      else art.current?.pause();
    };
    syncRef.current = sync;
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        sync();
      },
      { threshold: 0.12 },
    );
    observer.observe(svg);
    document.addEventListener('visibilitychange', sync);
    section.addEventListener('storyphase', sync);
    void import('./loopMotion').then(({ mountLoopArt }) => {
      if (disposed) return;
      art.current = mountLoopArt(svg);
      art.current.start();
      sync();
    });
    return () => {
      disposed = true;
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
      section.removeEventListener('storyphase', sync);
      art.current?.destroy();
      art.current = null;
      syncRef.current = () => {};
    };
  }, [reduced]);
  return (
    <section
      id="research-loop"
      className="research-loop"
      ref={root}
      aria-labelledby="research-loop-title"
      data-motion={reduced ? 'reduced' : 'paused'}
    >
      <div className="landing-wrap loop-heading">
        <p className="landing-label">FROM QUESTION TO THE NEXT ROUND</p>
        <h2 id="research-loop-title">BatteryScientist 的研究闭环</h2>
        <p>你判断与确认，Agent 组织文献、方案与实验，让证据进入论文，再用审阅推动下一轮。</p>
      </div>
      <div className="loop-wide">
        <figure className="loop-fig">
          <figcaption>
            FIG. 01 <span>·</span> RESEARCH LOOP
          </figcaption>
          <div className="loop-scroll" tabIndex={0} aria-label="研究闭环图，窄屏可横向滚动">
            <div className="loop-sheet" dangerouslySetInnerHTML={{ __html: loopSvg }} />
          </div>
        </figure>
        <div className="loop-footer">
          <p>Data · Experiment · AutoLab 按研究需要提供证据；AutoLab 当前只读接入实验记录。</p>
          {!reduced && (
            <button
              type="button"
              aria-label={paused ? '播放闭环动画' : '暂停闭环动画'}
              onClick={() => {
                pausedRef.current = !pausedRef.current;
                setPaused(pausedRef.current);
                syncRef.current();
              }}
            >
              {paused ? <CaretRightOutlined /> : <PauseOutlined />}
              {paused ? '播放' : '暂停'}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
