// Browser-style vertical tabs for the sidebar (see tabs.ts). Click plays a tab, the x or a
// middle-click closes it, drag reorders; videos dragged in from the grid become tabs.
// Right-click (or the controller's options button in TV mode) opens a menu to play or close a tab;
// that's the only way to close one in the collapsed sidebar, which shows thumbnails only.
import { Component, For, Show, batch, createMemo, createSignal, createEffect, on, onCleanup } from 'solid-js';
import { tabs, tabUrl, closeTab, moveTab, openInTab, lastAdded } from './tabs';
import { useVideo, VideoState } from '../contexts/VideoProvider';
import { smoothWheel } from './smoothWheel';
import { IPlatformVideo } from '../backend/models/content/IPlatformVideo';
import SettingsMenu, { Menu, MenuItemButton } from '../components/menus/Overlays/SettingsMenu';
import Anchor, { AnchorStyle } from '../utility/Anchor';
import { InputSource } from '../nav';
import { focusable } from '../focusable'; void focusable;
import { Portal } from 'solid-js/web';
import iconClose from '../assets/icons/icon24_close.svg';
import iconPlay from '../assets/icons/icon24_play.svg';

const TAB_TYPE = 'application/x-glass-tab';
const VIDEO_TYPE = 'application/x-glass-video';

function thumbOf(v: IPlatformVideo): string | undefined {
  const s = v?.thumbnails?.sources;
  if (!s?.length) return undefined;
  // Smallest source that is still sharp at tab size.
  const ok = s.find((x: any) => (x?.quality ?? 0) >= 240) ?? s[s.length - 1];
  return ok?.url?.replace('u0026', '&');
}

const SideBarTabs: Component<{ compact?: boolean; row?: boolean; focusGroup?: string; focusBase?: number }> = (props) => {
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

  // Tab menu (right-click / controller options).
  const [menuTab, setMenuTab] = createSignal<IPlatformVideo>();
  const [menuShow, setMenuShow] = createSignal(false);
  const [menuSource, setMenuSource] = createSignal<InputSource>();
  const menuAnchor = new Anchor(null, menuShow, props.row ? AnchorStyle.BottomRight : AnchorStyle.BottomLeft);
  const play = (t: IPlatformVideo) => video?.actions.openVideo(t, undefined, video?.state() === VideoState.Fullscreen ? VideoState.Fullscreen : undefined);
  const openMenu = (el: HTMLElement, t: IPlatformVideo, source: InputSource) => {
    menuAnchor.setElement(el);
    batch(() => { setMenuTab(t); setMenuSource(source); setMenuShow(true); });
  };
  const menu = createMemo<Menu>(() => {
    const t = menuTab();
    if (!t) return { title: '', items: [] } as Menu;
    const url = tabUrl(t);
    const others = tabs().filter(x => tabUrl(x) !== url);
    return {
      title: '',
      items: [
        new MenuItemButton('Play', iconPlay, undefined, () => play(t)),
        new MenuItemButton('Close tab', iconClose, undefined, () => closeTab(url)),
        ...(others.length ? [new MenuItemButton('Close other tabs', iconClose, undefined, () => others.forEach(x => closeTab(tabUrl(x))))] : []),
      ],
    } as Menu;
  });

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
    <div class="g-tabs" classList={{ 'g-tabs-compact': !!props.compact, 'g-tabs-row': !!props.row }} ref={(el) => { listRef = el; smoothWheel(el, { axis: props.row ? 'x' : 'y' }); }}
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
              onClick={() => play(t)}
              onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); openMenu(e.currentTarget as HTMLElement, t, 'pointer' as InputSource); }}
              use:focusable={{
                groupId: props.focusGroup ?? 'glass-tabs',
                groupType: props.row ? 'horizontal' : 'vertical',
                groupIndices: [(props.focusBase ?? 0) + i()],
                groupRememberLast: true,
                ...(props.focusGroup === 'sidebar' ? { navAnchor: { x: 'left', y: 'center' }, groupEscapeDirs: ['right'], groupEscapeTo: { right: ['sources'] }, groupExitDirs: ['right'] } : {}),
                onPress: () => play(t),
                onPressLabel: 'Play',
                onOptions: (el: HTMLElement, source: InputSource) => openMenu(el, t, source),
                onOptionsLabel: 'Close or play',
              }}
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
      {/* Rendered at page level: the tab lists scroll and clip, and the menu is placed in page coordinates. */}
      <Portal><SettingsMenu menu={menu()} show={menuShow()} onHide={() => batch(() => { setMenuShow(false); setMenuTab(undefined); })} anchor={menuAnchor} inputSource={menuSource()} /></Portal>
    </div>
  );
};

export default SideBarTabs;
