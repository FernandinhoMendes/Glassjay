// Glass build: friendlier audio-source labels for the player's "Audio sources" menu.
// Turns "VisionOS mp4a.40.2 (130801)" into "★ Best · AAC · 131 kbps · High" and
// lets the menu list the best-sounding source first.

type AudioSourceLike = { name?: string; bitrate?: number; language?: string; codec?: string; container?: string; original?: boolean };

function codecOf(s: AudioSourceLike): { label: string; efficiency: number } {
  const text = `${s.codec ?? ''} ${s.container ?? ''} ${s.name ?? ''}`.toLowerCase();
  if (text.includes('opus')) return { label: 'Opus', efficiency: 1.25 };      // sounds better than AAC at the same bitrate
  if (text.includes('mp4a.40.5') || text.includes('mp4a.40.29')) return { label: 'AAC (low-bandwidth)', efficiency: 0.8 };
  if (text.includes('mp4a') || text.includes('aac')) return { label: 'AAC', efficiency: 1 };
  if (text.includes('vorbis')) return { label: 'Vorbis', efficiency: 1.1 };
  if (text.includes('flac')) return { label: 'FLAC (lossless)', efficiency: 4 };
  if (text.includes('mp3') || text.includes('mpeg')) return { label: 'MP3', efficiency: 0.85 };
  return { label: '', efficiency: 1 };
}

const isNormalized = (s: AudioSourceLike) => /normali[sz]ed/i.test(s.name ?? '');

/** How good it should sound: bitrate weighted by how efficient the codec is. */
export function audioQualityScore(s: AudioSourceLike): number {
  return (s.bitrate ?? 0) * codecOf(s).efficiency;
}

function tier(score: number): string {
  if (score >= 120000) return 'High';
  if (score >= 70000) return 'Medium';
  return 'Low';
}

/** Best first. Same quality: the original volume before the "normalized" copy. */
export function sortAudioByQuality<T extends AudioSourceLike>(list: T[]): T[] {
  return [...list].sort((a, b) => audioQualityScore(b) - audioQualityScore(a) || Number(isNormalized(a)) - Number(isNormalized(b)));
}

/**
 * Index (in the original list) of the track a download should default to: the best-sounding one
 * that is not a "normalized volume" copy, preferring the video's original language over dubs.
 * Falls back to the best overall, then 0.
 */
export function bestDefaultAudioIndex(list?: AudioSourceLike[] | null): number {
  if (!list || list.length === 0) return -1;
  const rows = list.map((s, i) => ({ s, i }));
  const hasOriginal = list.some(x => x.original === true);
  const pick = (rs: { s: AudioSourceLike; i: number }[]) =>
    rs.sort((a, b) => audioQualityScore(b.s) - audioQualityScore(a.s))[0]?.i;
  return pick(rows.filter(r => !isNormalized(r.s) && (!hasOriginal || r.s.original === true)))
    ?? pick(rows.filter(r => !isNormalized(r.s)))
    ?? pick(rows)
    ?? 0;
}

export function friendlyAudioName(s: AudioSourceLike, all?: AudioSourceLike[]): string {
  const { label } = codecOf(s);
  const kbps = s.bitrate ? `${Math.round(s.bitrate / 1000)} kbps` : '';
  const score = audioQualityScore(s);
  const parts = [label, kbps, s.bitrate ? tier(score) : '', isNormalized(s) ? 'Normalized volume' : '',
    s.language && s.language !== 'Unknown' ? s.language : ''].filter(Boolean);
  if (!label && !kbps) return s.name ?? 'Audio';
  const best = all && all.length > 1 && sortAudioByQuality(all)[0] === s;
  return (best ? '★ Best · ' : '') + parts.join(' · ');
}

let displayNames: Intl.DisplayNames | undefined;
/** "es-US" -> "Spanish (United States)"; falls back to the code itself. */
export function languageName(code?: string): string {
  if (!code || code === 'Unknown') return 'Unknown language';
  try {
    displayNames ??= new Intl.DisplayNames(['en'], { type: 'language' });
    return displayNames.of(code) ?? code;
  } catch { return code; }
}

/**
 * Splits tracks into the original-language ones and auto-translated (dubbed) ones, grouped by
 * language. If the source marks no track as original, everything counts as original (no split).
 */
export function splitAudioTracks<T extends AudioSourceLike>(list: T[]): { original: T[]; dubbed: { language: string; tracks: T[] }[] } {
  if (!list.some(x => x.original === true)) return { original: list, dubbed: [] };
  const original = list.filter(x => x.original === true);
  const groups = new Map<string, T[]>();
  for (const x of list) {
    if (x.original === true) continue;
    const key = x.language ?? 'Unknown';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(x);
  }
  const dubbed = [...groups.entries()]
    .map(([language, tracks]) => ({ language, tracks: sortAudioByQuality(tracks) }))
    .sort((a, b) => languageName(a.language).localeCompare(languageName(b.language)));
  return { original, dubbed };
}