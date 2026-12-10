import type { BasesPropertyId } from 'obsidian';

export interface ImageSource {
  src: string;
  key: string;
  remote: boolean;
}

export interface ResolvedImage {
  image?: ImageSource;
  remoteBlocked: boolean;
}

export const imageExtension = /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i;

function reference(input: string): string {
  const text = input.trim();
  const wiki = /^!?\[\[([^|\]]+)(?:\|[^\]]*)?\]\]$/.exec(text);
  const md = /^!?\[[^\]]*\]\((?:<([^>]+)>|(.+))\)$/.exec(text);
  return (wiki?.[1] ?? md?.[1] ?? md?.[2] ?? text).trim();
}

export function imagePath(input: string): string | undefined {
  const raw = reference(input).split('#')[0]?.trim();
  if (!raw || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(raw) || !imageExtension.test(raw)) return;
  return raw;
}

export function remoteImageUrl(input: string): string | undefined {
  const raw = reference(input);
  if (!/^https:\/\//i.test(raw)) return;
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && url.hostname && !url.username && !url.password) return url.href;
  } catch {
    return;
  }
}

export function propertyId(value: unknown): BasesPropertyId | undefined {
  if (typeof value !== 'string' || !value.trim()) return;
  const key = value.trim();
  if (key === 'note.' || key === 'file.' || key === 'formula.') return;
  if (key.startsWith('note.') || key.startsWith('file.') || key.startsWith('formula.')) return key as BasesPropertyId;
  return `note.${key}`;
}

export function selectedImageProperty(configured: unknown, legacy: unknown): BasesPropertyId {
  return propertyId(configured) ?? propertyId(legacy) ?? 'note.cover';
}

export function frontmatterStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(frontmatterStrings);
  return [];
}

export function resolveImage(values: string[], local: (path: string) => ImageSource | undefined, allowRemote: boolean): ResolvedImage {
  let remoteBlocked = false;
  for (const value of values) {
    const path = imagePath(value);
    if (path) {
      let image = local(path);
      if (!image && path.includes('%')) {
        try {
          const decoded = decodeURIComponent(path);
          if (decoded !== path) image = local(decoded);
        } catch {
          // Keep the undecoded path.
        }
      }
      if (image) return { image, remoteBlocked: false };
    }
    const url = remoteImageUrl(value);
    if (url) {
      if (allowRemote) return { image: { src: url, key: url, remote: true }, remoteBlocked: false };
      remoteBlocked = true;
    }
  }
  return { remoteBlocked };
}
