// Glass build: "Autoplay next video" (Settings → Appearance → Video page).
// When a video ends with nothing queued, the video page asks here which recommended video to play.
// Videos played recently are skipped, so two videos that recommend each other don't loop forever.
import { ContentType } from '../backend/models/ContentType';

const recent: string[] = [];
const REMEMBER = 30;

function remember(url: string) {
  const i = recent.indexOf(url);
  if (i >= 0) recent.splice(i, 1);
  recent.push(url);
  if (recent.length > REMEMBER) recent.shift();
}

/** The first recommended video that isn't the current one and wasn't played recently. */
export function pickAutoplay<T extends { url?: string; contentType?: number }>(currentUrl: string | undefined, items: T[] | undefined): T | undefined {
  if (currentUrl) remember(currentUrl);
  const next = (items ?? []).find(x => !!x?.url && (x.contentType === undefined || x.contentType === ContentType.MEDIA) && !recent.includes(x.url));
  if (next?.url) remember(next.url);
  return next;
}
