// Floating glass pill navigation (bottom of the window). Shown when the
// "Navigation" appearance setting is "Floating pill"; the sidebar hides then.
import { Component, For, Show, createMemo, createSignal, createEffect, on, onMount, onCleanup } from 'solid-js';
import { useLocation, useNavigate } from '@solidjs/router';
import { START_PAGES, glass, glassLoaded } from './settings';
import { useVideo, VideoState } from '../contexts/VideoProvider';
import UIOverlay from '../state/UIOverlay';
import { focusable } from '../focusable'; void focusable;

import home from '../assets/icons/icon_nav_home.svg';
import subscriptions from '../assets/icons/icon_nav_subscriptions.svg';
import creators from '../assets/icons/icon_nav_creators.svg';
import playlists from '../assets/icons/icon_nav_playlists.svg';
import watchLater from '../assets/icons/icon24_watch_later.svg';
import downloads from '../assets/icons/icon24_download.svg';
import history from '../assets/icons/icon_nav_history.svg';
import sources from '../assets/icons/ic_circles.svg';
import settings from './icon_settings.svg';
import buy from '../assets/icons/ic_buy.svg';

interface Item { name: string; icon: string; path?: string; action?: () => void; match?: string[] }

const ITEMS: Item[] = [
  { name: 'Home', icon: home, path: '/web/home', match: ['/web/home', '/web/index.html', '/web', '/web/'] },
  { name: 'Subscriptions', icon: subscriptions, path: '/web/subscriptions' },
  { name: 'Creators', icon: creators, path: '/web/creators' },
  { name: 'Playlists', icon: playlists, path: '/web/playlists' },
  { name: 'Watch Later', icon: watchLater, path: '/web/watchLater' },
  { name: 'Downloads', icon: downloads, path: '/web/downloads' },
  { name: 'History', icon: history, path: '/web/history' },
  { name: 'Sources', icon: sources, path: '/web/sources' },
];
let startPageDone = false;
const SETTINGS: Item ={ name: 'Settings', icon: settings, action: () => UIOverlay.overlaySettings() };

