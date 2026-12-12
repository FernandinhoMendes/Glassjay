// Glass build: "Mark as watched" / "Mark as unwatched" for video menus.
// Watched = the video is in history at (nearly) its full length, which is how Grayjay itself
// decides a video was watched (see StateHistory.AddVideoMetadata). Unwatched = removed from history.
import { MenuItemButton } from '../components/menus/Overlays/SettingsMenu';
import { HistoryBackend } from '../backend/HistoryBackend';
import UIOverlay from '../state/UIOverlay';
import iconWatched from '../assets/icons/icon_checkmark.svg';
import iconUnwatched from '../assets/icons/icon_nav_history.svg';

export function isWatched(video: any): boolean {
  const m = video?.metadata;
  if (!m) return false;
  const pos = Number(m.position ?? 0), dur = Number(video?.duration ?? 0);
  if (pos <= 0) return false;
  if (m.watched === true) return true;
  return dur > 0 && pos > dur * 0.7;
}

/** Updates the card's own data so its progress bar reflects the change right away. */
function setLocal(video: any, watched: boolean) {
  video.metadata = { ...(video.metadata ?? {}), watched, position: watched ? Math.max(Number(video.duration ?? 0), 1) : 0 };
  window.dispatchEvent(new CustomEvent('glass-watched-changed', { detail: { url: video.url, watched } }));
}

export function watchedItem(video: any, before?: () => void): MenuItemButton[] {
  if (!video?.url) return [];
  if (isWatched(video))
    return [new MenuItemButton('Mark as unwatched', iconUnwatched, undefined, async () => {
      before?.();
      try { await HistoryBackend.removeHistory(video.url); setLocal(video, false); UIOverlay.toast('Marked as unwatched'); }
      catch { UIOverlay.toast("Couldn't change watched state"); }
    })];
  return [new MenuItemButton('Mark as watched', iconWatched, undefined, async () => {
    before?.();
    try { await HistoryBackend.markWatched(video); setLocal(video, true); UIOverlay.toast('Marked as watched'); }
    catch { UIOverlay.toast("Couldn't change watched state"); }
  })];
}
