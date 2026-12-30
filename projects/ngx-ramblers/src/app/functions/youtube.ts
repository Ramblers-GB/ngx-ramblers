const VIDEO_ID = /^[a-zA-Z0-9_-]{11}$/;
const VIDEO_ADDRESSES = [
  /(?:youtu\.be|youtube\.com\/shorts)\/([a-zA-Z0-9_-]{11})/,
  /youtube\.com\/(?:embed|v|live)\/([a-zA-Z0-9_-]{11})/,
  /youtube\.com\/(?:watch|embed|v|live)\?(?:[^\s#]*&)?v=([a-zA-Z0-9_-]{11})/,
  /youtube-nocookie\.com\/embed\/([a-zA-Z0-9_-]{11})/
];

export function isYoutubeVideoId(input: string): boolean {
  return VIDEO_ID.test(input);
}

export function youtubeVideoId(input: string): string | null {
  const trimmed = (input || "").trim();
  if (isYoutubeVideoId(trimmed)) {
    return trimmed;
  } else {
    return VIDEO_ADDRESSES.map(pattern => trimmed.match(pattern)?.[1]).find(Boolean) || null;
  }
}
