// Glass skin settings. Lives entirely in the UI layer: saved through Grayjay's
// existing UI-persistence store (Settings/PersistGet|PersistSet, a file in the
// Grayjay data folder), applied as CSS variables / data attributes on <html>.
import { createStore } from 'solid-js/store';
import { createEffect, createRoot, createSignal, on } from 'solid-js';
import { SettingsBackend } from '../backend/SettingsBackend';
import { Backend } from '../backend/Backend';

export type Backdrop = 'thumbnails' | 'video' | 'gradient';
export type NavStyle = 'sidebar' | 'pill';
export type ThemeMode = 'system' | 'light' | 'dark' | 'amoled' | 'original';
export type LayoutMode = 'standard' | 'tv';
export type StartPage = 'home' | 'subscriptions' | 'playlists' | 'watchLater' | 'history';
export const START_PAGES: Record<StartPage, string> = {
  home: '/web/home', subscriptions: '/web/subscriptions', playlists: '/web/playlists', watchLater: '/web/watchLater', history: '/web/history',
};

/** How much bigger everything is in the TV layout. */
// CEF zoom LEVEL, not a factor: factor = 1.2^level (0 = 100%, 1.4 = about 129%).
export const TV_ZOOM = 1.4;

export interface GlassSettings {
  backdrop: Backdrop;
  nav: NavStyle;
  /** 0 = fully tinted, 100 = fully clear. */
  clarity: number;
  outlines: boolean;
  accent: string;
  theme: ThemeMode;
  /** Bending effect at glass edges (costs some GPU). */
  refraction: boolean;
  /** Live glow around the video player, sampled from the playing video. */
  ambient: boolean;
  /** 'tv': bigger, controller-friendly layout for watching from the couch. */
  layout: LayoutMode;
  /** Keep the full sidebar docked next to a playing video instead of hiding it. */
  keepSidebar: boolean;
  /** Browser-style video tabs (sidebar list, top-bar row with the pill, fullscreen panel). */
  tabs: boolean;
  /** Interface language (glass/i18n). */
  language: 'en' | 'pt-PT' | 'es';
  /** Video page: hide the recommendations list / the comments. */
  hideRecommendations: boolean;
  hideComments: boolean;
  /** Video page: when a video ends and nothing is queued, play the first recommended one. */
  autoplayNext: boolean;
  /** Home: show an empty page instead of the recommended videos. */
  hideHomeFeed: boolean;
  /** The page the app opens on. */
  startPage: StartPage;
  /** First-run language question has been answered. */
  languageAsked: boolean;
}

export const ACCENTS = ['#FF453A', '#FF9F0A', '#30D158', '#64D2FF', '#0A84FF', '#BF5AF2', '#FF375F', '#019BE7'];

const DEFAULTS: GlassSettings = {
  backdrop: 'gradient',
  nav: 'sidebar',
  clarity: 55,
  outlines: true,
  accent: '#019BE7',
  theme: 'dark',
  refraction: true,
  ambient: true,
  layout: 'standard',
  keepSidebar: false,
  tabs: true,
  language: 'en',
  hideRecommendations: false,
  hideComments: false,
  autoplayNext: false,
  hideHomeFeed: false,
  startPage: 'home',
  languageAsked: false,
};

const KEY = 'glassAppearance';

const [glass, setGlassStore] = createStore<GlassSettings>({ ...DEFAULTS });
export { glass };

let loaded = false;
const [loadedSignal, setLoadedSignal] = createSignal(false);
let saveTimer: number | undefined;
/** True once the saved settings have been read (or defaults were settled on). */
export const glassLoaded = loadedSignal;

export function setGlass<K extends keyof GlassSettings>(key: K, value: GlassSettings[K]) {
  setGlassStore(key, value as any);
}

export function resetGlass() {
  setGlassStore({ ...DEFAULTS });
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)');

function resolvedTheme(): 'light' | 'dark' {
  if (glass.theme === 'system') return systemDark?.matches === false ? 'light' : 'dark';
  return glass.theme === 'amoled' || glass.theme === 'original' ? 'dark' : glass.theme;
}

function sanitize(raw: any): Partial<GlassSettings> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Partial<GlassSettings> = {};
  if (['thumbnails', 'video', 'gradient'].includes(raw.backdrop)) out.backdrop = raw.backdrop;
  if (['sidebar', 'pill'].includes(raw.nav)) out.nav = raw.nav;
  if (typeof raw.clarity === 'number') out.clarity = Math.min(100, Math.max(0, raw.clarity));
  if (typeof raw.outlines === 'boolean') out.outlines = raw.outlines;
  if (typeof raw.accent === 'string' && /^#[0-9a-f]{6}$/i.test(raw.accent)) out.accent = raw.accent;
  if (['system', 'light', 'dark', 'amoled', 'original'].includes(raw.theme)) out.theme = raw.theme;
  if (typeof raw.refraction === 'boolean') out.refraction = raw.refraction;
  if (typeof raw.ambient === 'boolean') out.ambient = raw.ambient;
  if (['standard', 'tv'].includes(raw.layout)) out.layout = raw.layout;
  if (typeof raw.keepSidebar === 'boolean') out.keepSidebar = raw.keepSidebar;
  if (typeof raw.tabs === 'boolean') out.tabs = raw.tabs;
  if (['en', 'pt-PT', 'es'].includes(raw.language)) out.language = raw.language;
  if (typeof raw.hideRecommendations === 'boolean') out.hideRecommendations = raw.hideRecommendations;
  if (typeof raw.hideComments === 'boolean') out.hideComments = raw.hideComments;
  if (typeof raw.autoplayNext === 'boolean') out.autoplayNext = raw.autoplayNext;
  if (typeof raw.hideHomeFeed === 'boolean') out.hideHomeFeed = raw.hideHomeFeed;
  if (typeof raw.startPage === 'string' && raw.startPage in START_PAGES) out.startPage = raw.startPage;
  if (typeof raw.languageAsked === 'boolean') out.languageAsked = raw.languageAsked;
  return out;
}

