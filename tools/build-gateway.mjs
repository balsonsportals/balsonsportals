/* Joins the dictionary, the checks, the payroll sums and the six gateway parts into the one file that is pasted into Apps Script.
 * Use: node tools/build-gateway.mjs TEST|LIVE owner@example.com outputFile letterheadFile
 * The owner's address and the company letterhead are given here and are not written in the public repository. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const home = join(dirname(fileURLToPath(import.meta.url)), '..');
export function buildGateway(environment, owner, letterhead = null) {
  if (!['TEST', 'LIVE'].includes(environment)) throw new Error('Say TEST or LIVE.');
  if (!/^[\w.+-]+@[\w.-]+$/.test(owner || '')) throw new Error('Give the Google address that will own this environment.');
  const read = f => readFileSync(join(home, f), 'utf8');
  return [
    `/**
 * BALSONS Enterprise Command Portal v2027: gateway for ${environment}
 *
 * This one script checks every sign-in, keeps the four databases and vaults, and answers all four portals.
 *
 * FOUR STEPS, signed in to Google as ${owner}
 *  1. script.google.com > New project. Name it "BALSONS Gateway ${environment}".
 *  2. Delete what is in Code.gs, paste this whole file, and press Save.
 *  3. Choose setupFreshEnvironment beside the Run button, press Run, and allow access. The Execution log shows the setup report and the one-time code.
 *  4. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Press Deploy and copy the address that ends in /exec.
 *
 * To update later: paste the new file, then Deploy > Manage deployments > Edit > New version. Do not make another "New deployment".
 * New columns are added to the databases by the script itself at its first use.
 * Other functions to run by hand: resetAdminPin (lost Admin PIN), dailyBackup${environment === 'TEST' ? ', restoreOneBackup (TEST only)' : ''}.
 * No PIN, key, database address or folder ID is written in this file.
 */
const ENVIRONMENT = '${environment}';
const OWNER_EMAIL = '${owner.toLowerCase()}';
/* Company details for the printed documents. */
const LETTERHEAD = ${JSON.stringify(letterhead)};
`,
    read('shared/dictionary.js'), read('shared/checks.js'), read('shared/payroll.js'),
    ...['1_setup', '2_data', '3_signin', '4_web', '5_rules', '6_hr'].map(n => read(`gateway/src/${n}.gs`))
  ].join('\n');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , environment, owner, out, letterhead] = process.argv;
  if (!letterhead) throw new Error('Give the file with the company letterhead, so that the printed documents are complete.');
  const text = buildGateway(environment, owner, JSON.parse(readFileSync(letterhead, 'utf8')));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text);
  console.log(`${out}: ${Math.round(text.length / 1024)} KB`);
}
