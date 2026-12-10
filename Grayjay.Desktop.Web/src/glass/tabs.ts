// Glass "tabs": a browser-style list of videos kept in the sidebar, separate from Watch Later.
// Saved in Grayjay's UI-persistence store (same place as the glass Appearance settings),
// so tabs survive restarts. Not synced to other devices.
import { createSignal } from 'solid-js';
import { Backend } from '../backend/Backend';
import { SettingsBackend } from '../backend/SettingsBackend';
import { IPlatformVideo } from '../backend/models/content/IPlatformVideo';
import { glass } from './settings';

const KEY = 'glassTabs';

const [tabs, setTabsSignal] = createSignal<IPlatformVideo[]>([]);
const [lastAdded, setLastAdded] = createSignal<{ url: string; at: number } | undefined>();
export { tabs, lastAdded };

export const tabUrl = (v: IPlatformVideo | undefined) => v?.backendUrl ?? v?.url;

let loaded = false;
let saveTimer: number | undefined;
function setTabs(list: IPlatformVideo[]) {
  setTabsSignal(list);
  if (!loaded) return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    SettingsBackend.persistSet(KEY, list).catch(e => console.error('Glass tabs: save failed', e));
  }, 300);
}

// Keep only what a tab needs, so the saved list stays small.
function slim(v: IPlatformVideo): IPlatformVideo {
  const { id, name, url, backendUrl, thumbnails, author, duration, datetime, contentType, isLive, viewCount } = v as any;
  return { id, name, url, backendUrl, thumbnails, author, duration, datetime, contentType, isLive, viewCount } as any;
}

/** The Appearance setting "Tabs": when off, nothing shows tabs or adds to them (saved tabs are kept). */
export const tabsEnabled = () => glass.tabs;

export function openInTab(v: IPlatformVideo | undefined) {
  const url = tabUrl(v);
  if (!v || !url || !glass.tabs) return;
  if (!tabs().some(t => tabUrl(t) === url)) setTabs([...tabs(), slim(v)]);
  setLastAdded({ url, at: Date.now() });
}

export function closeTab(url: string | undefined) {
  setTabs(tabs().filter(t => tabUrl(t) !== url));
}

export function moveTab(from: number, to: number) {
  const list = [...tabs()];
  if (from < 0 || from >= list.length || to < 0 || to > list.length || from === to) return;
  const [item] = list.splice(from, 1);
  list.splice(to > from ? to - 1 : to, 0, item);
  setTabs(list);
}

export function closeAllTabs() { setTabs([]); }

// The backend may not accept calls yet when the UI first starts: retry for a bit.
function tryLoad(attempt: number) {
  Backend.GET('/settings/PersistGet?key=' + KEY)
    .then((body: any) => {
      let saved: any = body;
      try { if (typeof body === 'string') saved = body ? JSON.parse(body) : []; } catch { saved = []; }
      if (Array.isArray(saved)) {
        // Anything opened before the saved list arrived goes after it.
        const extra = tabs().filter(t => !saved.some((s: any) => tabUrl(s) === tabUrl(t)));
        setTabsSignal([...saved, ...extra]);
      }
      loaded = true;
      if (tabs().length !== (Array.isArray(saved) ? saved.length : 0)) setTabs(tabs());
    })
    .catch((e) => {
      if (attempt < 30) window.setTimeout(() => tryLoad(attempt + 1), 400);
      else { console.error('Glass tabs: load failed', e); loaded = true; }
    });
}
tryLoad(0);
