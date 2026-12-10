# Visto

*The art of looking.*

![Visto](images/visto.png)

Visto is an image gallery for Obsidian Bases. Turn your notes into visual collections, arrange them in different ways and look a little closer.

I built Visto for Atlas, my personal study of art, design and history. Over time, my notes became a collection of photographs, paintings, posters, book covers and other curious things. I wanted a way to wander through them as naturally as I might browse a book or lay photographs out on a desk.

Collecting and looking are two different things. Visto makes more room for the latter.

By WOOD OFFICE.

## Use

1. Open or create an Obsidian Base.
2. Add a Visto gallery view.
3. Choose the property containing your images.
4. Select a layout and adjust it to suit your collection.

Your existing Base filters, sorting and grouping determine what appears in the gallery. No new folders, databases or special note formats are required.

## Arrange

Different collections benefit from different ways of looking.

- **Waterfall.** A flowing gallery that preserves the proportions of your images. Suited to mixed collections of art, design and photography.
- **Justified.** Even rows of images with their original proportions. Inspired by photographic contact sheets.
- **Grid.** Consistent thumbnails for portraits, book covers, specimens and other structured collections. Choose the frame's proportions, and whether images fit inside it or fill it.

Adjust image size, spacing, corner radius and whether titles and selected properties appear beneath each image.

## Look closer

Open an image to study it without leaving your collection.

- View images full-screen.
- Zoom and pan.
- Move between images with the arrow keys, or swipe sideways on a trackpad.
- Browse the filmstrip to jump through the collection.
- Show one or two properties, such as the maker and the date, as a caption.
- Open the note behind the image.
- Return to where you were in the gallery.

## Colour

Every image contains a palette.

Turn on **Colour palette** in the view's settings, and Visto shows five representative colours beside each image you open. Click a colour to copy its HEX value.

Colours are sampled on your device. Images from the web are sampled only when their website allows it.

## Make connections

Because Visto is built on Obsidian Bases, the same collection can be viewed in different ways.

A collection of artworks can be arranged by artist, period or movement. Photographs can be grouped by place. Typefaces can be explored by designer, foundry or classification.

The notes remain the same. Only the way you look at them changes.

## Publico and Visto

Publico finds openly licensed images and keeps their source, licence and credit with your notes. Visto gives you a place to explore them.

The plugins work independently, but complement one another.

## Privacy

Visto works locally, using your existing Obsidian notes and images. No account, telemetry or separate content database is required. Visto does not rewrite your notes or move your images.

Images stored in your vault never leave your device. If an image property holds a web address, Visto shows it only when you turn on **Allow remote images (HTTPS)** for that view. Your device then loads that image from its website, as a browser would. This setting is off by default.

## Support

Found a bug or something that doesn't feel quite right? Please [open an issue](https://github.com/woodoffice/obsidian-visto/issues).

## Development

Clone the repository and install its dependencies.

```
npm install
npm run build
npm run lint
npm test
```

`npm run verify` runs all of these and checks the release files. To test locally, copy `main.js`, `manifest.json` and `styles.css` into `.obsidian/plugins/visto/` in a separate development vault.

## Licence

MIT.

Made by WOOD OFFICE. Order makes room for wonder.
