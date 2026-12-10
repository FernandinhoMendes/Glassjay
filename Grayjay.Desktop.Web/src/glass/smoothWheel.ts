// Glass build: eased wheel scrolling for a vertical list. Attach to a host element; wheel
// events inside it glide the nearest scrolling element (between the target and the host)
// towards a target instead of jumping per notch. Notches during a glide add to the target.
import { onCleanup } from 'solid-js';

export function smoothWheel(host: HTMLElement, opts: { step?: number; ease?: number } = {}) {
  const stepMul = opts.step ?? 0.55, ease = opts.ease ?? 0.14;
  let target = 0, frame = 0, active: HTMLElement | undefined;

  const scrollerFor = (from: EventTarget | null): HTMLElement | undefined => {
    let el = from as HTMLElement | null;
    while (el) {
      const oy = getComputedStyle(el).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) return el;
      if (el === host) break;
      el = el.parentElement;
    }
    return undefined;
  };

  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const el = scrollerFor(e.target);
    if (!el) return;
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
    if (!frame || active !== el) { cancelAnimationFrame(frame); frame = 0; active = el; target = el.scrollTop; }
    target = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, target + delta * stepMul));
    if (frame) return;
    const tick = () => {
      const d = target - el.scrollTop;
      if (Math.abs(d) < 0.5) { el.scrollTop = target; frame = 0; return; }
      const before = el.scrollTop;
      el.scrollTop = before + d * ease;
      if (el.scrollTop === before) { el.scrollTop = target; frame = 0; return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };

  host.addEventListener('wheel', onWheel, { passive: false });
  onCleanup(() => { host.removeEventListener('wheel', onWheel); cancelAnimationFrame(frame); });
}
