/* Builds the site that is published. Only the files listed here leave the repository.
 * Use: node tools/assemble.mjs TEST|LIVE outputFolder */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MANUAL, manualHtml } from './manual/page.mjs';

export const HOME = join(dirname(fileURLToPath(import.meta.url)), '..');
const FOLDERS = ['shared', 'libs', 'fonts', 'icons', 'help', 'photos', 'signin'];
const isPage = f => /\.(html|css|js)$/.test(f) || f === 'manifest.json';
const NOT_STORED = ['sw.js'];                                          // the browser keeps the helper itself
export const isHelp = f => /^help\/(pictures\/|[^/]+\.(html|pdf)$)|^photos\/[^/]+\.webp$|^signin\/(?!mark|word)[^/]+\.webp$|^libs\/reading\//.test(f);   // large: a page asks for those that it needs, see sw.js

export function walk(dir) { return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]); }

export function assemble(environment, out, gateway) {
  if (!['TEST', 'LIVE'].includes(environment)) throw new Error('Say TEST or LIVE.');
  const settings = JSON.parse(readFileSync(join(HOME, 'config', environment.toLowerCase() + '.json'), 'utf8')), address = gateway ?? settings.gateway;
  const languages = settings.languages;                              // of the registration form. Left out: all ten
  if (address && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(address)) throw new Error('The gateway address in config/' + environment.toLowerCase() + '.json must start with https://script.google.com/macros/s/ and end with /exec.');
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  readdirSync(HOME, { withFileTypes: true }).filter(e => e.isFile() && isPage(e.name)).forEach(e => cpSync(join(HOME, e.name), join(out, e.name)));
  FOLDERS.filter(f => existsSync(join(HOME, f))).forEach(f => cpSync(join(HOME, f), join(out, f), { recursive: true }));
  // Both sites can be installed on one phone. The name under the icon must tell them apart.
  if (environment === 'TEST') { const f = join(out, 'manifest.json'), m = JSON.parse(readFileSync(f, 'utf8')); writeFileSync(f, JSON.stringify({ ...m, name: 'TEST ' + m.name, short_name: 'TEST ' + m.short_name }, null, 2) + '\n'); }
  const files = () => walk(out).map(f => relative(out, f).replace(/\\/g, '/')).filter(f => !NOT_STORED.includes(f)).sort(), stored = () => files().filter(f => !isHelp(f));
  if (existsSync(join(HOME, 'help', 'pictures.js'))) writeFileSync(join(out, 'help', MANUAL), manualHtml());
  const mark = f => createHash('sha256').update(readFileSync(join(out, f))).digest('hex').slice(0, 10); const marks = list => JSON.stringify(Object.fromEntries(list.map(f => [f, mark(f)])), null, 1);
  const hash = createHash('sha256').update(environment + address + (languages || ''));
  files().filter(f => f !== 'config.js').concat('sw.js').forEach(f => hash.update(f).update(readFileSync(join(out, f))));
  const version = '2027.30.' + hash.digest('hex').slice(0, 8);
  writeFileSync(join(out, 'config.js'), `self.BALSONS_CONFIG = ${JSON.stringify({ environment, gateway: address, version, languages })};\n`);
  const sw = readFileSync(join(out, 'sw.js'), 'utf8').replace('__VERSION__', version).replace("{ '__FILES__': '' }", marks(stored())).replace("{ '__HELP__': '' }", marks(files().filter(isHelp)));
  writeFileSync(join(out, 'sw.js'), sw);
  return { version, files: stored(), help: files().filter(isHelp) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = assemble(process.argv[2], process.argv[3]);
  console.log(`${process.argv[2]} site ${r.version}: ${r.files.length} files in ${process.argv[3]}`);
}
