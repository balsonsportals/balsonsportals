/* Builds the site that is published. Only the files listed here leave the repository.
 * Use: node tools/assemble.mjs TEST|LIVE outputFolder */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const HOME = join(dirname(fileURLToPath(import.meta.url)), '..');
const FOLDERS = ['shared', 'libs', 'fonts', 'icons', 'help'];
const isPage = f => /\.(html|css|js)$/.test(f) || f === 'manifest.json';
const NOT_STORED = ['sw.js'];                                          // the browser keeps the helper itself

export function walk(dir) { return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]); }

export function assemble(environment, out, gateway) {
  if (!['TEST', 'LIVE'].includes(environment)) throw new Error('Say TEST or LIVE.');
  const address = gateway ?? JSON.parse(readFileSync(join(HOME, 'config', environment.toLowerCase() + '.json'), 'utf8')).gateway;
  if (address && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(address)) throw new Error('The gateway address in config/' + environment.toLowerCase() + '.json must start with https://script.google.com/macros/s/ and end with /exec.');
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  readdirSync(HOME, { withFileTypes: true }).filter(e => e.isFile() && isPage(e.name)).forEach(e => cpSync(join(HOME, e.name), join(out, e.name)));
  FOLDERS.filter(f => existsSync(join(HOME, f))).forEach(f => cpSync(join(HOME, f), join(out, f), { recursive: true }));
  const files = () => walk(out).map(f => relative(out, f).replace(/\\/g, '/')).filter(f => !NOT_STORED.includes(f)).sort();
  const hash = createHash('sha256').update(environment + address);
  files().filter(f => f !== 'config.js').concat('sw.js').forEach(f => hash.update(f).update(readFileSync(join(out, f))));
  const version = '2027.12.' + hash.digest('hex').slice(0, 8);
  writeFileSync(join(out, 'config.js'), `self.BALSONS_CONFIG = ${JSON.stringify({ environment, gateway: address, version })};\n`);
  const sw = readFileSync(join(out, 'sw.js'), 'utf8').replace('__VERSION__', version).replace("['__FILES__']", JSON.stringify(files(), null, 1));
  writeFileSync(join(out, 'sw.js'), sw);
  return { version, files: files() };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = assemble(process.argv[2], process.argv[3]);
  console.log(`${process.argv[2]} site ${r.version}: ${r.files.length} files in ${process.argv[3]}`);
}
