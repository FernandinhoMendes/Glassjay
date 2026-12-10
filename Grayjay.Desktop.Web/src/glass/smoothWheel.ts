// Glass build: eased wheel scrolling. Attach to a host element; wheel events inside it glide
// the nearest scrolling element (between the target and the host) towards a target instead of
// jumping per notch. Notches during a glide add to the same target.
// Position is tracked as a float of our own: reading scrollTop back each frame rounds to device
// pixels, which made the glide stall and snap (the "fast and jittery" feel).
import { onCleanup } from 'solid-js';

type Opts = { axis?: 'x' | 'y'; step?: number; ease?: number };

export function smoothWheel(host: HTMLElement, opts: Opts = {}) {
  const h = host as HTMLElement & { __gSmooth?: boolean };
  if (h.__gSmooth) return;           // never attach twice to the same element
  h.__gSmooth = true;
  const x = opts.axis === 'x';
  const stepMul = opts.step ?? (x ? 1.2 : 0.6), ease = opts.ease ?? (x ? 0.18 : 0.16);
  let target = 0, cur = 0, frame = 0, active: HTMLElement | undefined;

  const get = (el: HTMLElement) => (x ? el.scrollLeft : el.scrollTop);
  const set = (el: HTMLElement, v: number) => { if (x) el.scrollLeft = v; else el.scrollTop = v; };
  const max = (el: HTMLElement) => (x ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight);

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

  // Time-based easing: the same feel at any frame rate (the app is busy right after it opens,
  // and per-frame easing then stuttered and lurched).
  let last = 0;
  const tick = (now: number) => {
    const el = active;
    if (!el) { frame = 0; return; }
    // The list moved under us (images loading above, scroll anchoring): carry the glide along.
    const drift = get(el) - cur;
    if (Math.abs(drift) > 3) { cur += drift; target = Math.max(0, Math.min(max(el), target + drift)); }
    const dt = Math.min(64, last ? now - last : 16); last = now;
    const d = target - cur;
    if (Math.abs(d) < 0.3) { cur = target; set(el, cur); frame = 0; last = 0; return; }
    cur += d * (1 - Math.pow(1 - ease, dt / 16.67));
    set(el, cur);
    frame = requestAnimationFrame(tick);
  };
  // Grabbing the scrollbar or touching the list ends the glide.
  const stop = () => { cancelAnimationFrame(frame); frame = 0; last = 0; };
  host.addEventListener('pointerdown', stop, true);
  const onWheel = (e: WheelEvent) => {
    if (e.defaultPrevented || e.ctrlKey) return;
    const main = x ? Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX : e.deltaY;
    if (!x && Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const el = scrollerFor(e.target);
    if (!el) return;
    e.preventDefault();
    const delta = e.deltaMode === 1 ? main * 40 : e.deltaMode === 2 ? main * el.clientHeight : main;
    if (!frame || active !== el) { stop(); active = el; cur = get(el); target = cur; }
    // Short lists: one notch never moves more than a third of what's visible.
    const view = x ? el.clientWidth : el.clientHeight;
    const step = Math.sign(delta) * Math.min(Math.abs(delta * stepMul), Math.max(40, view * 0.34));
    target = Math.max(0, Math.min(max(el), target + step));
    if (!frame) frame = requestAnimationFrame(tick);
  };

  host.addEventListener('wheel', onWheel, { passive: false });
  onCleanup(() => { host.removeEventListener('wheel', onWheel); host.removeEventListener('pointerdown', stop, true); cancelAnimationFrame(frame); h.__gSmooth = false; });
}

// Note: attach to an element that has a layout box. Chromium only blocks native scrolling for wheel listeners
// inside a box; on a display:contents host the native scroll runs first and the glide stacks on top of it.
