// Glass build: sleep timer, set from the player's ⋯/cog menu.
// When it runs out the sound fades out over a few seconds, then the video pauses
// (and the volume goes back to what it was, so the next play isn't silent).
import { createSignal } from 'solid-js';
import type { VideoPlayerViewHandle } from '../components/player/VideoPlayerView';

type SleepState =
  | { kind: 'off' }
  | { kind: 'time'; endsAt: number }
  | { kind: 'endOfVideo' };

const FADE_SECONDS = 5;

const [state$, setState] = createSignal<SleepState>({ kind: 'off' });
const [now$, setNow] = createSignal(Date.now());
const [fading$, setFading] = createSignal(false);
export { state$ as sleepState$, fading$ as sleepFading$ };

let getPlayer: () => VideoPlayerViewHandle | undefined = () => undefined;
/** The video page tells the timer which player to act on. */
export function setSleepPlayer(get: () => VideoPlayerViewHandle | undefined) { getPlayer = get; }

let ticker: number | undefined;
let fadeTimer: number | undefined;
let fadeFrom = 1;

function stopFade(restore: boolean) {
  if (fadeTimer !== undefined) { window.clearInterval(fadeTimer); fadeTimer = undefined; }
  if (restore && fading$()) getPlayer()?.setVolume?.(fadeFrom);
  setFading(false);
}

function finish() {
  stopTicker();
  setState({ kind: 'off' });
  const p = getPlayer();
  if (!p || p.isPaused?.()) return;
  fadeFrom = p.getVolume?.() ?? 1;
  setFading(true);
  const started = Date.now();
  fadeTimer = window.setInterval(() => {
    const k = Math.min(1, (Date.now() - started) / (FADE_SECONDS * 1000));
    const player = getPlayer();
    player?.setVolume?.(fadeFrom * (1 - k));
    if (k >= 1) {
      player?.pause?.();
      window.clearInterval(fadeTimer); fadeTimer = undefined;
      // Put the volume back once paused so the next play has sound.
      window.setTimeout(() => { getPlayer()?.setVolume?.(fadeFrom); setFading(false); }, 250);
    }
  }, 100);
}

function tick() {
  setNow(Date.now());
  const s = state$();
  if (s.kind === 'time') {
    if (Date.now() >= s.endsAt - FADE_SECONDS * 1000) finish();
  } else if (s.kind === 'endOfVideo') {
    const p = getPlayer();
    const left = p?.getRemaining?.();
    if (p && !p.isPaused?.() && left !== undefined && left <= FADE_SECONDS + 0.3) finish();
  }
}

function startTicker() {
  stopTicker();
  ticker = window.setInterval(tick, 250);
}
function stopTicker() {
  if (ticker !== undefined) { window.clearInterval(ticker); ticker = undefined; }
}

export function startSleepMinutes(minutes: number) {
  if (!(minutes > 0)) return;
  stopFade(true);
  setState({ kind: 'time', endsAt: Date.now() + minutes * 60_000 });
  setNow(Date.now());
  startTicker();
}

export function startSleepEndOfVideo() {
  stopFade(true);
  setState({ kind: 'endOfVideo' });
  startTicker();
}

export function cancelSleep() {
  stopTicker();
  stopFade(true);
  setState({ kind: 'off' });
}

/** "12:34" left, "End of video", or undefined when off. */
export function sleepLabel(): string | undefined {
  const s = state$();
  if (s.kind === 'off') return fading$() ? '0:00' : undefined;
  if (s.kind === 'endOfVideo') return 'End of video';
  const secs = Math.max(0, Math.round((s.endsAt - now$()) / 1000));
  const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), sec = secs % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return (h > 0 ? h + ':' : '') + mm + ':' + String(sec).padStart(2, '0');
}

