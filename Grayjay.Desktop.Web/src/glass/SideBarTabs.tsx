// Browser-style vertical tabs for the sidebar (see tabs.ts). Click plays a tab, the x or a
// middle-click closes it, drag reorders; videos dragged in from the grid become tabs.
import { Component, For, Show, createSignal, createEffect, on, onCleanup } from 'solid-js';
import { tabs, tabUrl, closeTab, moveTab, openInTab, lastAdded } from './tabs';
import { useVideo, VideoState } from '../contexts/VideoProvider';
import { IPlatformVideo } from '../backend/models/content/IPlatformVideo';

const TAB_TYPE = 'application/x-glass-tab';
const VIDEO_TYPE = 'application/x-glass-video';

function thumbOf(v: IPlatformVideo): string | undefined {
  const s = v?.thumbnails?.sources;
  if (!s?.length) return undefined;
  // Smallest source that is still sharp at tab size.
  const ok = s.find((x: any) => (x?.quality ?? 0) >= 240) ?? s[s.length - 1];
  return ok?.url?.replace('u0026', '&');
}

const SideBarTabs: Component<{ compact?: boolean; row?: boolean }> = (props) => {
  const video = useVideo();
  const [dropAt, setDropAt] = createSignal<number | undefined>();
  const [flash, setFlash] = createSignal<string | undefined>();
  let flashTimer: number | undefined;
  let listRef: HTMLDivElement | undefined;

  createEffect(on(lastAdded, (a) => {
    if (!a) return;
    setFlash(a.url);
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => setFlash(undefined), 1200);
    // Bring the new or existing tab into view.
    queueMicrotask(() => listRef?.querySelector(`[data-tab-url="${CSS.escape(a.url)}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }));
  }, { defer: true }));
  onCleanup(() => window.clearTimeout(flashTimer));

  // Row mode: the wheel eases the row towards a target instead of jumping per notch;
  // notches that come in while it is moving add to the same target.
  let glideTarget = 0, glideFrame = 0;
  // The element that actually scrolls: the list itself, or (vertical) the nearest scrolling parent.
  const scroller = (): HTMLElement | undefined => {
    if (props.row) return listRef;
    let el: HTMLElement | null | undefined = listRef;
    for (let i = 0; el && i < 4; i++, el = el.parentElement) {
      const oy = getComputedStyle(el).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) return el;
    }
    return undefined;
  };
  const glide = (delta: number) => {
    const el = scroller(); if (!el) return;
    const max = props.row ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
    const pos = () => (props.row ? el.scrollLeft : el.scrollTop);
    const setPos = (v: number) => { if (props.row) el.scrollLeft = v; else el.scrollTop = v; };
    if (!glideFrame) glideTarget = pos();
    glideTarget = Math.max(0, Math.min(max, glideTarget + delta * (props.row ? 1.2 : 0.55)));
    if (glideFrame) return;
    const step = () => {
      const d = glideTarget - pos();
      if (Math.abs(d) < 0.5) { setPos(glideTarget); glideFrame = 0; return; }
      const before = pos();
      setPos(before + d * (props.row ? 0.18 : 0.14));
      if (pos() === before) { setPos(glideTarget); glideFrame = 0; return; }
      glideFrame = requestAnimationFrame(step);
    };
    glideFrame = requestAnimationFrame(step);
  };
  onCleanup(() => cancelAnimationFrame(glideFrame));
  const activeUrl = () => (video?.state() !== VideoState.Closed ? tabUrl(video?.video()) : undefined);

  const indexFromEvent = (e: DragEvent, i: number) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (props.row) return e.clientX < r.left + r.width / 2 ? i : i + 1;
    return e.clientY < r.top + r.height / 2 ? i : i + 1;
  };
  const accepts = (e: DragEvent) => !!e.dataTransfer && [TAB_TYPE, VIDEO_TYPE].some(t => e.dataTransfer!.types.includes(t));

  const onDrop = (e: DragEvent, at: number) => {
    e.preventDefault();
    setDropAt(undefined);
    const dt = e.dataTransfer; if (!dt) return;
    const from = dt.getData(TAB_TYPE);
    if (from !== '') { moveTab(parseInt(from), at); return; }
    const raw = dt.getData(VIDEO_TYPE);
    if (raw) {
      try {
        const v = JSON.parse(raw) as IPlatformVideo;
        const before = tabs().length;
        openInTab(v);
        const idx = tabs().findIndex(t => tabUrl(t) === tabUrl(v));
        if (tabs().length > before && idx >= 0) moveTab(idx, at);
      } catch { }
    }
  };

  return (
    <div class="g-tabs" classList={{ 'g-tabs-compact': !!props.compact, 'g-tabs-row': !!props.row }} ref={listRef}
      onWheel={(e) => { if (listRef && scroller() && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); glide(e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY); } }}
      onDragOver={(e) => { if (accepts(e)) { e.preventDefault(); if (!tabs().length) setDropAt(0); } }}
      onDragLeave={(e) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setDropAt(undefined); }}
      onDrop={(e) => onDrop(e, tabs().length)}>
      <Show when={tabs().length} fallback={
        <Show when={!props.compact}>
          <div class="g-tabs-empty" classList={{ 'g-tabs-drop': dropAt() !== undefined }}>
            {props.row ? 'Tabs: middle-click a video or drag one here' : 'No tabs yet. Middle-click a video, drag one here, or use ⋯ → Open in new tab.'}
          </div>
        </Show>
      }>
        <For each={tabs()}>
          {(t, i) => (
            <div class="g-tab" data-tab-url={tabUrl(t)} title={(t.name ?? '') + (t.author?.name ? '\n' + t.author.name : '')}
              classList={{
                'g-tab-active': activeUrl() === tabUrl(t),
                'g-tab-flash': flash() === tabUrl(t),
                'g-tab-drop-before': dropAt() === i(),
                'g-tab-drop-after': dropAt() === tabs().length && i() === tabs().length - 1,
              }}
              draggable={true}
              onDragStart={(e) => { e.dataTransfer?.setData(TAB_TYPE, String(i())); e.dataTransfer!.effectAllowed = 'move'; }}
              onDragOver={(e) => { if (accepts(e)) { e.preventDefault(); e.stopPropagation(); setDropAt(indexFromEvent(e, i())); } }}
              onDrop={(e) => { e.stopPropagation(); onDrop(e, indexFromEvent(e, i())); }}
              onDragEnd={() => setDropAt(undefined)}
              onClick={() => video?.actions.openVideo(t, undefined, video?.state() === VideoState.Fullscreen ? VideoState.Fullscreen : undefined)}
              onMouseDown={(e) => { if (e.button === 1) e.preventDefault(); }}
              onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); closeTab(tabUrl(t)); } }}>
              <div class="g-tab-thumb">
                <Show when={thumbOf(t)}><img src={thumbOf(t)} referrerPolicy="no-referrer" alt="" draggable={false} /></Show>
              </div>
              <Show when={!props.compact}>
                <div class="g-tab-text">
                  <div class="g-tab-title">{t.name}</div>
                  <div class="g-tab-sub">{t.author?.name}</div>
                </div>
                <div class="g-tab-close" role="button" title="Close tab"
                  onClick={(e) => { e.stopPropagation(); closeTab(tabUrl(t)); }}>
                  <svg viewBox="0 0 24 24" width="14" height="14"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
                </div>
              </Show>
            </div>
          )}
        </For>
      </Show>
    </div>
  );
};

export default SideBarTabs;
