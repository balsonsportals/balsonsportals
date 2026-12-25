/* Feature check of Document 05: a release stops when a feature of Document 06 or a requirement of Document 02 has no test.
 * The tests themselves must all pass before anything is published, so a number in the name of a test is a number with a passing test.
 * What only a person, a phone or the real site can show is listed here by name, with the place where the result is written. Nothing else may be missing.
 * Use: node tools/coverage.mjs, or with --list for the tests of each number. */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const home = join(dirname(fileURLToPath(import.meta.url)), '..');
const COUNT = { ADM: 37, DOS: 6, HR: 36, PUB: 8, SHR: 16, GT: 26, ST: 27, NEW: 40, 'R-AC': 15, 'R-SH': 11, 'R-AD': 7, 'R-HR': 13, 'R-CE': 10, 'R-GT': 8, 'R-ST': 10, 'R-LK': 4, 'R-OF': 6, 'R-CL': 7, 'R-HO': 7, 'R-NF': 10, 'R-MN': 8, 'R-DP': 4 };
const PHASE8 = 'Phase 8: manual, PDFs and quick-cards, Gate G8';
/** number: how it is proven instead. */
export const BY_HAND = {
  'R-SH-01': 'This check', 'R-AC-15': 'The owner shows the setting of the Google account', 'R-HO-01': 'Opening the address of the site', 'R-HO-05': 'Rollback drill in TEST',
  'R-NF-01': 'Timed on the site phone', 'R-NF-02': 'Timed on 4G at the gate', 'R-NF-04': 'Timed in Google TEST', 'R-NF-05': 'Scans on the site phone', 'R-NF-07': 'Device test list',
  'R-NF-10': 'Not built. P1: the owner decides about a later date', 'NEW-40': PHASE8, ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(n => ['R-MN-0' + n, PHASE8]))
};
export const NUMBERS = Object.entries(COUNT).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => k + '-' + String(i + 1).padStart(2, '0')));
/** { number: [names of the tests] }. files: { name: text }. */
export function testsOf(files) {
  const hit = {};
  for (const [file, text] of Object.entries(files)) for (const m of text.matchAll(/^\s*(?:await )?test\((['"`])(.*?)\1, /gm))
    for (const n of m[2].matchAll(/((?:R-)?[A-Z]{2,3})-(\d\d)(?!\d)(?: to (?:R-)?[A-Z]{2,3}-(\d\d))?/g)) for (let i = +n[2]; i <= +(n[3] || n[2]); i++) (hit[n[1] + '-' + String(i).padStart(2, '0')] ||= []).push(file + ': ' + m[2]);
  return hit;
}
/** What is wrong: numbers without a test, numbers that do not exist, and numbers that wait for a person although a test proves them. */
export function problems(files, byHand = BY_HAND) {
  const hit = testsOf(files);
  return NUMBERS.filter(n => !hit[n] && !byHand[n]).map(n => n + ' has no test').concat(Object.keys(hit).filter(n => !NUMBERS.includes(n)).map(n => n + ' is in the name of a test, but not in the documents'), Object.keys(byHand).filter(n => hit[n]).map(n => n + ' has a test now. Take it off the list of what is proven by hand'));
}
export const testFiles = () => Object.fromEntries(readdirSync(join(home, 'tests')).filter(f => f.endsWith('.test.mjs')).map(f => [f, readFileSync(join(home, 'tests', f), 'utf8')]));
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = testFiles(), bad = problems(files), hit = testsOf(files);
  if (process.argv.includes('--list')) console.log(JSON.stringify(NUMBERS.map(n => ({ number: n, tests: hit[n] || [], byHand: BY_HAND[n] || '' })), null, 1));
  else if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; }
  else console.log(`${NUMBERS.length} numbers: ${NUMBERS.length - Object.keys(BY_HAND).length} have a test, ${Object.keys(BY_HAND).length} are proven by hand or come in Phase 8.`);
}
