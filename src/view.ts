import { BasesView, Keymap, ListValue, NullValue, StringValue } from 'obsidian';
import type { BasesEntry, BasesPropertyId, BasesViewConfig, QueryController, Value } from 'obsidian';
import { captionField, captionText, joinCaption } from './caption';
import { frontmatterStrings, imageExtension, propertyId, resolveImage, selectedImageProperty } from './image';
import type { ImageSource } from './image';
import { layout } from './layout';
import type { LayoutMode } from './layout';
import { filmstripMode, GalleryViewer } from './viewer';
import type { ViewerItem } from './viewer';

export const TYPE = 'visto';
const BATCH_SIZE = 32;
const PREPARE_MS = 2500;

/** Known aspect ratios by image key, shared by every gallery so revisits lay out at once. */
const dimensions = new Map<string, number>();

export function forgetDimensions(): void {
  dimensions.clear();
}

function remember(key: string, ratio: number): void {
  if (!Number.isFinite(ratio) || ratio <= 0) return;
  dimensions.delete(key);
  dimensions.set(key, ratio);
  if (dimensions.size > 1e4) {
    const oldest = dimensions.keys().next().value;
    if (oldest !== undefined) dimensions.delete(oldest);
  }
}

export function gridAspect(value: unknown): number {
  switch (value) {
    case '3:4': return 3 / 4;
    case '2:3': return 2 / 3;
    case '4:3': return 4 / 3;
    case '3:2': return 3 / 2;
    case '16:9': return 16 / 9;
    default: return 1;
  }
}

function strings(v: Value | null): string[] {
  if (v instanceof ListValue) {
    const result: string[] = [];
    for (let i = 0; i < v.length(); i++) result.push(...strings(v.get(i)));
    return result;
  }
  return v instanceof StringValue ? [v.toString()] : [];
}

function captionProperties(config: BasesViewConfig): BasesPropertyId[] {
  const mode = config.get('captionMode');
  const keys = mode === 'two' ? ['captionProperty1', 'captionProperty2'] : mode === 'one' ? ['captionProperty1'] : [];
  return [...new Set(keys.flatMap(key => {
    const id = propertyId(config.getAsPropertyId(key) ?? config.get(key));
    return id ? [id] : [];
  }))];
}

function captionValue(v: Value | null): string {
  if (!v || v instanceof NullValue) return '';
  if (v instanceof ListValue) {
    const parts: string[] = [];
    for (let i = 0; i < v.length(); i++) parts.push(captionValue(v.get(i)));
    return parts.filter(Boolean).join(', ');
  }
  return captionText(v.toString());
}

