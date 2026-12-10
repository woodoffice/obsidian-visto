import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imagePath, propertyId, remoteImageUrl, resolveImage, selectedImageProperty } from '../src/image.ts';
import { captionField, captionText, joinCaption } from '../src/caption.ts';

void test('image paths come from wikilinks, embeds and Markdown links', () => {
  assert.equal(imagePath('[[90 Assets/Mona Lisa.jpg]]'), '90 Assets/Mona Lisa.jpg');
  assert.equal(imagePath('![[cover.png|300]]'), 'cover.png');
  assert.equal(imagePath('![alt](<images/a b.webp>)'), 'images/a b.webp');
  assert.equal(imagePath('notes/readme.md'), undefined);
  assert.equal(imagePath('https://example.org/a.jpg'), undefined);
});

void test('remote images must be plain HTTPS', () => {
  assert.equal(remoteImageUrl('https://example.org/a.jpg'), 'https://example.org/a.jpg');
  assert.equal(remoteImageUrl('http://example.org/a.jpg'), undefined);
  assert.equal(remoteImageUrl('https://user:pw@example.org/a.jpg'), undefined);
});

void test('remote images are reported as blocked unless allowed', () => {
  const none = () => undefined;
  assert.deepEqual(resolveImage(['https://example.org/a.jpg'], none, false), { remoteBlocked: true });
  assert.equal(resolveImage(['https://example.org/a.jpg'], none, true).image?.src, 'https://example.org/a.jpg');
});

void test('local images win and percent-encoded paths are decoded', () => {
  const local = (path: string) => (path === 'a b.png' ? { src: 'app://a', key: 'a b.png:1', remote: false } : undefined);
  assert.equal(resolveImage(['[[a%20b.png]]'], local, false).image?.key, 'a b.png:1');
});

void test('property ids default to note properties', () => {
  assert.equal(propertyId('cover'), 'note.cover');
  assert.equal(propertyId('formula.thumb'), 'formula.thumb');
  assert.equal(propertyId('note.'), undefined);
  assert.equal(selectedImageProperty(undefined, 'image'), 'note.image');
  assert.equal(selectedImageProperty(null, null), 'note.cover');
});

void test('captions read links as their labels and credit makers', () => {
  assert.equal(captionText('[[People/Claude Monet|Monet]]'), 'Monet');
  assert.equal(captionText('[[People/Claude Monet]]'), 'Claude Monet');
  assert.equal(captionText(['a', 'b']), 'a, b');
  assert.equal(captionField('note.makers', 'Monet'), 'by Monet');
  assert.equal(captionField('note.year', '1872'), '1872');
  assert.equal(joinCaption(['1872', '', '1872', 'by Monet']), '1872 · by Monet');
});