const GlassNav: Component = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const video = useVideo();
  // Buy Grayjay sits in the top bar in this mode (NavigationBar); Settings is always last.
  const items = createMemo(() => [...ITEMS, SETTINGS]);
  // Step aside while a dialog (or the casting panel) is open, so the pill never covers its buttons.
  // Watched with two small MutationObservers instead of a page-wide CSS :has() rule, which made the
  // browser re-check the whole page on every background update (lag).
  const [overlayOpen, setOverlayOpen] = createSignal(false);
  onMount(() => {
    const rc = document.querySelector('.root-container');
    if (!rc) return;
    let ovObs: MutationObserver | undefined;
    let watched: Element | null = null;
    const check = () => {
      const ov = rc.querySelector(':scope > [class*="_root_"]') as HTMLElement | null;
      if (ov !== watched) {
        ovObs?.disconnect();
        watched = ov;
        if (ov) { ovObs = new MutationObserver(check); ovObs.observe(ov, { attributes: true, attributeFilter: ['style'], childList: true }); }
      }
      const open = !!ov && ov.style.display !== 'none' && ov.childElementCount > 0;
      const casting = !!rc.querySelector(':scope [class*="_containerCastingBackground_"]');
      setOverlayOpen(open || casting);
    };
    const rcObs = new MutationObserver(check);
    rcObs.observe(rc, { childList: true });
    check();
    onCleanup(() => { rcObs.disconnect(); ovObs?.disconnect(); });
  });
  const selected = (it: Item) => !!it.path && (it.match ?? [it.path]).includes(location.pathname);

  // Start page (Settings → Appearance): once per launch, if the app is still on Home when the saved setting arrives.
  createEffect(() => {
    if (startPageDone || !glassLoaded()) return;
    startPageDone = true;
    if (glass.startPage !== 'home' && ITEMS[0].match!.includes(location.pathname)) navigate(START_PAGES[glass.startPage], { replace: true });
  });

  // Gliding highlight: one glass capsule behind the items that slides to the current one.
  let navRef: HTMLElement | undefined;
  const [glider, setGlider] = createSignal<{ x: number; w: number; h: number; y: number } | undefined>();
  const placeGlider = () => {
    const on = navRef?.querySelector('.g-pill-item-on') as HTMLElement | null;
    const next = on ? { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight } : undefined;
    const prev = glider();
    // Moving to another item: replay the squash-and-settle on the lens.
    if (prev && next && Math.abs(prev.x - next.x) > 2) {
      const g = navRef?.querySelector('.g-pill-glider');
      g?.classList.remove('g-pill-glider-move'); void (g as HTMLElement | null)?.offsetWidth; g?.classList.add('g-pill-glider-move');
    }
    setGlider(next);
  };
  createEffect(on(() => [location.pathname, glass.nav, glass.layout], () => requestAnimationFrame(placeGlider)));
  onMount(() => {
    const ro = new ResizeObserver(() => placeGlider());
    const attach = () => { if (navRef) ro.observe(navRef); };
    attach();
    const t = window.setInterval(() => { if (navRef) { attach(); window.clearInterval(t); } }, 300);
    onCleanup(() => { ro.disconnect(); window.clearInterval(t); });
  });

  // Page change: the new page slides in from the side you moved towards along the nav
  // (or rises in, for pages that aren't in it), with a short fade.
  let prevIdx = -1;
  createEffect(on(() => location.pathname, () => {
    const idx = items().findIndex(selected);
    const rc = document.querySelector('.root-content') as HTMLElement | null;
    if (rc) {
      const dir = idx >= 0 && prevIdx >= 0 && idx !== prevIdx ? (idx > prevIdx ? 'r' : 'l') : 'u';
      rc.classList.remove('g-page-in-l', 'g-page-in-r', 'g-page-in-u');
      void rc.offsetWidth;
      rc.classList.add('g-page-in-' + dir);
    }
    if (idx >= 0) prevIdx = idx;
  }, { defer: true }));
  const go = (it: Item) => {
    if (it.action) return it.action();
    if (!it.path) return;
    // Like the sidebar: leaving a maximized video minimizes it.
    if (video?.state() === VideoState.Maximized) video.actions.setState(VideoState.Minimized);
    navigate(it.path);
  };

  return (
    <Show when={glass.nav === 'pill' && video?.state() !== VideoState.Fullscreen}>
      <nav class="g-pill g-pill-glide" ref={navRef} classList={{ "g-pill-away": overlayOpen() }} aria-label="Navigation">
        <span class="g-pill-glider" aria-hidden="true" classList={{ 'g-pill-glider-off': !glider() }}
          style={glider() ? { transform: `translate(${glider()!.x}px, ${glider()!.y}px)`, width: `${glider()!.w}px`, height: `${glider()!.h}px` } : undefined} />
        <For each={items()}>{(it, i) => (
          // Keyboard / controller: the pill is the "sidebar" group (the sidebar itself is hidden in
          // this mode), so going left off a page's edge lands here, as it did on the sidebar.
          // Left/right move along the pill; up goes back to the page.
          <button class="g-pill-item" classList={{ 'g-pill-item-on': selected(it) }} onClick={() => go(it)} title={it.name} use:focusable={{
            onPress: () => go(it),
            groupId: 'sidebar',
            groupType: 'horizontal',
            groupIndices: [i()],
            groupRememberLast: true,
            groupEscapeDirs: ['up'],
            groupExitDirs: ['up'],
            navAnchor: { x: 'center', y: 'top' },
          }}>
            <span class="g-icon-wrap" style={it.icon !== buy ? { "--gi-url": `url("${it.icon}")` } : undefined}>
              {/* The Buy icon keeps its own colours, as in the sidebar. */}
              <Show when={it.icon !== buy} fallback={<img class="g-pill-img" src={it.icon} alt="" />}>
                <i class="g-pill-icon" style={{ '-webkit-mask-image': `url("${it.icon}")`, 'mask-image': `url("${it.icon}")` }} />
              </Show>
            </span>
            <span>{it.name}</span>
          </button>
        )}</For>
      </nav>
    </Show>
  );
};

export default GlassNav;
