/* Visto · WOOD OFFICE */
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => VistoPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian3 = require("obsidian");

// src/view.ts
var import_obsidian2 = require("obsidian");

// src/caption.ts
function captionText(value) {
  if (value === null || value === void 0) return "";
  if (Array.isArray(value)) return value.map(captionText).filter(Boolean).join(", ");
  if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") return "";
  const text = String(value).trim();
  if (!text) return "";
  const wiki = /^!?\[\[([^\]]+)\]\]$/.exec(text);
  if (wiki?.[1]) {
    const [path, ...alias] = wiki[1].split("|");
    const label = alias.join("|").trim();
    if (label) return label;
    return (path?.split("#")[0]?.split("/").pop() ?? "").replace(/\.md$/i, "").trim();
  }
  const markdown = /^\[([^\]]+)\]\([^)]*\)$/.exec(text);
  return markdown?.[1]?.trim() ?? text;
}
var AUTHORSHIP = /^(?:maker|artist|author|creator|designer|photographer|director|composer|illustrator|architect|writer|sculptor|painter|editor|engraver)s?$/i;
function captionField(property, text) {
  if (!text) return "";
  const key = property.replace(/^(note|formula|file)\./, "").trim();
  return AUTHORSHIP.test(key) && !/^by\s/i.test(text) ? "by " + text : text;
}
function joinCaption(values) {
  return [...new Set(values.filter(Boolean))].join(" \xB7 ");
}

