export function captionText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(captionText).filter(Boolean).join(', ');
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') return '';
  const text = String(value).trim();
  if (!text) return '';
  const wiki = /^!?\[\[([^\]]+)\]\]$/.exec(text);
  if (wiki?.[1]) {
    const [path, ...alias] = wiki[1].split('|');
    const label = alias.join('|').trim();
    if (label) return label;
    return (path?.split('#')[0]?.split('/').pop() ?? '').replace(/\.md$/i, '').trim();
  }
  const markdown = /^\[([^\]]+)\]\([^)]*\)$/.exec(text);
  return markdown?.[1]?.trim() ?? text;
}

const AUTHORSHIP = /^(?:maker|artist|author|creator|designer|photographer|director|composer|illustrator|architect|writer|sculptor|painter|editor|engraver)s?$/i;

export function captionField(property: string, text: string): string {
  if (!text) return '';
  const key = property.replace(/^(note|formula|file)\./, '').trim();
  return AUTHORSHIP.test(key) && !/^by\s/i.test(text) ? 'by ' + text : text;
}

export function joinCaption(values: string[]): string {
  return [...new Set(values.filter(Boolean))].join(' · ');
}
