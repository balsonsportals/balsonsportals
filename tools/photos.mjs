/* Writes photos/photos.js: which item of the Store shows which typical picture, with the maker and the licence of each picture.
 * Use: node tools/photos.mjs linkFile.json
 * The link file is private (it holds item names) and stays outside the repository: { kinds: { key: { title, by, licence, page } }, items: { "item name": key } }.
 * Every key needs a picture photos/<key>.webp, 480 x 480, the tool alone on white. */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { HOME } from './assemble.mjs';

const { mark } = createRequire(import.meta.url)('../store-photos.js');
const FREE = /^(CC0|CC BY(-SA)? \d\.\d( de)?|Public domain)$/;
/** The two libraries that show the maker and the licence of each picture. */
export const PAGE = /^https:\/\/(commons\.wikimedia\.org\/|www\.flickr\.com\/photos\/)/;

/** A drawing that the owner gave for the Store: it has no page of its own. */
export const DRAWN = 'Drawing';

/** The text of photos/photos.js. Stops when a picture is missing, has no maker, or may not be used in a business. */
export function photoList(links, has) {
  const kinds = {}, items = {}, bad = [];
  Object.entries(links.kinds).sort(([a], [b]) => a < b ? -1 : 1).forEach(([k, x]) => {
    if (!/^[a-z0-9-]+$/.test(k) || !has(k)) bad.push(k + ': no picture');
    if (!x.title || !x.by || !(x.licence === DRAWN ? !x.page : FREE.test(x.licence) && PAGE.test(x.page))) bad.push(k + ': the title, the maker, a free licence or the page is missing');
    kinds[k] = [x.title, x.by, x.licence, x.page || ''];
  });
  Object.entries(links.items).map(([name, k]) => { if (!kinds[k]) bad.push(k + ': an item needs this kind'); return [mark(name), k]; }).sort(([a], [b]) => a < b ? -1 : 1).forEach(([m, k]) => { if (items[m] && items[m] !== k) bad.push(k + ': two items have the same mark'); items[m] = k; });
  if (bad.length) throw new Error(bad.join('\n'));
  const lines = o => Object.entries(o).map(([k, v]) => JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n');
  return '/* Made by tools/photos.mjs. kinds: title, maker, licence and page of each picture. items: the mark of an item name (see store-photos.js) and its picture. */\nself.BALSONS_PHOTOS = { kinds: {\n' + lines(kinds) + '\n}, items: {\n' + lines(items) + '\n} };\n';
}
if (process.argv[1] && process.argv[1].endsWith('photos.mjs')) {
  const links = JSON.parse(readFileSync(process.argv[2], 'utf8')), dir = join(HOME, 'photos');
  writeFileSync(join(dir, 'photos.js'), photoList(links, k => existsSync(join(dir, k + '.webp'))));
  const spare = readdirSync(dir).filter(f => f.endsWith('.webp') && !links.kinds[f.slice(0, -5)]);
  console.log(Object.keys(links.kinds).length + ' pictures for ' + Object.keys(links.items).length + ' item names.' + (spare.length ? ' Not used: ' + spare.join(', ') : ''));
}