// src/image.ts
var imageExtension = /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i;
function reference(input) {
  const text = input.trim();
  const wiki = /^!?\[\[([^|\]]+)(?:\|[^\]]*)?\]\]$/.exec(text);
  const md = /^!?\[[^\]]*\]\((?:<([^>]+)>|(.+))\)$/.exec(text);
  return (wiki?.[1] ?? md?.[1] ?? md?.[2] ?? text).trim();
}
function imagePath(input) {
  const raw = reference(input).split("#")[0]?.trim();
  if (!raw || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(raw) || !imageExtension.test(raw)) return;
  return raw;
}
function remoteImageUrl(input) {
  const raw = reference(input);
  if (!/^https:\/\//i.test(raw)) return;
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" && url.hostname && !url.username && !url.password) return url.href;
  } catch {
    return;
  }
}
function propertyId(value) {
  if (typeof value !== "string" || !value.trim()) return;
  const key = value.trim();
  if (key === "note." || key === "file." || key === "formula.") return;
  if (key.startsWith("note.") || key.startsWith("file.") || key.startsWith("formula.")) return key;
  return `note.${key}`;
}
function selectedImageProperty(configured, legacy) {
  return propertyId(configured) ?? propertyId(legacy) ?? "note.cover";
}
function frontmatterStrings(value) {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(frontmatterStrings);
  return [];
}
function resolveImage(values, local, allowRemote) {
  let remoteBlocked = false;
  for (const value of values) {
    const path = imagePath(value);
    if (path) {
      let image = local(path);
      if (!image && path.includes("%")) {
        try {
          const decoded = decodeURIComponent(path);
          if (decoded !== path) image = local(decoded);
        } catch {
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

// src/layout.ts
function layout(ratios, width, size, gap, caption, mode, final = true, gridRatio = 1) {
  width = Math.max(1, width);
  size = Math.max(1, size);
  gap = Math.max(0, gap);
  const safe = ratios.map((r) => Number.isFinite(r) && r > 0 ? Math.max(0.12, Math.min(8, r)) : 1);
  const tiles = [];
  if (mode === "grid") {
    const count = Math.max(1, Math.floor((width + gap) / (size + gap)));
    const w = (width - (count - 1) * gap) / count;
    const ratio = Number.isFinite(gridRatio) && gridRatio > 0 ? Math.max(0.25, Math.min(4, gridRatio)) : 1;
    const h = w / ratio;
    for (let i = 0; i < safe.length; i++) tiles.push({ x: i % count * (w + gap), y: Math.floor(i / count) * (h + caption + gap), width: w, height: h });
    const rows = Math.ceil(tiles.length / count);
    return { tiles, height: rows ? rows * (h + caption) + (rows - 1) * gap : 0 };
  }
  if (mode === "waterfall") {
    const count = Math.max(1, Math.floor((width + gap) / (size + gap)));
    const w = (width - (count - 1) * gap) / count;
    const bottoms = Array(count).fill(0);
    for (const r of safe) {
      const col = bottoms.indexOf(Math.min(...bottoms));
      const y2 = bottoms[col] ?? 0;
      const h = w / r;
      tiles.push({ x: col * (w + gap), y: y2, width: w, height: h });
      bottoms[col] = y2 + h + caption + gap;
    }
    return { tiles, height: Math.max(0, ...bottoms) - (tiles.length ? gap : 0) };
  }
  let start = 0;
  let y = 0;
  while (start < safe.length) {
    let end = start;
    let sum = 0;
    let complete = false;
    while (end < safe.length) {
      sum += safe[end] ?? 1;
      end++;
      if (sum * size + (end - start - 1) * gap >= width) {
        if (end - start > 1) {
          const before = sum - (safe[end - 1] ?? 1);
          const previous = (width - (end - start - 2) * gap) / before;
          const next = (width - (end - start - 1) * gap) / sum;
          if (Math.abs(Math.log(previous / size)) < Math.abs(Math.log(next / size))) {
            end--;
            sum = before;
          }
        }
        complete = true;
        break;
      }
    }
    if (!complete && !final) break;
    const count = end - start;
    const hFit = Math.max(1, (width - (count - 1) * gap) / sum);
    const h = complete ? hFit : Math.min(size, hFit);
    let x = 0;
    for (let i = start; i < end; i++) {
      const w = h * (safe[i] ?? 1);
      tiles.push({ x, y, width: w, height: h });
      x += w + gap;
    }
    y += h + caption + gap;
    start = end;
  }
  return { tiles, height: Math.max(0, y - (tiles.length ? gap : 0)) };
}

// src/viewer.ts
var import_obsidian = require("obsidian");

// src/palette.ts
var MERGE = 32;
function hex([r, g, b]) {
  return "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}
function saturation([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}
function distance(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db) / 3;
}
function extractPalette(data, count = 6) {
  const cells = /* @__PURE__ */ new Map();
  let total = 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 128) continue;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const key = r >> 4 << 8 | g >> 4 << 4 | b >> 4;
    let cell = cells.get(key);
    if (!cell) {
      cell = { sum: [0, 0, 0], n: 0 };
      cells.set(key, cell);
    }
    cell.sum[0] += r;
    cell.sum[1] += g;
    cell.sum[2] += b;
    cell.n++;
    total++;
  }
  if (!total) return [];
  const ordered = [...cells.values()].map(({ sum, n }) => ({ rgb: [sum[0] / n, sum[1] / n, sum[2] / n], n })).sort((a, b) => b.n - a.n);
  const regions = [];
  for (const cell of ordered) {
    const vivid = cell.n * saturation(cell.rgb) ** 2;
    const region = regions.find((r) => distance(r.mean, cell.rgb) < MERGE);
    if (!region) {
      regions.push({ sum: [cell.rgb[0] * cell.n, cell.rgb[1] * cell.n, cell.rgb[2] * cell.n], n: cell.n, mean: cell.rgb, face: cell.rgb, vivid });
      continue;
    }
    region.sum[0] += cell.rgb[0] * cell.n;
    region.sum[1] += cell.rgb[1] * cell.n;
    region.sum[2] += cell.rgb[2] * cell.n;
    region.n += cell.n;
    region.mean = [region.sum[0] / region.n, region.sum[1] / region.n, region.sum[2] / region.n];
    if (vivid > region.vivid) {
      region.face = cell.rgb;
      region.vivid = vivid;
    }
  }
  const candidates = regions.map((region) => {
    const weight = region.n / total;
    return { rgb: region.face, weight, score: Math.sqrt(weight) * (0.1 + saturation(region.mean)) ** 1.5 };
  }).sort((a, b) => b.score - a.score);
  const chosen = [];
  for (const minimum of [40, 24, 12, 0]) {
    for (const candidate of candidates) {
      if (chosen.length >= count) break;
      if (chosen.includes(candidate)) continue;
      if (chosen.every((other) => distance(other.rgb, candidate.rgb) >= minimum)) chosen.push(candidate);
    }
    if (chosen.length >= count) break;
  }
  return chosen.map(({ rgb, weight }) => {
    const rounded = [Math.round(rgb[0]), Math.round(rgb[1]), Math.round(rgb[2])];
    return { hex: hex(rounded), rgb: rounded, weight };
  });
}

// src/viewer.ts
function filmstripMode(value) {
  return value === "always" || value === "off" ? value : "auto";
}
var FILMSTRIP_IDLE = 2200;
var FILMSTRIP_REVEAL_EDGE = 100;
var THUMB_WIDTH = 76;
var THUMB_GAP = 6;
var MAX_THUMBS = 15;
var SCRUB_STEP = THUMB_WIDTH + THUMB_GAP;
var GESTURE_IDLE = 180;
var SWIPE_DISTANCE = 40;
var SAMPLE_SIZE = 128;
var PALETTE_SIZE = 6;
var SWATCH = 28;
var SWATCH_GAP = 20;
var palettes = /* @__PURE__ */ new Map();
function samplePalette(image) {
  const { naturalWidth: w, naturalHeight: h } = image;
  if (!w || !h) return;
  const scale = Math.min(1, SAMPLE_SIZE / Math.max(w, h));
  const canvas = createEl("canvas", { attr: { width: String(Math.max(1, Math.round(w * scale))), height: String(Math.max(1, Math.round(h * scale))) } });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  try {
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return extractPalette(ctx.getImageData(0, 0, canvas.width, canvas.height).data, PALETTE_SIZE);
  } catch {
    return;
  }
}
function rememberPalette(key, swatches) {
  palettes.set(key, swatches);
  if (palettes.size > 500) {
    const oldest = palettes.keys().next().value;
    if (oldest !== void 0) palettes.delete(oldest);
  }
}
function wheelDelta(event) {
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  return event.deltaMode === WheelEvent.DOM_DELTA_LINE ? delta * 40 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? delta * 400 : delta;
}
var GalleryViewer = class {
  constructor(app, items, index, origin, closed, stripMode = "auto", showPalette = false) {
    this.app = app;
    this.items = items;
    this.origin = origin;
    this.closed = closed;
    this.stripMode = stripMode;
    this.showPalette = showPalette;
    this.index = index;
    this.win = origin.ownerDocument.defaultView ?? window;
  }
  index;
  scale = 1;
  x = 0;
  y = 0;
  root;
  stage;
  picture;
  releasePicture;
  announcement;
  status;
  caption;
  previous;
  next;
  exit;
  strip;
  stripOpen = false;
  palette;
  swatchTip;
  tipTimer;
  paletteRun = 0;
  thumbNodes = /* @__PURE__ */ new Map();
  thumbFocused = false;
  stripHovered = false;
  hideTimer;
  scope;
  resize;
  menu;
  background = [];
  drag;
  scrub = 0;
  scrubAt = -Infinity;
  swipe = 0;
  swipeAt = -Infinity;
  swiped = false;
  win;
  open() {
    if (this.root) return;
    const doc = this.origin.ownerDocument;
    const root = doc.body.createDiv({ cls: "visto-lightbox", attr: { role: "region", tabindex: "-1", "aria-roledescription": "Gallery viewing mode" } });
    this.root = root;
    for (const el of Array.from(doc.body.children)) {
      if (el === root || !("inert" in el) || typeof el.inert !== "boolean") continue;
      const element = el;
      this.background.push({ element, inert: element.inert });
      element.inert = true;
    }
    this.exit = this.button(root, "x", "Close viewer", () => this.close());
    this.exit.classList.add("visto-lightbox-close");
    this.previous = this.button(root, "chevron-left", "Previous image", () => this.move(-1));
    this.previous.classList.add("visto-lightbox-prev");
    this.stage = root.createDiv("visto-lightbox-stage");
    this.status = this.stage.createDiv({ cls: "visto-lightbox-status", attr: { role: "status" } });
    if (this.items.some((item) => item.caption)) {
      this.caption = this.stage.createDiv({ cls: "visto-viewer-caption" });
      this.caption.hidden = true;
    }
    this.next = this.button(root, "chevron-right", "Next image", () => this.move(1));
    this.next.classList.add("visto-lightbox-next");
    this.announcement = root.createDiv({ cls: "visto-lightbox-announcement", attr: { "aria-live": "polite" } });
    if (this.stripMode !== "off" && this.items.length > 1) {
      root.classList.toggle("visto-filmstrip-permanent", this.stripMode === "always");
      root.classList.toggle("visto-filmstrip-auto", this.stripMode === "auto");
      const strip = root.createDiv({ cls: "visto-filmstrip", attr: { role: "group" } });
      this.strip = strip;
      this.setStripOpen(this.stripMode === "always");
      strip.addEventListener("pointerenter", () => {
        this.stripHovered = true;
        this.revealFilmstrip();
      });
      strip.addEventListener("pointerleave", () => {
        this.stripHovered = false;
        this.revealFilmstrip();
      });
      strip.addEventListener("focusin", () => {
        this.thumbFocused = true;
        this.revealFilmstrip();
      });
      strip.addEventListener("focusout", (event) => {
        const next = event.relatedTarget;
        this.thumbFocused = next instanceof Node && this.strip?.contains(next) === true;
        if (this.stripOpen) this.revealFilmstrip();
      });
      strip.addEventListener("wheel", (event) => {
        event.preventDefault();
        this.scrubFilmstrip(event);
      }, { passive: false });
      root.addEventListener("pointermove", (event) => {
        const overImage = event.target === this.picture;
        const nearBottom = event.clientY >= root.getBoundingClientRect().bottom - FILMSTRIP_REVEAL_EDGE;
        if (overImage || nearBottom) this.revealFilmstrip();
      });
    }
    if (this.showPalette) {
      this.palette = this.stage.createDiv({ cls: "visto-palette", attr: { role: "group", "aria-label": "Colour palette" } });
      this.palette.hidden = true;
      this.swatchTip = root.createDiv({ cls: "visto-swatch-tip", attr: { "aria-hidden": "true" } });
      this.swatchTip.hidden = true;
    }
    this.stage.addEventListener("wheel", (event) => {
      event.preventDefault();
      if (!event.ctrlKey && this.scale <= 1 && Math.abs(event.deltaX) > Math.abs(event.deltaY)) this.swipeImage(event);
      else this.zoom(this.scale * Math.exp(-event.deltaY * 2e-3));
    }, { passive: false });
    this.stage.addEventListener("dblclick", () => this.zoom(this.scale > 1 ? 1 : 2));
    this.stage.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      this.menu?.hide();
      const menu = new import_obsidian.Menu().setParentElement(root);
      this.menu = menu;
      menu.addItem((item) => item.setTitle("Open note").setIcon("file-text").onClick(() => this.openNote()));
      menu.addItem((item) => item.setTitle("Fit image").setIcon("maximize").onClick(() => this.zoom(1)));
      menu.onHide(() => {
        if (this.menu === menu) this.menu = void 0;
      });
      menu.showAtMouseEvent(event);
    });
    this.stage.addEventListener("pointerdown", (event) => {
      if (this.scale <= 1 || event.button !== 0) return;
      this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: this.x, startY: this.y };
      this.stage.setPointerCapture(event.pointerId);
      this.stage.classList.add("visto-dragging");
      event.preventDefault();
    });
    this.stage.addEventListener("pointermove", (event) => {
      const d = this.drag;
      if (!d || d.id !== event.pointerId) return;
      this.x = d.startX + event.clientX - d.x;
      this.y = d.startY + event.clientY - d.y;
      this.transform();
    });
    const end = () => {
      this.drag = void 0;
      this.stage.classList.remove("visto-dragging");
    };
    this.stage.addEventListener("pointerup", end);
    this.stage.addEventListener("pointercancel", end);
    this.stage.addEventListener("lostpointercapture", end);
    this.resize = new ResizeObserver(() => {
      this.fit();
      if (this.stripOpen) this.updateFilmstrip();
    });
    this.resize.observe(root);
    const scope = new import_obsidian.Scope();
    this.scope = scope;
    const key = (modifiers, name, action) => scope.register(modifiers, name, () => {
      action();
      return false;
    });
    key([], "ArrowLeft", () => this.move(-1));
    key([], "ArrowRight", () => this.move(1));
    key([], "Escape", () => this.close());
    key([], "0", () => this.zoom(1));
    key([], "=", () => this.zoom(this.scale * 1.3));
    key(["Shift"], "+", () => this.zoom(this.scale * 1.3));
    key([], "-", () => this.zoom(this.scale / 1.3));
    key([], "o", () => this.openNote());
    const tab = (direction) => {
      const currentThumb = this.stripOpen ? this.thumbNodes.get(this.index) : void 0;
      const swatches = this.palette && !this.palette.hidden ? Array.from(this.palette.querySelectorAll("button")) : [];
      const controls = [this.exit, this.previous, this.next, ...swatches, currentThumb].filter((button) => !!button && !button.disabled);
      const current = controls.findIndex((button) => button === doc.activeElement);
      const next = current === -1 ? direction === 1 ? 0 : controls.length - 1 : (current + direction + controls.length) % controls.length;
      controls[next]?.focus({ preventScroll: true });
    };
    key([], "Tab", () => tab(1));
    key(["Shift"], "Tab", () => tab(-1));
    this.app.keymap.pushScope(scope);
    root.focus({ preventScroll: true });
    this.show();
  }
  button(parent, icon, label, click) {
    const el = parent.createEl("button", { cls: "visto-lightbox-button", attr: { type: "button", title: label, "aria-label": label } });
    (0, import_obsidian.setIcon)(el, icon);
    el.addEventListener("click", click);
    return el;
  }
  openNote() {
    const item = this.items[this.index];
    if (!item) return;
    this.close();
    void this.app.workspace.openLinkText(item.path, "", false);
  }
  move(delta) {
    this.select(this.index + delta);
  }
  select(index) {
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
  scrubFilmstrip(event) {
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
  swipeImage(event) {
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
  setStripOpen(open) {
    const strip = this.strip;
    if (!strip) return;
    this.stripOpen = open;
    strip.classList.toggle("is-open", open);
    strip.inert = !open;
    strip.setAttribute("aria-hidden", open ? "false" : "true");
    this.root?.classList.toggle("visto-strip-open", open);
  }
  revealFilmstrip() {
    if (!this.strip) return;
    if (this.hideTimer !== void 0) {
      this.win.clearTimeout(this.hideTimer);
      this.hideTimer = void 0;
    }
    if (!this.stripOpen) {
      this.updateFilmstrip();
      this.setStripOpen(true);
    }
    if (this.stripMode === "auto" && !this.stripHovered && !this.thumbFocused) {
      this.hideTimer = this.win.setTimeout(() => {
        this.hideTimer = void 0;
        if (!this.stripHovered && !this.thumbFocused) this.setStripOpen(false);
      }, FILMSTRIP_IDLE);
    }
  }
  loadPalette(item, picture) {
    const el = this.palette;
    if (!el) return;
    const run = ++this.paletteRun;
    const cached = palettes.get(item.image.key);
    if (cached) return this.renderPalette(cached);
    const local = item.image.remote ? void 0 : samplePalette(picture);
    if (local) {
      rememberPalette(item.image.key, local);
      return this.renderPalette(local);
    }
    if (!item.image.remote) return;
    const probe = new Image();
    probe.crossOrigin = "anonymous";
    probe.referrerPolicy = "no-referrer";
    probe.decoding = "async";
    probe.addEventListener("load", () => {
      const swatches = samplePalette(probe);
      if (!swatches) return;
      rememberPalette(item.image.key, swatches);
      if (run === this.paletteRun) this.renderPalette(swatches);
    }, { once: true });
    probe.src = item.image.src;
  }
  renderPalette(swatches) {
    const el = this.palette;
    if (!el) return;
    el.empty();
    for (const swatch of swatches) {
      const button = el.createEl("button", { cls: "visto-swatch", attr: { type: "button", "aria-label": "Copy colour " + swatch.hex } });
      button.createSpan({ cls: "visto-swatch-dot" }).setCssProps({ "--visto-swatch": swatch.hex });
      const label = () => "Copy colour " + swatch.hex;
      button.addEventListener("pointerenter", (event) => this.showTip(label(), event.clientX, event.clientY));
      button.addEventListener("pointermove", (event) => this.moveTip(event.clientX, event.clientY));
      button.addEventListener("pointerleave", () => this.hideTip());
      button.addEventListener("focus", () => {
        const rect = button.getBoundingClientRect();
        this.showTip(label(), rect.right, rect.top + rect.height / 2);
      });
      button.addEventListener("blur", () => this.hideTip());
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        void navigator.clipboard.writeText(swatch.hex).then(
          () => this.confirmTip("Copied " + swatch.hex),
          () => new import_obsidian.Notice("Could not copy " + swatch.hex)
        );
      });
    }
    el.hidden = swatches.length === 0;
    this.placePalette();
  }
  /** A quiet label beside the pointer names the colour a click will copy. */
  showTip(text, x, y) {
    const tip = this.swatchTip;
    if (!tip) return;
    if (this.tipTimer !== void 0) {
      this.win.clearTimeout(this.tipTimer);
      this.tipTimer = void 0;
    }
    tip.setText(text);
    tip.hidden = false;
    this.moveTip(x, y);
  }
  moveTip(x, y) {
    const tip = this.swatchTip;
    if (!tip || tip.hidden) return;
    tip.setCssProps({ "--visto-tip-x": x + 14 + "px", "--visto-tip-y": y + "px" });
  }
  hideTip() {
    if (this.swatchTip) this.swatchTip.hidden = true;
  }
  confirmTip(text) {
    const tip = this.swatchTip;
    if (!tip || tip.hidden) return;
    tip.setText(text);
    if (this.tipTimer !== void 0) this.win.clearTimeout(this.tipTimer);
    this.tipTimer = this.win.setTimeout(() => {
      this.tipTimer = void 0;
      this.hideTip();
    }, 1200);
  }
  /** Beside the image's top right corner when there is room, otherwise just inside it. */
  placePalette() {
    const el = this.palette;
    const picture = this.picture;
    if (!el || el.hidden || !picture || picture.hidden) return;
    const right = picture.offsetLeft + picture.offsetWidth;
    const outside = right + SWATCH_GAP + SWATCH <= this.stage.clientWidth;
    el.classList.toggle("is-inside", !outside);
    el.setCssProps({
      "--visto-palette-left": (outside ? right + SWATCH_GAP : right - SWATCH - 12) + "px",
      "--visto-palette-top": picture.offsetTop + (outside ? 0 : 12) + "px"
    });
  }
  updateFilmstrip() {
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
        button = strip.createEl("button", { cls: "visto-filmstrip-thumb", attr: { type: "button", "aria-label": item.title, tabindex: "-1" } });
        this.thumbnail(button, item);
        button.addEventListener("click", () => this.select(i));
        this.thumbNodes.set(i, button);
      }
      button.setAttribute("aria-current", i === this.index ? "true" : "false");
      button.classList.toggle("is-selected", i === this.index);
      if (strip.children[i - start] !== button) strip.insertBefore(button, strip.children[i - start] ?? null);
    }
  }
  /** Draw from the gallery's already decoded image when possible, so thumbnails cost no new request. */
  thumbnail(button, item) {
    const loaded = item.loadedImage();
    if (loaded?.complete && loaded.naturalWidth > 0 && loaded.naturalHeight > 0) {
      const canvas = button.createEl("canvas", { attr: { width: "152", height: "112", "aria-hidden": "true" } });
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const ratio = Math.max(152 / loaded.naturalWidth, 112 / loaded.naturalHeight);
        const w = loaded.naturalWidth * ratio;
        const h = loaded.naturalHeight * ratio;
        try {
          ctx.drawImage(loaded, (152 - w) / 2, (112 - h) / 2, w, h);
          return;
        } catch {
        }
      }
      canvas.remove();
    }
    const img = button.createEl("img", { attr: { alt: "", decoding: "async", loading: "lazy", referrerpolicy: "no-referrer" } });
    img.src = item.image.src;
  }
  show() {
    const item = this.items[this.index];
    if (!item) return;
    const caption = item.caption ?? "";
    this.announcement.setText(item.title + " \xB7 " + (this.index + 1) + " / " + this.items.length + (caption ? " \xB7 " + caption : ""));
    if (this.caption) {
      this.caption.setText(caption);
      this.caption.hidden = !caption;
    }
    this.root?.classList.toggle("visto-captioned", !!caption);
    this.previous.disabled = this.index === 0;
    this.next.disabled = this.index === this.items.length - 1;
    this.scale = 1;
    this.x = 0;
    this.y = 0;
    this.drag = void 0;
    this.releasePicture?.();
    this.releasePicture = void 0;
    this.paletteRun++;
    if (this.palette) {
      this.palette.empty();
      this.palette.hidden = true;
      this.hideTip();
    }
    this.status.hidden = false;
    this.status.setText("Loading image\u2026");
    const existing = item.loadedImage();
    const borrowed = existing?.src && (!existing.complete || existing.naturalWidth > 0) ? existing : void 0;
    const parent = borrowed?.parentElement;
    const oldStyle = borrowed?.getAttribute("style") ?? null;
    const oldHidden = borrowed?.hidden ?? false;
    const oldDraggable = borrowed?.getAttribute("draggable") ?? null;
    const picture = borrowed ?? this.stage.createEl("img", { attr: { draggable: "false", decoding: "async", referrerpolicy: "no-referrer" } });
    this.picture = picture;
    if (borrowed) {
      borrowed.setAttribute("draggable", "false");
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
      this.status.setText("Image unavailable");
    };
    picture.addEventListener("load", loaded);
    picture.addEventListener("error", failed);
    this.releasePicture = () => {
      picture.removeEventListener("load", loaded);
      picture.removeEventListener("error", failed);
      if (borrowed && parent) {
        if (oldStyle === null) picture.removeAttribute("style");
        else picture.setAttribute("style", oldStyle);
        if (oldDraggable === null) picture.removeAttribute("draggable");
        else picture.setAttribute("draggable", oldDraggable);
        picture.hidden = oldHidden;
        parent.append(picture);
      } else {
        picture.removeAttribute("src");
        picture.remove();
      }
      if (this.picture === picture) this.picture = void 0;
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
  fit() {
    const picture = this.picture;
    if (!picture) return;
    const { naturalWidth: w, naturalHeight: h } = picture;
    if (!w || !h || !this.stage.clientWidth || !this.stage.clientHeight) return;
    const factor = Math.min(this.stage.clientWidth / w, this.availableImageHeight() / h);
    picture.style.width = w * factor + "px";
    picture.style.height = h * factor + "px";
    this.transform();
    this.placePalette();
  }
  availableImageHeight() {
    return Math.max(1, this.stage.clientHeight - (this.caption && !this.caption.hidden ? this.caption.offsetHeight : 0));
  }
  zoom(value) {
    this.scale = Math.min(5, Math.max(1, value));
    if (this.scale === 1) {
      this.x = 0;
      this.y = 0;
    }
    this.transform();
  }
  transform() {
    const picture = this.picture;
    if (!picture) return;
    const w = Math.max(0, (picture.offsetWidth * this.scale - this.stage.clientWidth) / 2);
    const h = Math.max(0, (picture.offsetHeight * this.scale - this.availableImageHeight()) / 2);
    this.x = Math.max(-w, Math.min(w, this.x));
    this.y = Math.max(-h, Math.min(h, this.y));
    picture.style.transform = "translate(" + this.x + "px," + this.y + "px) scale(" + this.scale + ")";
    this.stage.classList.toggle("visto-zoomed", this.scale > 1);
  }
  close() {
    const root = this.root;
    if (!root) return;
    this.root = void 0;
    if (this.hideTimer !== void 0) {
      this.win.clearTimeout(this.hideTimer);
      this.hideTimer = void 0;
    }
    if (this.tipTimer !== void 0) {
      this.win.clearTimeout(this.tipTimer);
      this.tipTimer = void 0;
    }
    this.menu?.hide();
    this.menu = void 0;
    if (this.scope) {
      this.app.keymap.popScope(this.scope);
      this.scope = void 0;
    }
    this.resize?.disconnect();
    this.releasePicture?.();
    this.releasePicture = void 0;
    this.thumbNodes.clear();
    this.strip = void 0;
    root.remove();
    for (const { element, inert } of this.background) element.inert = inert;
    this.background = [];
    this.closed();
    if (this.origin.isConnected) this.origin.focus({ preventScroll: true });
  }
};

// src/view.ts
var TYPE = "visto";
var BATCH_SIZE = 32;
var PREPARE_MS = 2500;
var dimensions = /* @__PURE__ */ new Map();
function forgetDimensions() {
  dimensions.clear();
}
function remember(key, ratio) {
  if (!Number.isFinite(ratio) || ratio <= 0) return;
  dimensions.delete(key);
  dimensions.set(key, ratio);
  if (dimensions.size > 1e4) {
    const oldest = dimensions.keys().next().value;
    if (oldest !== void 0) dimensions.delete(oldest);
  }
}
function gridAspect(value) {
  switch (value) {
    case "3:4":
      return 3 / 4;
    case "2:3":
      return 2 / 3;
    case "4:3":
      return 4 / 3;
    case "3:2":
      return 3 / 2;
    case "16:9":
      return 16 / 9;
    default:
      return 1;
  }
}
function strings(v) {
  if (v instanceof import_obsidian2.ListValue) {
    const result = [];
    for (let i = 0; i < v.length(); i++) result.push(...strings(v.get(i)));
    return result;
  }
  return v instanceof import_obsidian2.StringValue ? [v.toString()] : [];
}
function captionProperties(config) {
  const mode = config.get("captionMode");
  const keys = mode === "two" ? ["captionProperty1", "captionProperty2"] : mode === "one" ? ["captionProperty1"] : [];
  return [...new Set(keys.flatMap((key) => {
    const id = propertyId(config.getAsPropertyId(key) ?? config.get(key));
    return id ? [id] : [];
  }))];
}
function captionValue(v) {
  if (!v || v instanceof import_obsidian2.NullValue) return "";
  if (v instanceof import_obsidian2.ListValue) {
    const parts = [];
    for (let i = 0; i < v.length(); i++) parts.push(captionValue(v.get(i)));
    return parts.filter(Boolean).join(", ");
  }
  return captionText(v.toString());
}
function numberSetting(v, fallback, min, max) {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}
function tileKey(item) {
  return JSON.stringify([item.path, item.image?.key ?? "", item.remoteBlocked, item.title, item.props]);
}
var VistoView = class extends import_obsidian2.BasesView {
  type = TYPE;
  root;
  status;
  resize;
  observer;
  groups = [];
  queued = 0;
  lastWidth = 0;
  generation = 0;
  loading = false;
  signature = "";
  shape = "";
  mode = "waterfall";
  gridRatio = 1;
  size = 220;
  gap = 12;
  caption = 0;
  titles = true;
  properties = false;
  migrated = false;
  viewer;
  viewerCaptions = /* @__PURE__ */ new Map();
  pending = [];
  cancelWait;
  win;
  constructor(controller, parent) {
    super(controller);
    this.root = parent.createDiv("visto-gallery");
    this.win = parent.ownerDocument.defaultView ?? window;
    this.status = this.root.createDiv({ cls: "visto-status", attr: { role: "status" } });
    this.resize = new ResizeObserver(() => {
      if (this.root.clientWidth !== this.lastWidth) this.schedule();
    });
    this.resize.observe(this.root);
    this.observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) void this.loadNext();
    }, { rootMargin: "700px" });
  }
  onDataUpdated() {
    const previousMode = this.mode;
    const previousSize = this.size;
    const previousGap = this.gap;
    const mode = this.config.get("layout");
    this.mode = mode === "grid" || mode === "justified" ? mode : "waterfall";
    this.gridRatio = gridAspect(this.config.get("gridRatio"));
    this.root.style.setProperty("--visto-image-fit", this.mode === "grid" && this.config.get("gridFit") === "cover" ? "cover" : "contain");
    this.root.style.setProperty("--visto-radius", numberSetting(this.config.get("radius"), 0, 0, 24) + "px");
    this.size = numberSetting(this.config.get("size"), 220, 80, 480);
    this.gap = numberSetting(this.config.get("spacing"), 12, 0, 36);
    if (!this.migrated && this.config.get("imageOnly") === true) {
      this.migrated = true;
      this.config.set("titles", false);
      this.config.set("properties", false);
      this.config.set("imageOnly", null);
    }
    this.titles = this.config.get("titles") !== false;
    this.properties = this.config.get("properties") === true;
    const imageProp = selectedImageProperty(this.config.getAsPropertyId("imageProperty") ?? this.config.get("imageProperty"), this.config.get("image"));
    const remoteImages = this.config.get("remoteImages") === true;
    const order = this.properties ? this.config.getOrder().filter((p) => p !== imageProp && p !== "file.name") : [];
    this.caption = (this.titles ? 24 : 0) + (order.length ? 22 : 0);
    const captionProps = captionProperties(this.config);
    const captions = /* @__PURE__ */ new Map();
    const normalise = (entry) => {
      const file = entry.file;
      const candidates = strings(entry.getValue(imageProp));
      const local = (path) => {
        const f = this.app.vault.getFileByPath(path) ?? this.app.metadataCache.getFirstLinkpathDest(path, file.path);
        if (!f || !imageExtension.test(f.path)) return;
        return { src: this.app.vault.getResourcePath(f), key: f.path + ":" + f.stat.mtime, remote: false };
      };
      let resolved = resolveImage(candidates, local, remoteImages);
      if (!resolved.image && imageProp.startsWith("note.")) {
        const raw = this.app.metadataCache.getFileCache(file)?.frontmatter?.[imageProp.slice(5)];
        const fallback = resolveImage(frontmatterStrings(raw), local, remoteImages);
        resolved = { image: fallback.image, remoteBlocked: resolved.remoteBlocked || fallback.remoteBlocked };
      }
      if (captionProps.length) {
        const fields = captionProps.map((prop) => {
          const value = captionValue(entry.getValue(prop));
          const raw = !value && prop.startsWith("note.") ? this.app.metadataCache.getFileCache(file)?.frontmatter?.[prop.slice(5)] : void 0;
          return captionField(prop, value || captionText(raw));
        });
        const text = joinCaption(fields);
        if (text) captions.set(file.path, text);
      }
      return {
        path: file.path,
        title: file.basename,
        ...resolved,
        props: order.flatMap((p) => {
          const v = entry.getValue(p);
          return v && v.toString() ? [v.toString()] : [];
        })
      };
    };
    const source = this.data.groupedData;
    const groups = (source.length ? source.map((g) => ({ title: g.hasKey() ? g.key?.toString() ?? "Ungrouped" : source.length > 1 ? "Ungrouped" : "", items: g.entries.map(normalise) })) : [{ title: "", items: this.data.data.map(normalise) }]).filter((g) => g.items.length);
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
  rebuild(signature, shape, groups) {
    const reusable = /* @__PURE__ */ new Map();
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
    this.cancelWait = void 0;
    this.observer.disconnect();
    const kept = new Set(reusable.values());
    for (const tile of [...this.pending, ...this.groups.flatMap((group) => group.prepared)]) if (!kept.has(tile)) tile.dispose();
    this.pending = [];
    this.root.style.setProperty("--visto-hold", this.root.offsetHeight + "px");
    this.root.empty();
    this.loading = false;
    this.groups = groups.map((group) => {
      const el = this.root.createDiv("visto-section");
      if (group.title) el.createDiv({ cls: "visto-group-title", text: group.title });
      const next = { ...group, el: el.createDiv("visto-group"), prepared: [], visible: 0 };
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
    this.status = this.root.createDiv({ cls: "visto-status", attr: { role: "status" } });
    if (!groups.length) {
      this.root.style.removeProperty("--visto-hold");
      this.status.setText("No notes match this view.");
      return;
    }
    this.reflow();
    this.root.style.removeProperty("--visto-hold");
    this.watch();
  }
  nextGroup() {
    return this.groups.find((g) => g.prepared.length < g.items.length);
  }
  watch() {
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
    this.status.setText(this.loading ? "Preparing images\u2026" : "Loading more images\u2026");
    if (!this.loading) this.observer.observe(this.status);
  }
  prepare(item) {
    const card = this.root.createDiv("visto-tile visto-entering");
    card.detach();
    card.addEventListener("animationend", () => card.classList.remove("visto-entering"), { once: true });
    const media = card.createEl("button", { cls: "visto-media", attr: { type: "button", title: item.title, "aria-label": (item.image ? "View image: " : "Open note: ") + item.title } });
    media.addEventListener("click", (event) => {
      if (item.image && !import_obsidian2.Keymap.isModEvent(event)) {
        event.preventDefault();
        event.stopPropagation();
        this.openViewer(item, media);
      } else void this.app.workspace.openLinkText(item.path, "", import_obsidian2.Keymap.isModEvent(event));
    });
    const fallback = media.createDiv({ cls: "visto-missing", text: item.image ? "" : item.remoteBlocked ? "Remote image disabled" : "No image" });
    const tile = { card, media, ratio: item.image ? dimensions.get(item.image.key) ?? 1 : 1, settled: Promise.resolve(), dispose: () => void 0 };
    if (item.image) {
      const source = item.image;
      const img = media.createEl("img", { attr: { alt: item.title, decoding: "async", referrerpolicy: "no-referrer" } });
      tile.image = img;
      let resolve = () => void 0;
      tile.settled = new Promise((done) => {
        resolve = done;
      });
      const loaded = () => {
        const ratio = img.naturalWidth / img.naturalHeight;
        if (Number.isFinite(ratio) && ratio > 0) {
          remember(source.key, ratio);
          if (card.isConnected && Math.abs(ratio - tile.ratio) > 0.01) {
            tile.ratio = ratio;
            this.schedule();
          }
        }
        fallback.hidden = true;
        img.classList.add("visto-ready");
        resolve();
      };
      const failed = () => {
        fallback.setText("Image unavailable");
        img.hidden = true;
        resolve();
      };
      img.addEventListener("load", loaded);
      img.addEventListener("error", failed);
      tile.dispose = () => {
        img.removeEventListener("load", loaded);
        img.removeEventListener("error", failed);
        img.removeAttribute("src");
        resolve();
      };
      img.src = source.src;
      if (img.complete && img.naturalWidth > 0) loaded();
      if (dimensions.has(source.key)) resolve();
    }
    if (this.titles) {
      const title = card.createEl("button", { cls: "visto-title", text: item.title, attr: { type: "button", title: "Open " + item.title } });
      title.addEventListener("click", (event) => {
        void this.app.workspace.openLinkText(item.path, "", import_obsidian2.Keymap.isModEvent(event));
      });
    }
    if (this.caption > (this.titles ? 24 : 0)) card.createDiv({ cls: "visto-properties", text: item.props.join(" \xB7 ") });
    return tile;
  }
  openViewer(item, origin) {
    const items = this.groups.flatMap((group) => group.items.flatMap((record, i) => {
      const image = record.image;
      return image ? [{ title: record.title, path: record.path, image, caption: this.viewerCaptions.get(record.path), loadedImage: () => group.prepared[i]?.image }] : [];
    }));
    const index = items.findIndex((record) => record.path === item.path);
    if (index < 0) return;
    this.viewer?.close();
    this.viewer = new GalleryViewer(this.app, items, index, origin, () => {
      this.viewer = void 0;
    }, filmstripMode(this.config.get("filmstrip")), this.config.get("palette") === true);
    this.viewer.open();
  }
  async loadNext() {
    const group = this.nextGroup();
    if (this.loading || !group || this.root.clientWidth <= 0) return;
    this.loading = true;
    this.watch();
    const token = this.generation;
    const width = this.root.clientWidth;
    const batchSize = Math.max(BATCH_SIZE, Math.min(64, Math.ceil(width / Math.max(80, this.size)) * 4));
    const items = group.items.slice(group.prepared.length, group.prepared.length + batchSize);
    const batch = items.map((item) => this.prepare(item));
    this.pending = batch;
    await new Promise((resolve) => {
      const timer = this.win.setTimeout(resolve, PREPARE_MS);
      this.cancelWait = () => {
        this.win.clearTimeout(timer);
        resolve();
      };
      void Promise.all(batch.map((tile) => tile.settled)).then(() => {
        this.win.clearTimeout(timer);
        resolve();
      });
    });
    if (token !== this.generation) return;
    this.cancelWait = void 0;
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
  schedule() {
    if (this.queued) return;
    this.queued = this.win.requestAnimationFrame(() => {
      this.queued = 0;
      this.reflow();
      this.watch();
    });
  }
  reflow() {
    const width = this.root.clientWidth;
    if (width <= 0) return;
    this.lastWidth = width;
    for (const group of this.groups) {
      if (!group.prepared.length) continue;
      const result = layout(group.prepared.map((tile) => tile.ratio), width, this.size, this.gap, this.caption, this.mode, group.prepared.length === group.items.length, this.gridRatio);
      group.el.style.height = result.height + "px";
      for (let i = result.tiles.length; i < group.visible; i++) group.prepared[i]?.card.remove();
      result.tiles.forEach((box, i) => {
        const prepared = group.prepared[i];
        if (!prepared) return;
        const { card, media } = prepared;
        Object.assign(card.style, { left: box.x + "px", top: box.y + "px", width: box.width + "px", height: box.height + this.caption + "px" });
        media.style.height = box.height + "px";
        if (card.parentElement !== group.el) group.el.append(card);
      });
      group.visible = result.tiles.length;
    }
  }
  release() {
    for (const tile of [...this.pending, ...this.groups.flatMap((group) => group.prepared)]) tile.dispose();
    this.pending = [];
    this.groups = [];
  }
  onunload() {
    this.viewer?.close();
    this.generation++;
    this.cancelWait?.();
    this.resize.disconnect();
    this.observer.disconnect();
    if (this.queued) this.win.cancelAnimationFrame(this.queued);
    this.release();
    this.root.remove();
  }
};

// src/main.ts
var options = [
  { type: "property", key: "imageProperty", displayName: "Image property", default: "note.cover" },
  { type: "toggle", key: "remoteImages", displayName: "Allow remote images (HTTPS)", default: false },
  { type: "dropdown", key: "layout", displayName: "Layout", default: "waterfall", options: { waterfall: "Waterfall (vertical)", justified: "Justified (horizontal)", grid: "Grid" } },
  { type: "slider", key: "size", displayName: "Image size", default: 220, min: 80, max: 480, step: 10 },
  { type: "slider", key: "spacing", displayName: "Gutter", default: 12, min: 0, max: 36, step: 2 },
  { type: "slider", key: "radius", displayName: "Corner radius", default: 0, min: 0, max: 24, step: 2 },
  { type: "toggle", key: "titles", displayName: "Show titles", default: true },
  { type: "toggle", key: "properties", displayName: "Show selected properties", default: false },
  { type: "dropdown", key: "filmstrip", displayName: "Filmstrip", default: "auto", options: { auto: "Auto", always: "Always", off: "Off" } },
  { type: "toggle", key: "palette", displayName: "Colour palette", default: false }
];
function viewOptions(config) {
  const shouldHide = () => config.get("layout") !== "grid";
  const gridOptions = [
    { type: "dropdown", key: "gridRatio", displayName: "Aspect ratio", default: "1:1", shouldHide, options: { "1:1": "Square (1:1)", "3:4": "Portrait (3:4)", "2:3": "Portrait (2:3)", "4:3": "Landscape (4:3)", "3:2": "Landscape (3:2)", "16:9": "Wide (16:9)" } },
    { type: "dropdown", key: "gridFit", displayName: "Image fit", default: "contain", shouldHide, options: { contain: "Fit (show whole image)", cover: "Fill (crop to frame)" } }
  ];
  const captionMode = () => config.get("captionMode");
  const captionOptions = [
    { type: "dropdown", key: "captionMode", displayName: "Lightbox caption", default: "off", options: { off: "Off", one: "One property", two: "Two properties" } },
    { type: "property", key: "captionProperty1", displayName: "Caption property 1", placeholder: "Choose property", shouldHide: () => captionMode() !== "one" && captionMode() !== "two" },
    { type: "property", key: "captionProperty2", displayName: "Caption property 2", placeholder: "Choose property", shouldHide: () => captionMode() !== "two" }
  ];
  return [...options.slice(0, 3), ...gridOptions, ...options.slice(3), ...captionOptions];
}
var VistoPlugin = class extends import_obsidian3.Plugin {
  onload() {
    this.registerBasesView(TYPE, { name: "Visto", icon: "lucide-images", factory: (controller, container) => new VistoView(controller, container), options: viewOptions });
  }
  onunload() {
    forgetDimensions();
  }
};
