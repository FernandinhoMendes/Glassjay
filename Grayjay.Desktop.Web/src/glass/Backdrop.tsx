// The colour field that sits behind every glass surface. Without something
// colourful back here, glass just reads as grey.
import { Component, Match, Show, Switch, createEffect, createMemo, createSignal, onCleanup, onMount } from 'solid-js';
import { glass } from './settings';
import { useInterfaceLanguage } from './i18n';
import { useVideo, VideoState } from '../contexts/VideoProvider';
import './glass.css';
import './light.css';
import './original.css';

function bestThumb(sources?: { url: string; quality: number }[]): string | undefined {
  if (!sources?.length) return undefined;
  return [...sources].sort((a, b) => b.quality - a.quality)[0]?.url;
}

/** Drawn at 1/SCALE size and scaled up: the heavy blur stays cheap while scrolling. */
const SCALE = 4;

function thumbImages(): HTMLImageElement[] {
  const out: HTMLImageElement[] = [];
  for (const img of Array.from(document.querySelectorAll<HTMLImageElement>('.root-content img'))) {
    const src = img.currentSrc || img.src;
    if (!src || src.startsWith('data:') || src.endsWith('.svg')) continue;
    out.push(img);
  }
  return out;
}

/**
 * Ambient glow: a blurred copy of every thumbnail near the screen, placed exactly
 * behind it and moved with it every frame while scrolling, so the colour travels
 * with the thumbnails instead of being swapped.
 */
const ThumbMirror: Component<{ onCount: (n: number) => void }> = (props) => {
  let host!: HTMLDivElement;
  const pool = new Map<string, HTMLDivElement>();
  let raf = 0;
  let liveUntil = 0;

  const place = () => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const keep = new Set<string>();
    for (const img of thumbImages()) {
      const r = img.getBoundingClientRect();
      if (r.width < 100 || r.height < 56) continue;
      // Anything within half a screen of the viewport, so it slides in rather than pops in.
      if (r.bottom < -vh * 0.5 || r.top > vh * 1.5 || r.right < -vw * 0.3 || r.left > vw * 1.3) continue;
      const src = img.currentSrc || img.src;
      if (keep.has(src)) continue;
      keep.add(src);
      let el = pool.get(src);
      if (!el) {
        el = document.createElement('div');
        el.className = 'g-mirror-item';
        el.style.backgroundImage = `url("${src}")`;
        host.appendChild(el);
        pool.set(src, el);
        requestAnimationFrame(() => el!.classList.add('g-on'));
      }
      // Slightly larger than the thumbnail so neighbouring glows blend together.
      const grow = 0.55;
      const w = r.width * (1 + grow), h = r.height * (1 + grow);
      const x = r.left - (w - r.width) / 2, y = r.top - (h - r.height) / 2;
      el.style.transform = `translate3d(${x / SCALE}px, ${y / SCALE}px, 0)`;
      el.style.width = `${w / SCALE}px`;
      el.style.height = `${h / SCALE}px`;
    }
    for (const [src, el] of pool) {
      if (!keep.has(src)) {
        pool.delete(src);
        el.classList.remove('g-on');
        window.setTimeout(() => el.remove(), 160);
      }
    }
    props.onCount(pool.size);
  };

  // While scrolling, re-place every frame; stop shortly after scrolling ends.
  const loop = () => {
    place();
    raf = performance.now() < liveUntil ? requestAnimationFrame(loop) : 0;
  };
  const wake = () => {
    liveUntil = performance.now() + 250;
    if (!raf) raf = requestAnimationFrame(loop);
  };

  onMount(() => {
    place();
    // Only page scrolls move thumbnails; sidebar/list scrolls don't need the glow redone every frame.
    const onScroll = (e: Event) => { const t = e.target as Element | null; if ((e.target as unknown) === document || (t instanceof Element && t.closest('.root-content'))) wake(); };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', wake);
    // React straight away when the page changes or a thumbnail loads (instead of waiting for the next check).
    let pending = 0;
    const soon = () => { if (!pending) pending = requestAnimationFrame(() => { pending = 0; place(); }); };
    const mo = new MutationObserver(soon);
    const root = document.querySelector('.root-container') ?? document.body;
    mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    const onLoad = (e: Event) => { if ((e.target as HTMLElement)?.tagName === 'IMG') soon(); };
    document.addEventListener('load', onLoad, true);
    // Page slide-in (GlassNav): thumbnails move for its duration, so follow them every frame.
    const onAnim = (e: AnimationEvent) => {
      if (!(e.target as Element)?.classList?.contains('root-content')) return;
      liveUntil = performance.now() + 450;
      if (!raf) raf = requestAnimationFrame(loop);
    };
    document.addEventListener('animationstart', onAnim, true);
    document.addEventListener('animationend', onAnim, true);
    onCleanup(() => { document.removeEventListener('animationstart', onAnim, true); document.removeEventListener('animationend', onAnim, true); });
    // Safety net for anything the above misses.
    const id = window.setInterval(place, 1000);
    onCleanup(() => {
      mo.disconnect();
      cancelAnimationFrame(pending);
      document.removeEventListener('load', onLoad, true);
      window.clearInterval(id);
      cancelAnimationFrame(raf);
      document.removeEventListener('scroll', onScroll, { capture: true } as any);
      window.removeEventListener('resize', wake);
    });
  });

  return <div class="g-mirror" ref={host} style={{ '--g-mirror-scale': SCALE } as any} />;
};

