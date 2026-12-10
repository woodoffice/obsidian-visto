import { Plugin } from 'obsidian';
import type { BasesAllOptions, BasesOptions, BasesViewConfig } from 'obsidian';
import { forgetDimensions, TYPE, VistoView } from './view';

const options: BasesOptions[] = [
  { type: 'property', key: 'imageProperty', displayName: 'Image property', default: 'note.cover' },
  { type: 'toggle', key: 'remoteImages', displayName: 'Allow remote images (HTTPS)', default: false },
  { type: 'dropdown', key: 'layout', displayName: 'Layout', default: 'waterfall', options: { waterfall: 'Waterfall (vertical)', justified: 'Justified (horizontal)', grid: 'Grid' } },
  { type: 'slider', key: 'size', displayName: 'Image size', default: 220, min: 80, max: 480, step: 10 },
  { type: 'slider', key: 'spacing', displayName: 'Gutter', default: 12, min: 0, max: 36, step: 2 },
  { type: 'slider', key: 'radius', displayName: 'Corner radius', default: 0, min: 0, max: 24, step: 2 },
  { type: 'toggle', key: 'titles', displayName: 'Show titles', default: true },
  { type: 'toggle', key: 'properties', displayName: 'Show selected properties', default: false },
  { type: 'dropdown', key: 'filmstrip', displayName: 'Filmstrip', default: 'auto', options: { auto: 'Auto', always: 'Always', off: 'Off' } },
  { type: 'toggle', key: 'palette', displayName: 'Colour palette', default: false },
];

function viewOptions(config: BasesViewConfig): BasesAllOptions[] {
  const shouldHide = () => config.get('layout') !== 'grid';
  const gridOptions: BasesOptions[] = [
    { type: 'dropdown', key: 'gridRatio', displayName: 'Aspect ratio', default: '1:1', shouldHide, options: { '1:1': 'Square (1:1)', '3:4': 'Portrait (3:4)', '2:3': 'Portrait (2:3)', '4:3': 'Landscape (4:3)', '3:2': 'Landscape (3:2)', '16:9': 'Wide (16:9)' } },
    { type: 'dropdown', key: 'gridFit', displayName: 'Image fit', default: 'contain', shouldHide, options: { contain: 'Fit (show whole image)', cover: 'Fill (crop to frame)' } },
  ];
  const captionMode = () => config.get('captionMode');
  const captionOptions: BasesOptions[] = [
    { type: 'dropdown', key: 'captionMode', displayName: 'Lightbox caption', default: 'off', options: { off: 'Off', one: 'One property', two: 'Two properties' } },
    { type: 'property', key: 'captionProperty1', displayName: 'Caption property 1', placeholder: 'Choose property', shouldHide: () => captionMode() !== 'one' && captionMode() !== 'two' },
    { type: 'property', key: 'captionProperty2', displayName: 'Caption property 2', placeholder: 'Choose property', shouldHide: () => captionMode() !== 'two' },
  ];
  return [...options.slice(0, 3), ...gridOptions, ...options.slice(3), ...captionOptions];
}

export default class VistoPlugin extends Plugin {
  onload(): void {
    this.registerBasesView(TYPE, { name: 'Visto', icon: 'lucide-images', factory: (controller, container) => new VistoView(controller, container), options: viewOptions });
  }

  onunload(): void {
    forgetDimensions();
  }
}
