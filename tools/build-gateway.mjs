/* Joins the dictionary, the checks, the sums and the gateway sources into seven files that are pasted into Apps Script.
 * They are seven because a phone and some file viewers copy no more than 100,000 characters at a time.
 * Use: node tools/build-gateway.mjs TEST|LIVE owner@example.com outputFolder letterheadFile [firstNumbers]
 * firstNumbers: where a series goes on after papers that exist already, for example '{"BHLS-CHL-26-27-":58}'
 * The owner's address and the company letterhead are given here and are not written in the public repository. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const home = join(dirname(fileURLToPath(import.meta.url)), '..');
/* What a line at the top of a file uses must stand in the same file or in an earlier one. 4_web comes last, because its list of actions names functions of all the others. */
const PARTS = [['Code', ['shared/dictionary.js', 'shared/checks.js', 'shared/stock.js']], ['Part2', ['shared/payroll.js', 'shared/purchase.js', 'gateway/src/1_setup.gs', 'gateway/src/2_data.gs', 'gateway/src/9_live.gs']],
  ['Part3', ['gateway/src/3_signin.gs', 'gateway/src/5_rules.gs', 'gateway/src/7_card.gs', 'gateway/src/8_gate.gs', 'gateway/src/8_newrows.gs', 'gateway/src/9_admin.gs']], ['Part4', ['shared/vendor.js', 'gateway/src/6_hr.gs', 'gateway/src/8_vendor.gs']],
  ['Part5', ['gateway/src/7_store.gs', 'gateway/src/7_tools.gs', 'gateway/src/8_purchase.gs']], ['Part6', ['shared/expense.js', 'gateway/src/6_hr_data.gs', 'gateway/src/8_sheets.gs']], ['Part7', ['gateway/src/8_reading.gs', 'gateway/src/8_expense.gs', 'gateway/src/4_web.gs']]];
const COPY_LIMIT = 95000;
/* The number series that the server gives out, as they stand in the counters. Item codes find their own next number. */
const SERIES = Object.entries(createRequire(import.meta.url)('../shared/dictionary.js').SERIES).filter(([k]) => k !== 'ITEM').map(([, s]) => new RegExp('^' + s.text.replace('{FY}', '\\d\\d-\\d\\d').replace('{CAT}', '[MDC]') + '$'));
/** The seven files in their order: [{ name, text }]. */
export function buildGateway(environment, owner, letterhead = null, firstNumbers = {}) {
  if (!['TEST', 'LIVE'].includes(environment)) throw new Error('Say TEST or LIVE.');
  if (!/^[\w.+-]+@[\w.-]+$/.test(owner || '')) throw new Error('Give the Google address that will own this environment.');
  for (const [p, n] of Object.entries(firstNumbers)) if (!SERIES.some(re => re.test(p)) || !Number.isInteger(n) || n < 1 || n > 9999) throw new Error(`${p}${n} is not the first number of a known series.`);
  const read = f => readFileSync(join(home, f), 'utf8');
  const head = `/**
 * BALSONS Enterprise Command Portal v2027: gateway for ${environment}
 *
 * This script checks every sign-in, keeps the five databases and six vaults, and answers all six portals.
 *
 * FOUR STEPS, signed in to Google as ${owner}
 *  1. script.google.com > New project. Name it "BALSONS Gateway ${environment}".
 *  2. Delete what is in Code.gs and paste this file, Part 1. Press + beside Files, choose Script, name it Part2, and paste Part 2 there. Do the same for Part3 to Part7. Press Save.
 *  3. Open Part2, choose setupFreshEnvironment beside the Run button, press Run, and allow access. The Execution log shows the setup report and the one-time code.
 *  4. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Press Deploy and copy the address that ends in /exec.
 *
 * To update later: paste the new parts into the same files, then Deploy > Manage deployments > Edit > New version. Do not make another "New deployment".
 * New columns are added to the databases by the script itself at its first use.
 * Other functions to run by hand: resetAdminPin (lost Admin PIN), dailyBackup, checkEverything (reads and reports only), tryBackups (opens copies of the backups and throws them away), sheetsOn (every edit in Google Sheets is checked and saved like an entry of Admin), sheetsOff, restoreOneBackup (puts a backup in use${environment === 'TEST' ? '' : '. In LIVE it stops unless the owner has named the backup and typed the words of the day'}).
 * No PIN, key, database address or folder ID is written in this file.
 */
const ENVIRONMENT = '${environment}';
const OWNER_EMAIL = '${owner.toLowerCase()}';
/* Company details for the printed documents. */
const LETTERHEAD = ${JSON.stringify(letterhead)};
/* The first number to give out in a series that goes on after papers that exist already. */
const FIRST_NUMBERS = ${JSON.stringify(firstNumbers)};
`;
  return PARTS.map(([name, files], i) => {
    const mark = `PART ${i + 1} OF ${PARTS.length}`, text = [`// ${mark}: paste into the file ${name}.gs`, ...(i ? [] : [head]), ...files.map(read), `// END OF ${mark}\n`].join('\n');
    if (text.length > COPY_LIMIT) throw new Error(`${name} has ${text.length} characters. Move a source file to another part.`);
    return { name, text };
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , environment, owner, out, letterhead, first] = process.argv;
  if (!letterhead) throw new Error('Give the file with the company letterhead, so that the printed documents are complete.');
  mkdirSync(out, { recursive: true });
  buildGateway(environment, owner, JSON.parse(readFileSync(letterhead, 'utf8')), JSON.parse(first || '{}')).forEach((p, i) => {
    const file = join(out, `BALSONS_Gateway_${environment}_Part${i + 1}.txt`); writeFileSync(file, p.text); console.log(`${file}: ${p.text.length} characters`);
  });
}