/** Apply settings to CSS now, load the saved ones, then keep both in sync. */
export function startGlass() {
  createRoot(() => {
    createEffect(() => {
      const root = document.documentElement;
      const clarity = Math.min(100, Math.max(0, glass.clarity)) / 100;
      const [ar, ag, ab] = hexToRgb(glass.accent);
      // Tinted end: dense, frosted surface. Clear end: thin and see-through.
      root.style.setProperty('--g-fill-alpha', (0.78 - clarity * 0.58).toFixed(3));
      root.style.setProperty('--g-blur', `${Math.round(34 - clarity * 18)}px`);
      root.style.setProperty('--g-saturate', `${(1.5 + clarity * 0.5).toFixed(2)}`);
      root.style.setProperty('--g-accent', glass.accent);
      root.style.setProperty('--g-accent-rgb', `${ar}, ${ag}, ${ab}`);
    });
    // Kept apart from the slider values above, so dragging a slider doesn't redo these on every step.
    createEffect(() => {
      const root = document.documentElement;
      root.dataset.glassNav = glass.nav;
      root.dataset.glassBackdrop = glass.backdrop;
      root.dataset.glassOutlines = glass.outlines ? 'on' : 'off';
      root.dataset.glassRefraction = glass.refraction ? 'on' : 'off';
      root.dataset.glassTheme = resolvedTheme();
      root.dataset.glassAmoled = glass.theme === 'amoled' ? 'on' : 'off';
      // 'original': Grayjay's own look (glass restyles switched off, see vite.config.ts), new features kept.
      root.dataset.glassOriginal = glass.theme === 'original' ? 'on' : 'off';
      try { localStorage.setItem('g-amoled', glass.theme === 'amoled' || glass.theme === 'original' ? '1' : '0'); } catch {} // read by the boot splash in index.html
      root.dataset.glassLayout = glass.layout;
      root.dataset.glassKeepSidebar = glass.keepSidebar && glass.nav === 'sidebar' ? 'on' : 'off';
    });

    // TV layout: real page zoom through Grayjay's window, once the saved value is known.
    // The normal layout is level 0 (100%), set at every start too: the engine remembers the last
    // zoom per site, and this used to send 1 (= 120%) when leaving TV, which then stuck.
    createEffect(on(() => [glass.layout, loadedSignal()] as const, ([layout, ready]) => {
      if (!ready) return;
      const tv = layout === 'tv';
      Backend.GET('/window/SetZoom?zoom=' + (tv ? TV_ZOOM : 0)).catch(e => console.error('Glass: zoom failed', e));
    }));

    // Save (debounced, so dragging the slider is one write) once the saved values are in.
    createEffect(on(() => JSON.stringify(glass), (json) => {
      if (!loaded) return;
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => {
        SettingsBackend.persistSet(KEY, JSON.parse(json)).catch(e => console.error('Glass: save failed', e));
      }, 400);
    }, { defer: true }));

    systemDark?.addEventListener?.('change', () => {
      if (glass.theme === 'system') document.documentElement.dataset.glassTheme = resolvedTheme();
    });
  });

  // The backend may not accept calls yet when the UI first starts: retry for a bit.
  const tryLoad = (attempt: number) => {
    // Grayjay's persistGet() helper JSON.parses an already-parsed body, which only works
    // for plain numbers/booleans, so read the endpoint directly.
    Backend.GET('/settings/PersistGet?key=' + KEY)
      .then((body: any) => {
        const saved = typeof body === 'string' ? JSON.parse(body) : body;
        const clean = sanitize(saved);
        // Someone with saved appearance settings has used the app before: don't ask the language.
        if (clean.languageAsked === undefined && Object.keys(clean).length > 0) clean.languageAsked = true;
        setGlassStore({ ...DEFAULTS, ...clean });
        loaded = true; setLoadedSignal(true);
      })
      .catch((e) => {
        if (attempt < 30) window.setTimeout(() => tryLoad(attempt + 1), 400);
        else { console.error('Glass: load failed, using defaults', e); loaded = true; setLoadedSignal(true); }
      });
  };
  tryLoad(0);
}
