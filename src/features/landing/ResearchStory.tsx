import { useEffect, useRef, type ReactNode } from 'react';
import './research-story.css';

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => n * n * (3 - 2 * n);

/** A reversible, scroll-driven handoff; native scrolling is never intercepted. */
export function ResearchStory({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const story = root.current!;
    const hero = story.querySelector<HTMLElement>('.landing-hero')!;
    const loop = story.querySelector<HTMLElement>('.research-loop')!;
    const figure = hero.querySelector<HTMLElement>('.research-workflow')!;
    const target = loop.querySelector<HTMLElement>('.loop-fig')!;
    const media = matchMedia(
      '(min-width:1069px) and (min-height:720px) and (prefers-reduced-motion:no-preference)',
    );
    const sequence = [
      'n1',
      'e12',
      'n2',
      'e24',
      'e28',
      'e23',
      'n4',
      'n8',
      'n3',
      'e45',
      'e85',
      'e35',
      'n5',
      'e56',
      'n6',
      'e67',
      'e57',
      'n7',
      'e71',
    ];
    let frame = 0;
    let active = false;
    let offset = { x: 0, y: 0 };
    const notify = (ready: boolean) => {
      const value = String(ready);
      if (loop.dataset.storyReady !== value) {
        loop.dataset.storyReady = value;
        loop.dispatchEvent(new Event('storyphase'));
      }
    };
    const reset = () => {
      story.classList.remove('story-enabled');
      story.style.removeProperty('--story-progress');
      [
        '--hero-opacity',
        '--hero-y',
        '--figure-opacity',
        '--figure-x',
        '--figure-y',
        '--figure-scale',
        '--loop-opacity',
        '--loop-y',
      ].forEach((name) => story.style.removeProperty(name));
      hero.inert = false;
      loop.inert = false;
      loop.querySelectorAll<SVGElement>('[data-k]').forEach((el) => {
        el.style.opacity = '';
        el.style.strokeDashoffset = '';
      });
      notify(true);
    };
    const paint = () => {
      frame = 0;
      if (!active) return;
      const range = story.offsetHeight - (innerHeight - 72);
      const p = clamp((72 - story.getBoundingClientRect().top) / range);
      const depart = smooth(clamp(p / 0.42));
      const travel = smooth(clamp(p / 0.56));
      const arrive = smooth(clamp((p - 0.28) / 0.25));
      story.style.setProperty('--story-progress', String(p));
      story.style.setProperty('--hero-opacity', String(1 - depart));
      story.style.setProperty('--hero-y', `${-32 * depart}px`);
      story.style.setProperty('--figure-opacity', String(1 - smooth(clamp((p - 0.17) / 0.38))));
      story.style.setProperty('--figure-x', `${offset.x * travel}px`);
      story.style.setProperty('--figure-y', `${offset.y * travel}px`);
      story.style.setProperty('--figure-scale', String(1 - 0.35 * travel));
      story.style.setProperty('--loop-opacity', String(arrive));
      story.style.setProperty('--loop-y', `${24 * (1 - arrive)}px`);
      hero.inert = p > 0.35;
      loop.inert = p < 0.4;
      const draw = clamp((p - 0.42) / 0.48);
      sequence.forEach((key, index) => {
        const t = clamp(draw * sequence.length - index);
        loop.querySelectorAll<SVGElement>(`[data-k="${key}"]`).forEach((el) => {
          el.style.opacity = p > 0.92 ? '' : String(t);
          if (el.classList.contains('edge'))
            el.style.strokeDashoffset = p > 0.92 ? '' : String(1 - t);
        });
      });
      notify(p >= 0.92);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const measure = () => {
      active = media.matches;
      if (!active) {
        reset();
        return;
      }
      story.classList.add('story-enabled');
      // Read the untransformed figure geometry, preserving the current scroll position.
      const old = figure.style.transform;
      figure.style.transform = 'none';
      const a = figure.getBoundingClientRect();
      const b = target.getBoundingClientRect();
      offset = {
        x: b.left + b.width / 2 - a.left - a.width / 2,
        y: b.top + b.height / 2 - a.top - a.height / 2,
      };
      figure.style.transform = old;
      paint();
    };
    const click = (event: MouseEvent) => {
      const anchor = (event.target as Element).closest<HTMLAnchorElement>(
        'a[href="#research-loop"]',
      );
      if (!anchor || !active || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      const top = scrollY + story.getBoundingClientRect().top - 72;
      scrollTo({ top: top + story.offsetHeight - (innerHeight - 72), behavior: 'smooth' });
      history.replaceState(null, '', '#research-loop');
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', measure);
    media.addEventListener('change', measure);
    document.addEventListener('click', click);
    measure();
    // A direct link/refresh should reveal the completed loop instead of an empty stage.
    if (location.hash === '#research-loop' && active) {
      const top = scrollY + story.getBoundingClientRect().top - 72;
      scrollTo({ top: top + story.offsetHeight - (innerHeight - 72), behavior: 'instant' });
      paint();
    }
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', measure);
      media.removeEventListener('change', measure);
      document.removeEventListener('click', click);
      reset();
    };
  }, []);
  return (
    <div ref={root} className="research-story">
      <div className="research-story-stage">{children}</div>
    </div>
  );
}
