import { App, Menu, Notice, Scope, setIcon } from 'obsidian';
import type { ImageSource } from './image';
import { extractPalette } from './palette';
import type { Swatch } from './palette';

export type FilmstripMode = 'auto' | 'always' | 'off';

export function filmstripMode(value: unknown): FilmstripMode {
  return value === 'always' || value === 'off' ? value : 'auto';
}

export interface ViewerItem {
  title: string;
  path: string;
  image: ImageSource;
  caption?: string;
  loadedImage: () => HTMLImageElement | undefined;
}

const FILMSTRIP_IDLE = 2200;
const FILMSTRIP_REVEAL_EDGE = 100;
const THUMB_WIDTH = 76;
const THUMB_GAP = 6;
const MAX_THUMBS = 15;
/** Scroll distance that moves the filmstrip by one image: one thumbnail and its gap, so the strip tracks the fingers. */
const SCRUB_STEP = THUMB_WIDTH + THUMB_GAP;
/** A pause this long ends a scroll gesture, including the trackpad's momentum tail. */
const GESTURE_IDLE = 180;
/** Horizontal travel on the image that counts as a swipe to the next or previous image. */
const SWIPE_DISTANCE = 40;

/** Longest side of the copy an image is reduced to before sampling its colours. */
const SAMPLE_SIZE = 128;
const PALETTE_SIZE = 6;
const SWATCH = 28;
const SWATCH_GAP = 20;
/** Palettes by image key, so revisiting an image doesn't sample it again. */
const palettes = new Map<string, Swatch[]>();

function samplePalette(image: HTMLImageElement): Swatch[] | undefined {
  const { naturalWidth: w, naturalHeight: h } = image;
  if (!w || !h) return;
  const scale = Math.min(1, SAMPLE_SIZE / Math.max(w, h));
  const canvas = createEl('canvas', { attr: { width: String(Math.max(1, Math.round(w * scale))), height: String(Math.max(1, Math.round(h * scale))) } });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  try {
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return extractPalette(ctx.getImageData(0, 0, canvas.width, canvas.height).data, PALETTE_SIZE);
  } catch {
    // A cross-origin image without CORS taints the canvas and can't be read.
    return;
  }
}

function rememberPalette(key: string, swatches: Swatch[]): void {
  palettes.set(key, swatches);
  if (palettes.size > 500) {
    const oldest = palettes.keys().next().value;
    if (oldest !== undefined) palettes.delete(oldest);
  }
}

/** Pixel delta along the dominant axis, normalised for line-based wheels. */
function wheelDelta(event: WheelEvent): number {
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  return event.deltaMode === WheelEvent.DOM_DELTA_LINE ? delta * 40 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? delta * 400 : delta;
}

interface Drag {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
}

export class GalleryViewer {
  private index: number;
  private scale = 1;
  private x = 0;
  private y = 0;
  private root?: HTMLElement;
  private stage!: HTMLElement;
  private picture?: HTMLImageElement;
  private releasePicture?: () => void;
  private announcement!: HTMLElement;
  private status!: HTMLElement;
  private caption?: HTMLElement;
  private previous!: HTMLButtonElement;
  private next!: HTMLButtonElement;
  private exit!: HTMLButtonElement;
  private strip?: HTMLElement;
  private stripOpen = false;
  private palette?: HTMLElement;
  private swatchTip?: HTMLElement;
  private tipTimer?: number;
  private paletteRun = 0;
  private thumbNodes = new Map<number, HTMLButtonElement>();
  private thumbFocused = false;
  private stripHovered = false;
  private hideTimer?: number;
  private scope?: Scope;
  private resize?: ResizeObserver;
  private menu?: Menu;
  private background: { element: HTMLElement; inert: boolean }[] = [];
  private drag?: Drag;
  private scrub = 0;
  private scrubAt = -Infinity;
  private swipe = 0;
  private swipeAt = -Infinity;
  private swiped = false;
  private readonly win: Window;

  constructor(
    private readonly app: App,
    private readonly items: ViewerItem[],
    index: number,
    private readonly origin: HTMLElement,
    private readonly closed: () => void,
    private readonly stripMode: FilmstripMode = 'auto',
    private readonly showPalette = false,
  ) {
    this.index = index;
    this.win = origin.ownerDocument.defaultView ?? window;
  }

