export enum YouTubeDomain {
  EMBED = "www.youtube-nocookie.com",
  THUMBNAIL = "img.youtube.com"
}

export enum YouTubeQuality {
  DEFAULT = "default",
  HQ = "hqdefault",
  MQ = "mqdefault",
  SD = "sddefault",
  MAX = "maxresdefault"
}

export interface YoutubeLink {
  videoId: string;
  title: string;
  start: number;
  end: number;
}