function numberSetting(v: unknown, fallback: number, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

interface Item {
  path: string;
  title: string;
  image?: ImageSource;
  remoteBlocked: boolean;
  props: string[];
}

interface Tile {
  card: HTMLElement;
  media: HTMLElement;
  image?: HTMLImageElement;
  ratio: number;
  settled: Promise<void>;
  dispose: () => void;
}

interface Group {
  title: string;
  items: Item[];
  el: HTMLElement;
  prepared: Tile[];
  visible: number;
}

/** Identity of a tile's content: a tile with the same key can be kept across data updates. */
function tileKey(item: Item): string {
  return JSON.stringify([item.path, item.image?.key ?? '', item.remoteBlocked, item.title, item.props]);
}

export class VistoView extends BasesView {
  type = TYPE;
  private root: HTMLElement;
  private status: HTMLElement;
  private resize: ResizeObserver;
  private observer: IntersectionObserver;
  private groups: Group[] = [];
  private queued = 0;
  private lastWidth = 0;
  private generation = 0;
  private loading = false;
  private signature = '';
  private shape = '';
  private mode: LayoutMode = 'waterfall';
  private gridRatio = 1;
  private size = 220;
  private gap = 12;
  private caption = 0;
  private titles = true;
  private properties = false;
  private migrated = false;
  private viewer?: GalleryViewer;
  private viewerCaptions = new Map<string, string>();
  private pending: Tile[] = [];
  private cancelWait?: () => void;
  private readonly win: Window;

  constructor(controller: QueryController, parent: HTMLElement) {
    super(controller);
    this.root = parent.createDiv('visto-gallery');
    this.win = parent.ownerDocument.defaultView ?? window;
    this.status = this.root.createDiv({ cls: 'visto-status', attr: { role: 'status' } });
    this.resize = new ResizeObserver(() => {
      if (this.root.clientWidth !== this.lastWidth) this.schedule();
    });
    this.resize.observe(this.root);
    this.observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) void this.loadNext();
    }, { rootMargin: '700px' });
  }

  onDataUpdated(): void {
    const previousMode = this.mode;
    const previousSize = this.size;
    const previousGap = this.gap;
    const mode = this.config.get('layout');
    this.mode = mode === 'grid' || mode === 'justified' ? mode : 'waterfall';
    this.gridRatio = gridAspect(this.config.get('gridRatio'));
    this.root.style.setProperty('--visto-image-fit', this.mode === 'grid' && this.config.get('gridFit') === 'cover' ? 'cover' : 'contain');
    this.root.style.setProperty('--visto-radius', numberSetting(this.config.get('radius'), 0, 0, 24) + 'px');
    this.size = numberSetting(this.config.get('size'), 220, 80, 480);
    this.gap = numberSetting(this.config.get('spacing'), 12, 0, 36);
    if (!this.migrated && this.config.get('imageOnly') === true) {
      this.migrated = true;
      this.config.set('titles', false);
      this.config.set('properties', false);
      this.config.set('imageOnly', null);
    }
    this.titles = this.config.get('titles') !== false;
    this.properties = this.config.get('properties') === true;
    const imageProp = selectedImageProperty(this.config.getAsPropertyId('imageProperty') ?? this.config.get('imageProperty'), this.config.get('image'));
    const remoteImages = this.config.get('remoteImages') === true;
    const order = this.properties ? this.config.getOrder().filter(p => p !== imageProp && p !== 'file.name') : [];
    this.caption = (this.titles ? 24 : 0) + (order.length ? 22 : 0);
    const captionProps = captionProperties(this.config);
    const captions = new Map<string, string>();
    const normalise = (entry: BasesEntry): Item => {
      const file = entry.file;
      const candidates = strings(entry.getValue(imageProp));
      const local = (path: string): ImageSource | undefined => {
        const f = this.app.vault.getFileByPath(path) ?? this.app.metadataCache.getFirstLinkpathDest(path, file.path);
        if (!f || !imageExtension.test(f.path)) return;
        return { src: this.app.vault.getResourcePath(f), key: f.path + ':' + f.stat.mtime, remote: false };
      };
      let resolved = resolveImage(candidates, local, remoteImages);
      if (!resolved.image && imageProp.startsWith('note.')) {
        const raw: unknown = this.app.metadataCache.getFileCache(file)?.frontmatter?.[imageProp.slice(5)];
        const fallback = resolveImage(frontmatterStrings(raw), local, remoteImages);
        resolved = { image: fallback.image, remoteBlocked: resolved.remoteBlocked || fallback.remoteBlocked };
      }
      if (captionProps.length) {
        const fields = captionProps.map(prop => {
          const value = captionValue(entry.getValue(prop));
          const raw: unknown = !value && prop.startsWith('note.') ? this.app.metadataCache.getFileCache(file)?.frontmatter?.[prop.slice(5)] : undefined;
          return captionField(prop, value || captionText(raw));
        });
        const text = joinCaption(fields);
        if (text) captions.set(file.path, text);
      }
      return {
        path: file.path,
        title: file.basename,
        ...resolved,
        props: order.flatMap(p => {
          const v = entry.getValue(p);
          return v && v.toString() ? [v.toString()] : [];
        }),
      };
    };
    const source = this.data.groupedData;
    const groups = (source.length
      ? source.map(g => ({ title: g.hasKey() ? g.key?.toString() ?? 'Ungrouped' : source.length > 1 ? 'Ungrouped' : '', items: g.entries.map(normalise) }))
      : [{ title: '', items: this.data.data.map(normalise) }]
    ).filter(g => g.items.length);
    this.viewerCaptions = captions;
    const signature = JSON.stringify([this.titles, order, groups]);
    if (signature === this.signature) {
      if (previousMode !== this.mode || previousSize !== this.size || previousGap !== this.gap) {
        for (const group of this.groups) group.prepared.forEach((tile, i) => {
          const image = group.items[i]?.image;
          if (image) tile.ratio = dimensions.get(image.key) ?? tile.ratio;
        });
      }
      this.reflow();
      this.watch();
      return;
    }
    this.rebuild(signature, JSON.stringify([this.titles, order, this.caption]), groups);
  }

  /**
   * Replace the gallery's contents after a real data change. Tiles whose content is
   * unchanged are carried over, so an edit to one note doesn't reload every image,
   * and the gallery's height is held so the scroll position survives.
   */
  private rebuild(signature: string, shape: string, groups: { title: string; items: Item[] }[]): void {
    const reusable = new Map<string, Tile>();
    let budget = 0;
    if (shape === this.shape) {
      for (const group of this.groups) group.prepared.forEach((tile, i) => {
        const item = group.items[i];
        if (!item) return;
        budget++;
        const key = tileKey(item);
        if (!reusable.has(key)) reusable.set(key, tile);
      });
      let matches = 0;
      for (const group of groups) for (const item of group.items) if (reusable.has(tileKey(item))) matches++;
      if (matches * 2 < budget) {
        reusable.clear();
        budget = 0;
      }
    }
    this.shape = shape;
    this.viewer?.close();
    this.signature = signature;
    this.generation++;
    this.cancelWait?.();
    this.cancelWait = undefined;
    this.observer.disconnect();
    const kept = new Set(reusable.values());
    for (const tile of [...this.pending, ...this.groups.flatMap(group => group.prepared)]) if (!kept.has(tile)) tile.dispose();
    this.pending = [];
    this.root.style.setProperty('--visto-hold', this.root.offsetHeight + 'px');
    this.root.empty();
    this.loading = false;
    this.groups = groups.map(group => {
      const el = this.root.createDiv('visto-section');
      if (group.title) el.createDiv({ cls: 'visto-group-title', text: group.title });
      const next: Group = { ...group, el: el.createDiv('visto-group'), prepared: [], visible: 0 };
      for (const item of group.items) {
        if (budget <= 0) break;
        budget--;
        const key = tileKey(item);
        const old = reusable.get(key);
        if (old) reusable.delete(key);
        next.prepared.push(old ?? this.prepare(item));
      }
      return next;
    });
    for (const tile of reusable.values()) tile.dispose();
    this.status = this.root.createDiv({ cls: 'visto-status', attr: { role: 'status' } });
    if (!groups.length) {
      this.root.style.removeProperty('--visto-hold');
      this.status.setText('No notes match this view.');
      return;
    }
    this.reflow();
    this.root.style.removeProperty('--visto-hold');
    this.watch();
  }

  private nextGroup(): Group | undefined {
    return this.groups.find(g => g.prepared.length < g.items.length);
  }

  private watch(): void {
    this.observer.disconnect();
    if (!this.groups.length) return;
    const group = this.nextGroup();
    if (!group) {
      this.status.hidden = true;
      return;
    }
    for (const g of this.groups) if (g.el.parentElement) g.el.parentElement.hidden = g !== group && g.prepared.length === 0;
    group.el.parentElement?.after(this.status);
    this.status.hidden = false;
    this.status.setText(this.loading ? 'Preparing images…' : 'Loading more images…');
    if (!this.loading) this.observer.observe(this.status);
  }

  private prepare(item: Item): Tile {
    // The fade plays once, on first appearance. Leaving the animation on would replay it
    // on every tile whenever Obsidian shows the tab again, which reads as a reload.
    const card = this.root.createDiv('visto-tile visto-entering');
    card.detach();
    card.addEventListener('animationend', () => card.classList.remove('visto-entering'), { once: true });
    const media = card.createEl('button', { cls: 'visto-media', attr: { type: 'button', title: item.title, 'aria-label': (item.image ? 'View image: ' : 'Open note: ') + item.title } });
    media.addEventListener('click', event => {
      if (item.image && !Keymap.isModEvent(event)) {
        event.preventDefault();
        event.stopPropagation();
        this.openViewer(item, media);
      } else void this.app.workspace.openLinkText(item.path, '', Keymap.isModEvent(event));
    });
    const fallback = media.createDiv({ cls: 'visto-missing', text: item.image ? '' : item.remoteBlocked ? 'Remote image disabled' : 'No image' });
    const tile: Tile = { card, media, ratio: item.image ? dimensions.get(item.image.key) ?? 1 : 1, settled: Promise.resolve(), dispose: () => undefined };
    if (item.image) {
      const source = item.image;
      const img = media.createEl('img', { attr: { alt: item.title, decoding: 'async', referrerpolicy: 'no-referrer' } });
      tile.image = img;
      let resolve: () => void = () => undefined;
      tile.settled = new Promise<void>(done => {
        resolve = done;
      });
      const loaded = () => {
        const ratio = img.naturalWidth / img.naturalHeight;
        if (Number.isFinite(ratio) && ratio > 0) {
          remember(source.key, ratio);
          // An image that arrives after its tile was placed corrects the tile's shape.
          if (card.isConnected && Math.abs(ratio - tile.ratio) > 0.01) {
            tile.ratio = ratio;
            this.schedule();
          }
        }
        fallback.hidden = true;
        img.classList.add('visto-ready');
        resolve();
      };
      const failed = () => {
        fallback.setText('Image unavailable');
        img.hidden = true;
        resolve();
      };
      img.addEventListener('load', loaded);
      img.addEventListener('error', failed);
      tile.dispose = () => {
        img.removeEventListener('load', loaded);
        img.removeEventListener('error', failed);
        img.removeAttribute('src');
        resolve();
      };
      img.src = source.src;
      if (img.complete && img.naturalWidth > 0) loaded();
      if (dimensions.has(source.key)) resolve();
    }
    if (this.titles) {
      const title = card.createEl('button', { cls: 'visto-title', text: item.title, attr: { type: 'button', title: 'Open ' + item.title } });
      title.addEventListener('click', event => {
        void this.app.workspace.openLinkText(item.path, '', Keymap.isModEvent(event));
      });
    }
    if (this.caption > (this.titles ? 24 : 0)) card.createDiv({ cls: 'visto-properties', text: item.props.join(' · ') });
    return tile;
  }

  private openViewer(item: Item, origin: HTMLElement): void {
    const items: ViewerItem[] = this.groups.flatMap(group => group.items.flatMap((record, i) => {
      const image = record.image;
      return image ? [{ title: record.title, path: record.path, image, caption: this.viewerCaptions.get(record.path), loadedImage: () => group.prepared[i]?.image }] : [];
    }));
    const index = items.findIndex(record => record.path === item.path);
    if (index < 0) return;
    this.viewer?.close();
    this.viewer = new GalleryViewer(this.app, items, index, origin, () => {
      this.viewer = undefined;
    }, filmstripMode(this.config.get('filmstrip')), this.config.get('palette') === true);
    this.viewer.open();
  }

  private async loadNext(): Promise<void> {
    const group = this.nextGroup();
    if (this.loading || !group || this.root.clientWidth <= 0) return;
    this.loading = true;
    this.watch();
    const token = this.generation;
    const width = this.root.clientWidth;
    const batchSize = Math.max(BATCH_SIZE, Math.min(64, Math.ceil(width / Math.max(80, this.size)) * 4));
    const items = group.items.slice(group.prepared.length, group.prepared.length + batchSize);
    const batch = items.map(item => this.prepare(item));
    this.pending = batch;
    await new Promise<void>(resolve => {
      const timer = this.win.setTimeout(resolve, PREPARE_MS);
      this.cancelWait = () => {
        this.win.clearTimeout(timer);
        resolve();
      };
      void Promise.all(batch.map(tile => tile.settled)).then(() => {
        this.win.clearTimeout(timer);
        resolve();
      });
    });
    if (token !== this.generation) return;
    this.cancelWait = undefined;
    this.pending = [];
    batch.forEach((tile, i) => {
      const source = items[i]?.image;
      if (source) {
        const earlyRatio = (tile.image?.naturalWidth ?? 0) / (tile.image?.naturalHeight ?? 0);
        if (Number.isFinite(earlyRatio) && earlyRatio > 0) remember(source.key, earlyRatio);
        tile.ratio = dimensions.get(source.key) ?? tile.ratio;
      }
    });
    group.prepared.push(...batch);
    this.loading = false;
    this.reflow();
    this.watch();
  }

  private schedule(): void {
    if (this.queued) return;
    this.queued = this.win.requestAnimationFrame(() => {
      this.queued = 0;
      this.reflow();
      this.watch();
    });
  }

  private reflow(): void {
    const width = this.root.clientWidth;
    if (width <= 0) return;
    this.lastWidth = width;
    for (const group of this.groups) {
      if (!group.prepared.length) continue;
      const result = layout(group.prepared.map(tile => tile.ratio), width, this.size, this.gap, this.caption, this.mode, group.prepared.length === group.items.length, this.gridRatio);
      group.el.style.height = result.height + 'px';
      for (let i = result.tiles.length; i < group.visible; i++) group.prepared[i]?.card.remove();
      result.tiles.forEach((box, i) => {
        const prepared = group.prepared[i];
        if (!prepared) return;
        const { card, media } = prepared;
        Object.assign(card.style, { left: box.x + 'px', top: box.y + 'px', width: box.width + 'px', height: box.height + this.caption + 'px' });
        media.style.height = box.height + 'px';
        if (card.parentElement !== group.el) group.el.append(card);
      });
      group.visible = result.tiles.length;
    }
  }

  private release(): void {
    for (const tile of [...this.pending, ...this.groups.flatMap(group => group.prepared)]) tile.dispose();
    this.pending = [];
    this.groups = [];
  }

  onunload(): void {
    this.viewer?.close();
    this.generation++;
    this.cancelWait?.();
    this.resize.disconnect();
    this.observer.disconnect();
    if (this.queued) this.win.cancelAnimationFrame(this.queued);
    this.release();
    this.root.remove();
  }
}