  open(): void {
    if (this.root) return;
    const doc = this.origin.ownerDocument;
    const root = doc.body.createDiv({ cls: 'visto-lightbox', attr: { role: 'region', tabindex: '-1', 'aria-roledescription': 'Gallery viewing mode' } });
    this.root = root;
    for (const el of Array.from(doc.body.children)) {
      if (el === root || !('inert' in el) || typeof el.inert !== 'boolean') continue;
      const element = el as HTMLElement;
      this.background.push({ element, inert: element.inert });
      element.inert = true;
    }
    this.exit = this.button(root, 'x', 'Close viewer', () => this.close());
    this.exit.classList.add('visto-lightbox-close');
    this.previous = this.button(root, 'chevron-left', 'Previous image', () => this.move(-1));
    this.previous.classList.add('visto-lightbox-prev');
    this.stage = root.createDiv('visto-lightbox-stage');
    this.status = this.stage.createDiv({ cls: 'visto-lightbox-status', attr: { role: 'status' } });
    if (this.items.some(item => item.caption)) {
      this.caption = this.stage.createDiv({ cls: 'visto-viewer-caption' });
      this.caption.hidden = true;
    }
    this.next = this.button(root, 'chevron-right', 'Next image', () => this.move(1));
    this.next.classList.add('visto-lightbox-next');
    this.announcement = root.createDiv({ cls: 'visto-lightbox-announcement', attr: { 'aria-live': 'polite' } });
    if (this.stripMode !== 'off' && this.items.length > 1) {
      root.classList.toggle('visto-filmstrip-permanent', this.stripMode === 'always');
      root.classList.toggle('visto-filmstrip-auto', this.stripMode === 'auto');
      const strip = root.createDiv({ cls: 'visto-filmstrip', attr: { role: 'group' } });
      this.strip = strip;
      this.setStripOpen(this.stripMode === 'always');
      strip.addEventListener('pointerenter', () => {
        this.stripHovered = true;
        this.revealFilmstrip();
      });
      strip.addEventListener('pointerleave', () => {
        this.stripHovered = false;
        this.revealFilmstrip();
      });
      strip.addEventListener('focusin', () => {
        this.thumbFocused = true;
        this.revealFilmstrip();
      });
      strip.addEventListener('focusout', event => {
        const next = event.relatedTarget;
        this.thumbFocused = next instanceof Node && this.strip?.contains(next) === true;
        if (this.stripOpen) this.revealFilmstrip();
      });
      strip.addEventListener('wheel', event => {
        event.preventDefault();
        this.scrubFilmstrip(event);
      }, { passive: false });
      root.addEventListener('pointermove', event => {
        const overImage = event.target === this.picture;
        const nearBottom = event.clientY >= root.getBoundingClientRect().bottom - FILMSTRIP_REVEAL_EDGE;
        if (overImage || nearBottom) this.revealFilmstrip();
      });
    }
    if (this.showPalette) {
      this.palette = this.stage.createDiv({ cls: 'visto-palette', attr: { role: 'group', 'aria-label': 'Colour palette' } });
      this.palette.hidden = true;
      this.swatchTip = root.createDiv({ cls: 'visto-swatch-tip', attr: { 'aria-hidden': 'true' } });
      this.swatchTip.hidden = true;
    }
    this.stage.addEventListener('wheel', event => {
      event.preventDefault();
      if (!event.ctrlKey && this.scale <= 1 && Math.abs(event.deltaX) > Math.abs(event.deltaY)) this.swipeImage(event);
      else this.zoom(this.scale * Math.exp(-event.deltaY * 2e-3));
    }, { passive: false });
    this.stage.addEventListener('dblclick', () => this.zoom(this.scale > 1 ? 1 : 2));
    this.stage.addEventListener('contextmenu', event => {
      event.preventDefault();
      this.menu?.hide();
      const menu = new Menu().setParentElement(root);
      this.menu = menu;
      menu.addItem(item => item.setTitle('Open note').setIcon('file-text').onClick(() => this.openNote()));
      menu.addItem(item => item.setTitle('Fit image').setIcon('maximize').onClick(() => this.zoom(1)));
      menu.onHide(() => {
        if (this.menu === menu) this.menu = undefined;
      });
      menu.showAtMouseEvent(event);
    });
    this.stage.addEventListener('pointerdown', event => {
      if (this.scale <= 1 || event.button !== 0) return;
      this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: this.x, startY: this.y };
      this.stage.setPointerCapture(event.pointerId);
      this.stage.classList.add('visto-dragging');
      event.preventDefault();
    });
    this.stage.addEventListener('pointermove', event => {
      const d = this.drag;
      if (!d || d.id !== event.pointerId) return;
      this.x = d.startX + event.clientX - d.x;
      this.y = d.startY + event.clientY - d.y;
      this.transform();
    });
    const end = () => {
      this.drag = undefined;
      this.stage.classList.remove('visto-dragging');
    };
    this.stage.addEventListener('pointerup', end);
    this.stage.addEventListener('pointercancel', end);
    this.stage.addEventListener('lostpointercapture', end);
    this.resize = new ResizeObserver(() => {
      this.fit();
      if (this.stripOpen) this.updateFilmstrip();
    });
    this.resize.observe(root);
    const scope = new Scope();
    this.scope = scope;
    const key = (modifiers: [] | ['Shift'], name: string, action: () => void) => scope.register(modifiers, name, () => {
      action();
      return false;
    });
    key([], 'ArrowLeft', () => this.move(-1));
    key([], 'ArrowRight', () => this.move(1));
    key([], 'Escape', () => this.close());
    key([], '0', () => this.zoom(1));
    key([], '=', () => this.zoom(this.scale * 1.3));
    key(['Shift'], '+', () => this.zoom(this.scale * 1.3));
    key([], '-', () => this.zoom(this.scale / 1.3));
    key([], 'o', () => this.openNote());
    const tab = (direction: 1 | -1) => {
      const currentThumb = this.stripOpen ? this.thumbNodes.get(this.index) : undefined;
      const swatches = this.palette && !this.palette.hidden ? Array.from(this.palette.querySelectorAll('button')) : [];
      const controls = [this.exit, this.previous, this.next, ...swatches, currentThumb].filter((button): button is HTMLButtonElement => !!button && !button.disabled);
      const current = controls.findIndex(button => button === doc.activeElement);
      const next = current === -1 ? (direction === 1 ? 0 : controls.length - 1) : (current + direction + controls.length) % controls.length;
      controls[next]?.focus({ preventScroll: true });
    };
    key([], 'Tab', () => tab(1));
    key(['Shift'], 'Tab', () => tab(-1));
    this.app.keymap.pushScope(scope);
    root.focus({ preventScroll: true });
    this.show();
  }

  private button(parent: HTMLElement, icon: string, label: string, click: () => void): HTMLButtonElement {
    const el = parent.createEl('button', { cls: 'visto-lightbox-button', attr: { type: 'button', title: label, 'aria-label': label } });
    setIcon(el, icon);
    el.addEventListener('click', click);
    return el;
  }

  private openNote(): void {
    const item = this.items[this.index];
    if (!item) return;
    this.close();
    void this.app.workspace.openLinkText(item.path, '', false);
  }

  private move(delta: number): void {
    this.select(this.index + delta);
  }

  private select(index: number): void {
    if (index < 0 || index >= this.items.length) return;
    if (index === this.index) return;
    this.index = index;
    this.show();
  }

  /**
   * Scrolling over the filmstrip moves through images at the strip's own pace:
   * one image per thumbnail width of travel. Trackpads send many small events per
   * gesture, so stepping on every event raced through the collection.
   */
  private scrubFilmstrip(event: WheelEvent): void {
    const delta = wheelDelta(event);
    if (!delta) return;
    if (event.timeStamp - this.scrubAt > GESTURE_IDLE || Math.sign(delta) !== Math.sign(this.scrub)) this.scrub = 0;
    this.scrubAt = event.timeStamp;
    this.scrub += delta;
    const steps = Math.trunc(this.scrub / SCRUB_STEP);
    if (!steps) return;
    this.scrub -= steps * SCRUB_STEP;
    this.revealFilmstrip();
    this.select(Math.max(0, Math.min(this.items.length - 1, this.index + steps)));
  }

  /** A horizontal swipe on the image moves exactly one image, however long the momentum lasts. */
  private swipeImage(event: WheelEvent): void {
    if (event.timeStamp - this.swipeAt > GESTURE_IDLE) {
      this.swipe = 0;
      this.swiped = false;
    }
    this.swipeAt = event.timeStamp;
    if (this.swiped) return;
    this.swipe += wheelDelta(event);
    if (Math.abs(this.swipe) < SWIPE_DISTANCE) return;
    this.swiped = true;
    this.move(this.swipe > 0 ? 1 : -1);
  }

  /** The strip fades and rises in, and fades out again; while it is closed it can't be focused or clicked. */
  private setStripOpen(open: boolean): void {
    const strip = this.strip;
    if (!strip) return;
    this.stripOpen = open;
    strip.classList.toggle('is-open', open);
    strip.inert = !open;
    strip.setAttribute('aria-hidden', open ? 'false' : 'true');
    this.root?.classList.toggle('visto-strip-open', open);
  }

  private revealFilmstrip(): void {
    if (!this.strip) return;
    if (this.hideTimer !== undefined) {
      this.win.clearTimeout(this.hideTimer);
      this.hideTimer = undefined;
    }
    if (!this.stripOpen) {
      this.updateFilmstrip();
      this.setStripOpen(true);
    }
    if (this.stripMode === 'auto' && !this.stripHovered && !this.thumbFocused) {
      this.hideTimer = this.win.setTimeout(() => {
        this.hideTimer = undefined;
        if (!this.stripHovered && !this.thumbFocused) this.setStripOpen(false);
      }, FILMSTRIP_IDLE);
    }
  }

  private loadPalette(item: ViewerItem, picture: HTMLImageElement): void {
    const el = this.palette;
    if (!el) return;
    const run = ++this.paletteRun;
    const cached = palettes.get(item.image.key);
    if (cached) return this.renderPalette(cached);
    const local = item.image.remote ? undefined : samplePalette(picture);
    if (local) {
      rememberPalette(item.image.key, local);
      return this.renderPalette(local);
    }
    if (!item.image.remote) return;
    // The displayed remote image can't be read, so ask the site for a CORS copy.
    // Sites that don't allow it simply get no palette.
    const probe = new Image();
    probe.crossOrigin = 'anonymous';
    probe.referrerPolicy = 'no-referrer';
    probe.decoding = 'async';
    probe.addEventListener('load', () => {
      const swatches = samplePalette(probe);
      if (!swatches) return;
      rememberPalette(item.image.key, swatches);
      if (run === this.paletteRun) this.renderPalette(swatches);
    }, { once: true });
    probe.src = item.image.src;
  }

  private renderPalette(swatches: Swatch[]): void {
    const el = this.palette;
    if (!el) return;
    el.empty();
    for (const swatch of swatches) {
      const button = el.createEl('button', { cls: 'visto-swatch', attr: { type: 'button', 'aria-label': 'Copy colour ' + swatch.hex } });
      button.createSpan({ cls: 'visto-swatch-dot' }).setCssProps({ '--visto-swatch': swatch.hex });
      const label = () => 'Copy colour ' + swatch.hex;
      button.addEventListener('pointerenter', event => this.showTip(label(), event.clientX, event.clientY));
      button.addEventListener('pointermove', event => this.moveTip(event.clientX, event.clientY));
      button.addEventListener('pointerleave', () => this.hideTip());
      button.addEventListener('focus', () => {
        const rect = button.getBoundingClientRect();
        this.showTip(label(), rect.right, rect.top + rect.height / 2);
      });
      button.addEventListener('blur', () => this.hideTip());
      button.addEventListener('click', event => {
        event.stopPropagation();
        void navigator.clipboard.writeText(swatch.hex).then(
          () => this.confirmTip('Copied ' + swatch.hex),
          () => new Notice('Could not copy ' + swatch.hex),
        );
      });
    }
    el.hidden = swatches.length === 0;
    this.placePalette();
  }

  /** A quiet label beside the pointer names the colour a click will copy. */
  private showTip(text: string, x: number, y: number): void {
    const tip = this.swatchTip;
    if (!tip) return;
    if (this.tipTimer !== undefined) {
      this.win.clearTimeout(this.tipTimer);
      this.tipTimer = undefined;
    }
    tip.setText(text);
    tip.hidden = false;
    this.moveTip(x, y);
  }

  private moveTip(x: number, y: number): void {
    const tip = this.swatchTip;
    if (!tip || tip.hidden) return;
    tip.setCssProps({ '--visto-tip-x': x + 14 + 'px', '--visto-tip-y': y + 'px' });
  }

  private hideTip(): void {
    if (this.swatchTip) this.swatchTip.hidden = true;
  }

  private confirmTip(text: string): void {
    const tip = this.swatchTip;
    if (!tip || tip.hidden) return;
    tip.setText(text);
    if (this.tipTimer !== undefined) this.win.clearTimeout(this.tipTimer);
    this.tipTimer = this.win.setTimeout(() => {
      this.tipTimer = undefined;
      this.hideTip();
    }, 1200);
  }

  /** Beside the image's top right corner when there is room, otherwise just inside it. */
  private placePalette(): void {
    const el = this.palette;
    const picture = this.picture;
    if (!el || el.hidden || !picture || picture.hidden) return;
    const right = picture.offsetLeft + picture.offsetWidth;
    const outside = right + SWATCH_GAP + SWATCH <= this.stage.clientWidth;
    el.classList.toggle('is-inside', !outside);
    el.setCssProps({
      '--visto-palette-left': (outside ? right + SWATCH_GAP : right - SWATCH - 12) + 'px',
      '--visto-palette-top': picture.offsetTop + (outside ? 0 : 12) + 'px',
    });
  }

  private updateFilmstrip(): void {
    const strip = this.strip;
    const root = this.root;
    if (!strip || !root) return;
    const capacity = Math.max(1, Math.min(MAX_THUMBS, Math.floor((root.clientWidth - 80 + THUMB_GAP) / (THUMB_WIDTH + THUMB_GAP))));
    const count = Math.min(capacity, this.items.length);
    const start = Math.max(0, Math.min(this.items.length - count, this.index - Math.floor(count / 2)));
    const end = start + count;
    for (const [i, button] of this.thumbNodes) {
      if (i < start || i >= end) {
        button.remove();
        this.thumbNodes.delete(i);
      }
    }
    for (let i = start; i < end; i++) {
      const item = this.items[i];
      if (!item) continue;
      let button = this.thumbNodes.get(i);
      if (!button) {
        button = strip.createEl('button', { cls: 'visto-filmstrip-thumb', attr: { type: 'button', 'aria-label': item.title, tabindex: '-1' } });
        this.thumbnail(button, item);
        button.addEventListener('click', () => this.select(i));
        this.thumbNodes.set(i, button);
      }
      button.setAttribute('aria-current', i === this.index ? 'true' : 'false');
      button.classList.toggle('is-selected', i === this.index);
      if (strip.children[i - start] !== button) strip.insertBefore(button, strip.children[i - start] ?? null);
    }
  }

  /** Draw from the gallery's already decoded image when possible, so thumbnails cost no new request. */
  private thumbnail(button: HTMLButtonElement, item: ViewerItem): void {
    const loaded = item.loadedImage();
    if (loaded?.complete && loaded.naturalWidth > 0 && loaded.naturalHeight > 0) {
      const canvas = button.createEl('canvas', { attr: { width: '152', height: '112', 'aria-hidden': 'true' } });
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const ratio = Math.max(152 / loaded.naturalWidth, 112 / loaded.naturalHeight);
        const w = loaded.naturalWidth * ratio;
        const h = loaded.naturalHeight * ratio;
        try {
          ctx.drawImage(loaded, (152 - w) / 2, (112 - h) / 2, w, h);
          return;
        } catch {
          // A cross-origin image taints the canvas; fall back to a plain image.
        }
      }
      canvas.remove();
    }
    const img = button.createEl('img', { attr: { alt: '', decoding: 'async', loading: 'lazy', referrerpolicy: 'no-referrer' } });
    img.src = item.image.src;
  }

  private show(): void {
    const item = this.items[this.index];
    if (!item) return;
    const caption = item.caption ?? '';
    this.announcement.setText(item.title + ' · ' + (this.index + 1) + ' / ' + this.items.length + (caption ? ' · ' + caption : ''));
    if (this.caption) {
      this.caption.setText(caption);
      this.caption.hidden = !caption;
    }
    this.root?.classList.toggle('visto-captioned', !!caption);
    this.previous.disabled = this.index === 0;
    this.next.disabled = this.index === this.items.length - 1;
    this.scale = 1;
    this.x = 0;
    this.y = 0;
    this.drag = undefined;
    this.releasePicture?.();
    this.releasePicture = undefined;
    this.paletteRun++;
    if (this.palette) {
      this.palette.empty();
      this.palette.hidden = true;
      this.hideTip();
    }
    this.status.hidden = false;
    this.status.setText('Loading image…');
    const existing = item.loadedImage();
    const borrowed = existing?.src && (!existing.complete || existing.naturalWidth > 0) ? existing : undefined;
    const parent = borrowed?.parentElement;
    const oldStyle = borrowed?.getAttribute('style') ?? null;
    const oldHidden = borrowed?.hidden ?? false;
    const oldDraggable = borrowed?.getAttribute('draggable') ?? null;
    const picture = borrowed ?? this.stage.createEl('img', { attr: { draggable: 'false', decoding: 'async', referrerpolicy: 'no-referrer' } });
    this.picture = picture;
    if (borrowed) {
      borrowed.setAttribute('draggable', 'false');
      this.stage.append(borrowed);
    }
    if (this.caption) this.stage.append(this.caption);
    const loaded = () => {
      if (this.picture !== picture) return;
      this.status.hidden = true;
      picture.hidden = false;
      this.fit();
      this.loadPalette(item, picture);
    };
    const failed = () => {
      if (this.picture !== picture) return;
      picture.hidden = true;
      this.status.hidden = false;
      this.status.setText('Image unavailable');
    };
    picture.addEventListener('load', loaded);
    picture.addEventListener('error', failed);
    this.releasePicture = () => {
      picture.removeEventListener('load', loaded);
      picture.removeEventListener('error', failed);
      if (borrowed && parent) {
        if (oldStyle === null) picture.removeAttribute('style');
        else picture.setAttribute('style', oldStyle);
        if (oldDraggable === null) picture.removeAttribute('draggable');
        else picture.setAttribute('draggable', oldDraggable);
        picture.hidden = oldHidden;
        parent.append(picture);
      } else {
        picture.removeAttribute('src');
        picture.remove();
      }
      if (this.picture === picture) this.picture = undefined;
    };
    if (borrowed) {
      if (picture.complete && picture.naturalWidth > 0) loaded();
      else picture.hidden = true;
    } else {
      picture.alt = item.title;
      picture.hidden = true;
      picture.src = item.image.src;
      if (picture.complete && picture.naturalWidth > 0) loaded();
    }
    if (this.stripOpen) this.updateFilmstrip();
    if (this.thumbFocused) this.thumbNodes.get(this.index)?.focus({ preventScroll: true });
  }

  private fit(): void {
    const picture = this.picture;
    if (!picture) return;
    const { naturalWidth: w, naturalHeight: h } = picture;
    if (!w || !h || !this.stage.clientWidth || !this.stage.clientHeight) return;
    const factor = Math.min(this.stage.clientWidth / w, this.availableImageHeight() / h);
    picture.style.width = w * factor + 'px';
    picture.style.height = h * factor + 'px';
    this.transform();
    this.placePalette();
  }

  private availableImageHeight(): number {
    return Math.max(1, this.stage.clientHeight - (this.caption && !this.caption.hidden ? this.caption.offsetHeight : 0));
  }

  private zoom(value: number): void {
    this.scale = Math.min(5, Math.max(1, value));
    if (this.scale === 1) {
      this.x = 0;
      this.y = 0;
    }
    this.transform();
  }

  private transform(): void {
    const picture = this.picture;
    if (!picture) return;
    const w = Math.max(0, (picture.offsetWidth * this.scale - this.stage.clientWidth) / 2);
    const h = Math.max(0, (picture.offsetHeight * this.scale - this.availableImageHeight()) / 2);
    this.x = Math.max(-w, Math.min(w, this.x));
    this.y = Math.max(-h, Math.min(h, this.y));
    picture.style.transform = 'translate(' + this.x + 'px,' + this.y + 'px) scale(' + this.scale + ')';
    this.stage.classList.toggle('visto-zoomed', this.scale > 1);
  }

  close(): void {
    const root = this.root;
    if (!root) return;
    this.root = undefined;
    if (this.hideTimer !== undefined) {
      this.win.clearTimeout(this.hideTimer);
      this.hideTimer = undefined;
    }
    if (this.tipTimer !== undefined) {
      this.win.clearTimeout(this.tipTimer);
      this.tipTimer = undefined;
    }
    this.menu?.hide();
    this.menu = undefined;
    if (this.scope) {
      this.app.keymap.popScope(this.scope);
      this.scope = undefined;
    }
    this.resize?.disconnect();
    this.releasePicture?.();
    this.releasePicture = undefined;
    this.thumbNodes.clear();
    this.strip = undefined;
    root.remove();
    for (const { element, inert } of this.background) element.inert = inert;
    this.background = [];
    this.closed();
    if (this.origin.isConnected) this.origin.focus({ preventScroll: true });
  }
}
