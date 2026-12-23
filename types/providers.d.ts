export interface MediaOptions {
  type?: string;
  embed?: string;
  base?: string | URL;
}

export interface ResolvedMedia {
  type: 'image' | 'video' | 'iframe';
  src: string;
}

export function resolveMedia(source: string | URL, options?: MediaOptions): ResolvedMedia;
