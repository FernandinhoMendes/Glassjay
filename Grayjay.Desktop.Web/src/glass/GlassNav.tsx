// Floating glass pill navigation (bottom of the window). Shown when the
// "Navigation" appearance setting is "Floating pill"; the sidebar hides then.
import { Component, For, Show, createMemo, createSignal, onMount, onCleanup } from 'solid-js';
import { useLocation, useNavigate } from '@solidjs/router';
import { glass } from './settings';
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
const SETTINGS: Item = { name: 'Settings', icon: settings, action: () => UIOverlay.overlaySettings() };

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
  const go = (it: Item) => {
    if (it.action) return it.action();
    if (!it.path) return;
    // Like the sidebar: leaving a maximized video minimizes it.
    if (video?.state() === VideoState.Maximized) video.actions.setState(VideoState.Minimized);
    navigate(it.path);
  };

  return (
    <Show when={glass.nav === 'pill' && video?.state() !== VideoState.Fullscreen}>
      <nav class="g-pill" classList={{ "g-pill-away": overlayOpen() }} aria-label="Navigation">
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
