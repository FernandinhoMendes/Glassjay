// Glass build: smooth wheel scrolling. Attach to a host element; wheel events inside it scroll
// the nearest scrolling element (between the target and the host) with Chromium's own smooth
// scroll (scrollTo behavior:'smooth'), which runs on the compositor thread, so it stays smooth
// even while the page's main thread is busy (a JavaScript per-frame glide stuttered then).
// Notches during an animation add to one target, so fast scrolling never loses distance.
// Note: attach to an element that has a layout box. Chromium only blocks native scrolling for
// wheel listeners inside a box; on a display:contents host the native jump runs first.
import { onCleanup } from 'solid-js';

type Opts = { axis?: 'x' | 'y'; step?: number };

export function smoothWheel(host: HTMLElement, opts: Opts = {}) {
  const h = host as HTMLElement & { __gSmooth?: boolean };
  if (h.__gSmooth) return;
  h.__gSmooth = true;
  const x = opts.axis === 'x';
  const stepMul = opts.step ?? (x ? 1.2 : 0.9);

  const get = (el: HTMLElement) => (x ? el.scrollLeft : el.scrollTop);
  const max = (el: HTMLElement) => (x ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight);

  // Per scroller: where the current smooth animation is heading, and whether one is running.
  const state = new WeakMap<HTMLElement, { target: number; moving: boolean; last: number }>();
  const stateFor = (el: HTMLElement) => {
    let s = state.get(el);
    if (!s) {
      s = { target: get(el), moving: false, last: 0 };
      state.set(el, s);
      const done = () => { s!.moving = false; };
      el.addEventListener('scrollend', done, { passive: true });
    }
    return s;
  };

  const scrollerFor = (from: EventTarget | null): HTMLElement | undefined => {
    let el = from as HTMLElement | null;
    while (el) {
      const st = getComputedStyle(el);
      const o = x ? st.overflowX : st.overflowY;
      if ((o === 'auto' || o === 'scroll') && max(el) > 1) return el;
      if (el === host) break;
      el = el.parentElement;
    }
    return undefined;
  };

  const onWheel = (e: WheelEvent) => {
    if (e.defaultPrevented || e.ctrlKey) return;
    if (!x && Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const main = x ? (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) : e.deltaY;
    const el = scrollerFor(e.target);
    if (!el) return;
    e.preventDefault();
    const delta = e.deltaMode === 1 ? main * 40 : e.deltaMode === 2 ? main * (x ? el.clientWidth : el.clientHeight) : main;
    const s = stateFor(el);
    const now = performance.now();
    // Start from where the list really is unless an animation we started is still running.
    if (!s.moving || now - s.last > 700) s.target = get(el);
    s.last = now;
    // Short lists: one notch never moves more than about a third of what's visible.
    const view = x ? el.clientWidth : el.clientHeight;
    const step = Math.sign(delta) * Math.min(Math.abs(delta * stepMul), Math.max(40, view * 0.4));
    s.target = Math.max(0, Math.min(max(el), s.target + step));
    s.moving = true;
    el.scrollTo(x ? { left: s.target, behavior: 'smooth' } : { top: s.target, behavior: 'smooth' });
  };

  host.addEventListener('wheel', onWheel, { passive: false });
  onCleanup(() => { host.removeEventListener('wheel', onWheel); h.__gSmooth = false; });
}
