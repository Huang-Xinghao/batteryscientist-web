// Adapted from StoraGent (MIT); see STORAGENT-LICENSE.txt.
import type { ArtHandle } from './researchMotion';
import { gsap } from 'gsap';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';

/**
 * 研究环路图（HomeLoopDiagram）开场绘制后的 GSAP 动画：数据包 A 走路线 A（问题 → 计划 → 实验自动化 → 验证 → 训练 → 下一轮），
 * 数据包 B 走路线 B（经计算节点）。数据包到达节点时停留，节点变 hot 并重放其图形；三种调度模式轮流高亮。
 */
export interface LoopArtHandle extends ArtHandle {
  start: () => void;
}

interface Route {
  path: string;
  len: number;
  stops: [key: string, at: number][];
}

const EASE = 'power1.inOut';
// 节点在路线上的位置（路线由水平/竖直线段组成，长度精确）
const ROUTE_A: Route = {
  path: '#bloop-route-a',
  len: 3120,
  stops: [
    ['n1', 0],
    ['n2', 280],
    ['n4', 712],
    ['n5', 1144],
    ['n6', 1424],
    ['n7', 2272],
  ],
};
const ROUTE_B: Route = { path: '#bloop-route-b', len: 2560, stops: [['n3', 712]] };

gsap.registerPlugin(MotionPathPlugin);

export function mountLoopArt(svg: SVGSVGElement): LoopArtHandle {
  const tls: gsap.core.Timeline[] = [];
  let started = false;

  const ctx = gsap.context(() => {
    const one = (s: string, r: Element = svg) => r.querySelector<SVGElement>(s)!;
    const all = (s: string, r: Element = svg) => r.querySelectorAll<SVGElement>(s);

    // 节点图形重放；fromTo 用 immediateRender:false，静态图保持完整
    const replay = (node: SVGElement) => {
      const t = gsap.timeline();
      const lines = all('.vz-line, .vz-tick', node);
      const pops = all('.vz-dot, .vz-ts, .vz-well', node);
      const bars = all('.vz-bar', node);
      if (lines.length)
        t.fromTo(
          lines,
          { strokeDashoffset: 1 },
          {
            strokeDashoffset: 0,
            duration: 0.5,
            stagger: 0.12,
            ease: 'power2.out',
            immediateRender: false,
          },
          0,
        );
      if (pops.length)
        t.fromTo(
          pops,
          { opacity: 0, scale: 0.85 },
          {
            opacity: 1,
            scale: 1,
            duration: 0.24,
            stagger: 0.05,
            ease: 'power2.out',
            immediateRender: false,
          },
          0.1,
        );
      if (bars.length)
        t.fromTo(
          bars,
          { scaleX: 0 },
          { scaleX: 1, duration: 0.32, stagger: 0.08, ease: 'power2.out', immediateRender: false },
          0,
        );
      return t;
    };

    // 一个数据包：走到每个停靠点，停留（节点 hot + 重放），再继续；无限循环
    const route = (pk: SVGElement, r: Route, travelPerUnit: number, dwell: number) => {
      const path = one(r.path) as SVGPathElement;
      const t = gsap.timeline({ repeat: -1, paused: true });
      t.set(pk, { motionPath: { path, start: 0, end: 0 } });
      let at = 0;
      for (const [key, pos] of [...r.stops, [null, r.len] as const]) {
        const f = pos / r.len;
        if (f > at)
          t.to(pk, {
            motionPath: { path, start: at, end: f },
            duration: (f - at) * r.len * travelPerUnit,
            ease: 'none',
          });
        at = f;
        if (key) {
          const node = one(`.node[data-k="${key}"]`);
          t.add(() => node.classList.add('hot'));
          t.add(replay(node));
          t.add(() => node.classList.remove('hot'), `+=${dwell}`);
        }
      }
      return t;
    };
    tls.push(route(one('.pk-a'), ROUTE_A, 0.0042, 0.35));
    tls.push(route(one('.pk-b'), ROUTE_B, 0.0042, 0.35));

    const routeC: Route = { path: '#bloop-route-c', len: 2856, stops: [['n8', 580]] };
    tls.push(route(one('.pk-c'), routeC, 0.0042, 0.35));

    // 调度模式轮流满强度显示
    const modes = all('.mode');
    const mt = gsap.timeline({ repeat: -1, paused: true });
    modes.forEach((_, i) => {
      mt.to(modes, { opacity: (j: number) => (j === i ? 1 : 0.32), duration: 0.32, ease: EASE }).to(
        {},
        { duration: 2.1 },
      );
    });
    tls.push(mt);
  }, svg);

  return {
    start: () => {
      started = true;
    },
    play: () => {
      if (started) tls.forEach((t) => t.play());
    },
    pause: () => tls.forEach((t) => t.pause()),
    restart: () => {
      svg.querySelectorAll('.node.hot').forEach((node) => node.classList.remove('hot'));
      tls.forEach((t) => t.restart());
    },
    destroy: () => {
      ctx.revert();
      svg.querySelectorAll('.node.hot').forEach((node) => node.classList.remove('hot'));
    },
  };
}
