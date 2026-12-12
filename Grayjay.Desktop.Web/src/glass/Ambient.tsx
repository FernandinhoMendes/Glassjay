// Glass build: live "ambient mode" on the video page.
// 1. The playing video is copied into a tiny canvas (~30 times a second); CSS blows it
//    up and blurs it behind the player, so the glow follows the picture in real time.
// 2. At the same time, every recommended-video thumbnail on screen gets a blurred copy
//    behind it that moves with it as you scroll. That layer fades out before the player,
//    so thumbnail colours never bleed into the video's glow.
import { Component, createEffect, onCleanup } from 'solid-js';
import { glass } from './settings';

const W = 64, H = 36;
const SCALE = 4;          // thumbnail layer is drawn at 1/4 size, then scaled up (cheap blur)
const GROW = 1.25;        // each thumbnail glow is a bit bigger than the thumbnail
const FADE_GAP = 40;      // px below the player where the thumbnail glow is still fully hidden
const FADE_LEN = 220;     // px over which it then fades in

const AmbientGlow: Component<{ host: () => HTMLElement | undefined; active: () => boolean }> = (props) => {
  let canvas!: HTMLCanvasElement;
  let thumbLayer!: HTMLDivElement;
  let thumbInner!: HTMLDivElement;

  createEffect(() => {
    const host = props.host();
    const on = glass.ambient && props.active();
    if (!host) return;
    host.classList.toggle('g-ambient-on', on);
    if (!on) { canvas.classList.remove('g-ambient-show'); thumbLayer.classList.remove('g-ambient-show'); return; }

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;
    let raf = 0, stopped = false, lastDraw = 0, lastTime = -1, shown = false;
    let lastBox = '', lastMask = '';
    let v: HTMLVideoElement | null = null, slot: HTMLElement | null = null;
    const items = new Map<HTMLImageElement, { el: HTMLDivElement; key: string; size: string; src: string }>();

    const show = (v: boolean) => { if (v !== shown) { shown = v; canvas.classList.toggle('g-ambient-show', v); } };

    // Measuring (here) and moving (updateThumbs) are kept apart: mixing them made the browser
    // redo the page layout once per thumbnail on every frame.
    const measureThumbs = () => {
      const vh = window.innerHeight;
      const seen = new Map<HTMLImageElement, DOMRect>();
      host.querySelectorAll<HTMLImageElement>('img.g-reco-thumb').forEach(img => {
        if (!img.src) return;
        const r = img.getBoundingClientRect();
        if (r.width < 40 || r.bottom < -vh * 0.3 || r.top > vh * 1.3) return;
        seen.set(img, r);
      });
      return seen;
    };

    const updateThumbs = (playerBottom: number, seen: Map<HTMLImageElement, DOMRect>) => {
      // Fade the whole thumbnail layer in only some distance below the player.
      const y0 = Math.max(0, playerBottom + FADE_GAP);
      const mask = `linear-gradient(to bottom, transparent ${y0 | 0}px, #000 ${(y0 + FADE_LEN) | 0}px)`;
      if (mask !== lastMask) {
        lastMask = mask;
        thumbLayer.style.setProperty('-webkit-mask-image', mask);
        thumbLayer.style.setProperty('mask-image', mask);
      }

      seen.forEach((r, img) => {
        let it = items.get(img);
        if (!it) {
          const el = document.createElement('div');
          el.className = 'g-ambient-thumb';
          thumbInner.appendChild(el);
          it = { el, key: '', size: '', src: '' };
          items.set(img, it);
          requestAnimationFrame(() => el.classList.add('g-on'));
        }
        if (it.src !== img.src) { it.src = img.src; it.el.style.backgroundImage = `url("${img.src}")`; }
        const w = r.width * GROW, h = r.height * GROW;
        const x = r.left - (w - r.width) / 2, y = r.top - (h - r.height) / 2;
        // Scrolling moves a glow but doesn't resize it, so the size is only written when it changes.
        const size = `${w | 0},${h | 0}`;
        if (size !== it.size) {
          it.size = size;
          it.el.style.width = w / SCALE + 'px'; it.el.style.height = h / SCALE + 'px';
        }
        const key = `${x | 0},${y | 0}`;
        if (key !== it.key) {
          it.key = key;
          it.el.style.transform = `translate3d(${x / SCALE}px, ${y / SCALE}px, 0)`;
        }
      });
      for (const [img, it] of items) {
        if (!seen.has(img)) { items.delete(img); it.el.classList.remove('g-on'); setTimeout(() => it.el.remove(), 400); }
      }
      thumbLayer.classList.toggle('g-ambient-show', items.size > 0);
    };

    const tick = (t: number) => {
      if (stopped) return;
      raf = requestAnimationFrame(tick);
      // The player's elements are looked up again only when the ones we had are gone.
      if (!v || !host.contains(v)) v = host.querySelector('video');
      if (!slot || !host.contains(slot)) slot = host.querySelector('.g-player-slot');
      // All measuring first, then all the moving.
      const r = v?.getBoundingClientRect();
      const slotRect = slot ? slot.getBoundingClientRect() : r;
      updateThumbs(slotRect ? slotRect.bottom : 0, measureThumbs());

      if (!v || !r || v.readyState < 2 || !v.videoWidth) { show(false); return; }

      // Where the picture actually is inside the <video> box (it is letterboxed).
      if (r.width < 50 || r.height < 50) { show(false); return; }
      const aspect = v.videoWidth / v.videoHeight;
      let cw = r.width, ch = r.height;
      if (r.width / r.height > aspect) cw = r.height * aspect; else ch = r.width / aspect;
      const left = r.left + (r.width - cw) / 2, top = r.top + (r.height - ch) / 2;
      const box = `${left | 0},${top | 0},${cw | 0},${ch | 0}`;
      if (box !== lastBox) {
        lastBox = box;
        canvas.style.left = left + 'px'; canvas.style.top = top + 'px';
        canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
      }

      // ~30 fps, and only when the frame changed.
      if (t - lastDraw >= 33 && v.currentTime !== lastTime) {
        lastDraw = t; lastTime = v.currentTime;
        try { ctx.drawImage(v, 0, 0, W, H); show(true); } catch { show(false); }
      }
    };
    raf = requestAnimationFrame(tick);

    onCleanup(() => {
      stopped = true; cancelAnimationFrame(raf);
      host.classList.remove('g-ambient-on');
      canvas.classList.remove('g-ambient-show');
      thumbLayer.classList.remove('g-ambient-show');
      for (const it of items.values()) it.el.remove();
      items.clear();
    });
  });

  return (
    <>
      <div ref={thumbLayer} class="g-ambient-thumbs" aria-hidden="true">
        <div ref={thumbInner} class="g-ambient-thumbs-inner" style={{ '--g-amb-scale': SCALE } as any} />
      </div>
      <canvas ref={canvas} class="g-ambient" width={W} height={H} aria-hidden="true" />
    </>
  );
};

export default AmbientGlow;