/** A soft glow of the video's colours just around the floating mini player, following it as it moves. */
const MiniGlow: Component<{ src: string }> = (props) => {
  let el!: HTMLDivElement;
  let raf = 0;
  const SPREAD = 90;
  const tick = () => {
    const mini = document.querySelector<HTMLElement>('[class*="_container_"][class*="_minimized_"]');
    if (mini && el) {
      const r = mini.getBoundingClientRect();
      el.style.transform = `translate3d(${r.left - SPREAD}px, ${r.top - SPREAD}px, 0)`;
      el.style.width = `${r.width + SPREAD * 2}px`;
      el.style.height = `${r.height + SPREAD * 2}px`;
      el.style.opacity = '1';
    } else if (el) el.style.opacity = '0';
    raf = requestAnimationFrame(tick);
  };
  onMount(() => { raf = requestAnimationFrame(tick); });
  onCleanup(() => cancelAnimationFrame(raf));
  return <div class="g-mini-glow" ref={el} style={{ 'background-image': `url("${props.src}")` }} />;
};

const Gradient: Component = () => (
  <div class="g-backdrop-gradient">
    <span class="g-blob g-blob-a" />
    <span class="g-blob g-blob-b" />
    <span class="g-blob g-blob-c" />
    <span class="g-blob g-blob-d" />
  </div>
);

/** Fades out the startup cover (index.html #g-boot) once the app has drawn its first frames. */
function dismissBootCover() {
  const el = document.getElementById('g-boot');
  if (!el) { document.documentElement.classList.add('g-booted'); return; }
  requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(() => {
    el.classList.add('gb-out');
    window.setTimeout(() => { el.remove(); document.documentElement.classList.add('g-booted'); }, 800);
  }, 250)));
}

const Backdrop: Component = () => {
  useInterfaceLanguage();
  onMount(dismissBootCover);
  const video = useVideo();
  const [thumbCount, setThumbCount] = createSignal(0);
  const currentThumb = createMemo(() => {
    if (!video || video.state() === VideoState.Closed) return undefined;
    return bestThumb(video.video()?.thumbnails?.sources);
  });
  // The whole backdrop takes the video's colours only while the video fills the window; the mini player
  // gets its own glow around it instead (MiniGlow).
  const isMini = () => video?.state() === VideoState.Minimized;
  const videoThumb = createMemo(() => isMini() ? undefined : currentThumb());
  // Lets CSS react to the player (e.g. hide the pill while a video fills the window).
  createEffect(() => {
    const s = video?.state();
    document.documentElement.dataset.glassVideo =
      s === VideoState.Maximized || s === VideoState.Fullscreen ? 'max' : s === VideoState.Minimized ? 'mini' : 'none';
  });
  const wantsThumbs = () => glass.backdrop === 'thumbnails' || (glass.backdrop === 'video' && !videoThumb());

  return (
    // Original theme: no glass background at all (and no thumbnail mirroring work behind it).
    <Show when={glass.theme !== 'original'}>
    <div class="g-backdrop" aria-hidden="true">
      {/* Gradient sits underneath: shows on its own, or softly fills gaps between glows. */}
      <Switch>
        <Match when={glass.backdrop === 'video' && videoThumb()}>
          <div class="g-backdrop-video" style={{ 'background-image': `url("${videoThumb()}")` }} />
        </Match>
        <Match when={true}>
          <div classList={{ 'g-gradient-dim': wantsThumbs() && thumbCount() > 0 }}><Gradient /></div>
        </Match>
      </Switch>
      {wantsThumbs() && <ThumbMirror onCount={setThumbCount} />}
      <Show when={glass.backdrop === 'video' && isMini() && currentThumb()}>
        <MiniGlow src={currentThumb()!} />
      </Show>
      <div class="g-backdrop-shade" />
    </div>
    </Show>
  );
};

export default Backdrop;
