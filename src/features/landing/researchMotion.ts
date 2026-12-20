// Adapted from StoraGent (MIT); see STORAGENT-LICENSE.txt.
import { gsap } from 'gsap';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';

/**
 * 首屏插图（HomeHeroArt）的 GSAP 编排：数据包沿环路跑动，停在每个站点时点亮并演示该站的工作——
 * q 知识图谱路径绘制；c 小球沿最小能量路径越过鞍点；e 移液头下探、孔板按序填充、机械臂抬起；
 * d XRD / EIS / parity 曲线绘制、溯源打勾；m GNN 层依次点亮、loss 曲线绘制。
 * 全部 tween 建在 gsap.context(…, svg) 内，destroy() 还原所有内联样式。
 */
export interface ArtHandle {
  play: () => void;
  pause: () => void;
  restart: () => void;
  destroy: () => void;
}

const EASE = 'power1.inOut';
const GREEN = '#06ad70';
const WHITE = '#ffffff';

gsap.registerPlugin(MotionPathPlugin);

export function mountResearchMotion(svg: SVGSVGElement): ArtHandle {
  let tl: gsap.core.Timeline | undefined;
  let floatTw: gsap.core.Tween | undefined;

  const ctx = gsap.context(() => {
    const q = (s: string, r: Element = svg) => r.querySelectorAll<SVGElement>(s);
    const one = (s: string, r: Element = svg) => r.querySelector<SVGElement>(s)!;
    const loop = one('#art-loop') as SVGPathElement;
    const pkt = one('.pkt');
    const stations = [...q('.st')];
    const stops = stations.map((s) => Number.parseFloat(s.dataset.stop ?? '0'));
    const along = (path: SVGPathElement, start: number, end: number) => ({
      path,
      align: path,
      alignOrigin: [0.5, 0.5],
      start,
      end,
    });

    // fromTo 用 immediateRender:false，站点第一次轮到之前插图保持完整静态
    const draw = (els: gsap.TweenTarget, dur: number, stagger = 0) =>
      gsap.fromTo(
        els,
        { strokeDashoffset: 1 },
        { strokeDashoffset: 0, duration: dur, stagger, ease: 'power2.out', immediateRender: false },
      );
    const pop = (els: gsap.TweenTarget, stagger = 0) =>
      gsap.fromTo(
        els,
        { opacity: 0, scale: 0.85, transformOrigin: '50% 50%' },
        {
          opacity: 1,
          scale: 1,
          duration: 0.24,
          stagger,
          ease: 'power2.out',
          immediateRender: false,
        },
      );

    const work: Record<string, (st: SVGElement) => gsap.core.Timeline> = {
      q: (st) =>
        gsap
          .timeline()
          .add(draw(q('.kg-hot', st), 0.45, 0.2))
          .add(pop(q('.kg-n.hot', st), 0.12), 0.1),
      c: (st) => {
        const ball = one('.mep-ball', st);
        const mep = one('.mep', st) as SVGPathElement;
        const prof = one('.prof', st) as SVGPathElement;
        const dot = one('.prof-dot', st);
        const ring = one('.ts-ring', st);
        const tsM = Number.parseFloat(st.dataset.tsMep ?? '0.5');
        const tsP = Number.parseFloat(st.dataset.tsProf ?? '0.5');
        const t = gsap.timeline();
        t.add(draw(prof, 0.5), 0);
        // 爬到鞍点（减速）、越过，再滑向产物势阱（加速）
        t.to(ball, { motionPath: along(mep, 0, tsM), duration: 1.1, ease: 'power2.out' }, 0.1);
        t.to(dot, { motionPath: along(prof, 0, tsP), duration: 1.1, ease: 'power2.out' }, 0.1);
        t.fromTo(
          ring,
          { scale: 1, opacity: 1, transformOrigin: '50% 50%' },
          { scale: 2.2, opacity: 0, duration: 0.6, ease: 'power1.out', immediateRender: false },
          1.15,
        );
        t.to(ball, { motionPath: along(mep, tsM, 1), duration: 0.9, ease: 'power2.in' }, 1.35);
        t.to(dot, { motionPath: along(prof, tsP, 1), duration: 0.9, ease: 'power2.in' }, 1.35);
        t.set(ring, { scale: 1, opacity: 1 });
        return t;
      },
      e: (st) => {
        const wells = q('.well', st);
        return gsap
          .timeline()
          .to(one('.carriage', st), { x: -36, duration: 0.5, ease: EASE }, 0)
          .to(q('.tip', st), { y: 12, duration: 0.2, ease: EASE, yoyo: true, repeat: 1 }, 0.5)
          .to(wells, { fill: GREEN, duration: 0.12, stagger: 0.012, ease: 'none' }, 0.6)
          .to(
            one('.arm', st),
            {
              rotation: -6,
              svgOrigin: '-138 -44',
              duration: 0.5,
              ease: EASE,
              yoyo: true,
              repeat: 1,
            },
            0.2,
          )
          .to(one('.carriage', st), { x: 0, duration: 0.5, ease: EASE }, 1.3)
          .to(wells, { fill: WHITE, duration: 0.32, ease: EASE }, 2.1);
      },
      d: (st) =>
        gsap
          .timeline()
          .add(draw(q('.sig:not(.chk)', st), 0.6, 0.22), 0)
          .add(pop(q('.dot', st), 0.03), 0.4)
          .add(draw(q('.chk', st), 0.24, 0.16), 0.9),
      m: (st) =>
        gsap
          .timeline()
          .add(draw(q('.sig:not(.chk)', st), 0.6, 0.18), 0)
          .add(draw(q('.val', st), 0.5, 0.1), 0.4)
          .add(pop(q('.out', st)), 0.9)
          .add(draw(q('.chk', st), 0.35), 1.1),
    };

    // 一圈：在站点停留（点亮 + 演示），再走到下一站
    tl = gsap.timeline({ repeat: -1, paused: true, defaults: { ease: EASE } });
    tl.set(pkt, { motionPath: along(loop, 0, 0) });
    stations.forEach((st, i) => {
      const a = stops[i]!;
      const b = i + 1 < stops.length ? stops[i + 1]! : 1;
      tl!.add(() => st.classList.add('on'));
      tl!.add(work[st.dataset.key!]!(st));
      tl!.add(() => st.classList.remove('on'), '+=.2');
      tl!.to(pkt, {
        motionPath: along(loop, a, b),
        duration: Math.max(0.9, (b - a) * 7.5),
        ease: EASE,
      });
    });
    // 势能面轻微漂浮（约 4px），与其余动画一起暂停
    floatTw = gsap.to(q('.pes-float'), {
      y: -4,
      duration: 2.4,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
      paused: true,
    });
  }, svg);

  return {
    play: () => {
      tl?.play();
      floatTw?.play();
    },
    pause: () => {
      tl?.pause();
      floatTw?.pause();
    },
    restart: () => {
      svg.querySelectorAll('.st.on').forEach((st) => st.classList.remove('on'));
      tl?.restart();
      floatTw?.restart();
    },
    destroy: () => {
      ctx.revert();
      svg.querySelectorAll('.st.on').forEach((st) => st.classList.remove('on'));
    },
  };
}
