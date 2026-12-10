// Glass build: show the video codec instead of the file container in the
// "Video sources" menu, e.g. "VisionOS 1080p60 webm" -> "VisionOS 1080p60 VP9".

type VideoSourceLike = { name?: string; codec?: string; container?: string };

export function videoCodecName(s: VideoSourceLike): string {
  const c = `${s.codec ?? ''}`.toLowerCase();
  if (/^av01|av1/.test(c)) return 'AV1';
  if (/^vp0?9/.test(c)) return 'VP9';
  if (/^vp0?8/.test(c)) return 'VP8';
  if (/^(hev1|hvc1|hevc|h265)/.test(c)) return 'HEVC';
  if (/^(avc|h264)/.test(c)) return 'H.264';
  return s.codec ? s.codec.split('.')[0].toUpperCase() : '';
}

const CONTAINER_WORD = /\b(?:video\/|audio\/)?(?:x-)?(webm|mp4|mkv|matroska|mov|quicktime|m4v|3gp|mp2t|ts)\b/i;

export function friendlyVideoName(s: VideoSourceLike): string {
  const name = s.name ?? '';
  const codec = videoCodecName(s);
  if (!codec) return name;
  if (CONTAINER_WORD.test(name)) return name.replace(CONTAINER_WORD, codec);
  if (name.toUpperCase().includes(codec)) return name;
  return `${name} ${codec}`.trim();
}
