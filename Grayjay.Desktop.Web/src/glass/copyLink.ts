// Glass build: "Copy link" for video option menus. Copies the video's own page URL (as the
// source gives it) and shows a short toast.
import { MenuItemButton } from '../components/menus/Overlays/SettingsMenu';
import UIOverlay from '../state/UIOverlay';
import iconLink from '../assets/icons/icon_link.svg';

export async function copyLink(url?: string) {
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    UIOverlay.toast('Link copied');
  } catch {
    UIOverlay.toast("Couldn't copy the link");
  }
}

/** Spread into a menu's items: [] when there's no link to copy. */
export function copyLinkItem(url?: string | null, before?: () => void): MenuItemButton[] {
  if (!url || !/^https?:\/\//i.test(url)) return [];
  return [new MenuItemButton('Copy link', iconLink, undefined, () => { before?.(); copyLink(url); })];
}
