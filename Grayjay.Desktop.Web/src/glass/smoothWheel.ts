// Glass build: smooth wheel scrolling. Attach to a host element; wheel events inside it move the
// nearest scrolling element (between the target and the host) with a critically damped spring
// towards a target. Each notch moves the target; the spring keeps its current speed, so a run of
// notches is one continuous glide instead of start-stop-start (Chromium's scrollTo smooth restarts
// its ease from zero on every call, which read as choppy). Position is kept as our own float so
// device-pixel rounding of scrollTop can't stall it.
// Note: attach to an element that has a layout box. Chromium only blocks native scrolling for
// wheel listeners inside a box; on a display:contents host the native jump runs first.
import { onCleanup } from 'solid-js';

type Opts = { axis?: 'x' | 'y'; step?: number; stiffness?: number };

type S = { cur: number; vel: number; target: number; raf: number; t: number };

export function smoothWheel(host: HTMLElement, opts: Opts = {}) {
  const h = host as HTMLElement & { __gSmooth?: boolean };
  if (h.__gSmooth) return;
  h.__gSmooth = true;
  const x = opts.axis === 'x';
  const stepMul = opts.step ?? (x ? 1.2 : 1);
  // Spring frequency (rad/s). Pages and lists: 10, so each notch reads as its own glide (eases out
  // over ~0.5 s). Sideways rows stay a little snappier.
  const w = opts.stiffness ?? (x ? 14 : 10);

  const get = (el: HTMLElement) => (x ? el.scrollLeft : el.scrollTop);
  const set = (el: HTMLElement, v: number) => { if (x) el.scrollLeft = v; else el.scrollTop = v; };
  const max = (el: HTMLElement) => (x ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight);

  const states = new Map<HTMLElement, S>();
  const stop = (el: HTMLElement) => { const s = states.get(el); if (s) { cancelAnimationFrame(s.raf); states.delete(el); } };

  const frame = (el: HTMLElement) => (now: number) => {
    const s = states.get(el);
    if (!s) return;
    // Someone else moved it (scrollbar drag, keyboard, code): follow along.
    const real = get(el);
    if (Math.abs(real - s.cur) > 3) { s.target += real - s.cur; s.cur = real; }
    const dt = Math.min(0.05, Math.max(0.001, (now - s.t) / 1000));
    s.t = now;
    // Critically damped spring, integrated in two half steps for stability at low frame rates.
    for (let i = 0; i < 2; i++) {
      const d = dt / 2;
      const acc = w * w * (s.target - s.cur) - 2 * w * s.vel;
      s.vel += acc * d;
      s.cur += s.vel * d;
    }
    const m = max(el);
    if (s.cur < 0) { s.cur = 0; s.vel = 0; }
    if (s.cur > m) { s.cur = m; s.vel = 0; }
    set(el, s.cur);
    if (Math.abs(s.target - s.cur) < 0.5 && Math.abs(s.vel) < 5) { set(el, s.target); states.delete(el); return; }
    s.raf = requestAnimationFrame(frame(el));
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
    const delta = e.deltaMode === 1 ? main * 40 : e.deltaMode === 2 ? main * (x ? el.clientWidth : el.clientHeight) : main;
    const view = x ? el.clientWidth : el.clientHeight;
    // Short lists: one notch never moves more than about 40% of what's visible.
    const step = Math.sign(delta) * Math.min(Math.abs(delta * stepMul), Math.max(40, view * 0.4));
    let s = states.get(el);
    // Sideways rows: at the end in that direction, let the wheel scroll the page instead.
    if (x) {
      const at = s ? s.target : get(el);
      if ((step > 0 && at >= max(el) - 1) || (step < 0 && at <= 1)) return;
    }
    e.preventDefault();
    if (!s) {
      const p = get(el);
      s = { cur: p, vel: 0, target: p, raf: 0, t: performance.now() };
      states.set(el, s);
      s.raf = requestAnimationFrame(frame(el));
    }
    // Reversing direction: drop the leftover distance so it turns around at once.
    if (Math.sign(step) !== Math.sign(s.target - s.cur) && Math.abs(s.target - s.cur) > 1) s.target = s.cur;
    s.target = Math.max(0, Math.min(max(el), s.target + step));
  };

  const onDown = (e: PointerEvent) => { for (const el of [...states.keys()]) if (el.contains(e.target as Node)) stop(el); };

  host.addEventListener('wheel', onWheel, { passive: false });
  host.addEventListener('pointerdown', onDown, { passive: true });
  onCleanup(() => {
    host.removeEventListener('wheel', onWheel);
    host.removeEventListener('pointerdown', onDown);
    for (const el of [...states.keys()]) stop(el);
    h.__gSmooth = false;
  });
}
