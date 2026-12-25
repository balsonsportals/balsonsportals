/* Makes the page that turns the filled workbook "Starting records" into one file for the HR Portal. One file, no internet, nothing is sent.
 * Use: node tools/opening/page.mjs output.html */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { logo } from '../manual/page.mjs';
const HOME = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), code = f => readFileSync(join(HOME, f), 'utf8').replace(/<\/script/gi, '<\\/script');

export const page = () => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">
<title>BALSONS starting records</title>
<style>
body{font:16px/1.5 "Segoe UI",Arial,sans-serif;color:#0f172a;background:#f1f5f9;margin:0}
main{max-width:860px;margin:0 auto;padding:24px 16px 60px}
header{display:flex;gap:16px;align-items:center;margin-bottom:16px}
h1{font-size:24px;margin:0;color:#003b47}h2{font-size:18px;margin:0 0 8px;color:#003b47}
section{background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:18px;margin:0 0 16px}
label{display:block;font-weight:600;margin:0 0 4px}input{font:inherit;min-height:44px;max-width:100%;box-sizing:border-box}
input[type=month],input[type=text]{border:1px solid #64748b;border-radius:6px;padding:6px 10px}
button{font:inherit;font-weight:600;min-height:44px;padding:8px 20px;border:0;border-radius:6px;background:#003b47;color:#fff;cursor:pointer}
button:focus-visible,input:focus-visible{outline:3px solid #f59e0b;outline-offset:2px}
table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:6px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top}td.n{text-align:right;font-variant-numeric:tabular-nums}
.bad{border-left:6px solid #b91c1c}.good{border-left:6px solid #15803d}small{color:#475569}.wide{overflow-x:auto}
</style></head><body><main>
<header><img src="${logo()}" alt="BALSONS" width="135" height="58"><div><h1>Starting records for LIVE</h1><small>This page works without internet. Your workbook stays on this computer.</small></div></header>
<section><h2>1. Choose the filled workbook</h2><label for="book">BALSONS_Starting_Records.xlsx</label><input type="file" id="book" accept=".xlsx">
<p><label for="pay">First month whose wages are calculated in LIVE</label><input type="month" id="pay"><br><small>Needed only when a daily worker has an opening balance.</small></p></section>
<div id="out" aria-live="polite"></div>
</main>
<script>${['shared/dictionary.js', 'shared/checks.js', 'shared/payroll.js', 'tools/opening/convert.js'].map(code).join('\n</script>\n<script>')}</script>
<script>
(function () {
  'use strict';
  var O = BALSONS_OPENING, $ = function (id) { return document.getElementById(id); }, esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var number = function (n) { return Number(n).toLocaleString('en-IN'); }, made = null;
  $('pay').value = BALSONS_CHECKS.todayIndia().slice(0, 7);
  async function run() {
    var f = $('book').files[0], out = $('out'); made = null; if (!f) { out.innerHTML = ''; return; }
    try {
      var r = O.convert(await O.readBook(new Uint8Array(await f.arrayBuffer())), { environment: 'LIVE', payMonth: $('pay').value }); made = r.file;
      if (r.problems.length) {
        out.innerHTML = '<section class="bad"><h2>2. Correct these ' + r.problems.length + ' points in the workbook</h2><p>No file was made. Correct the lines in Excel, save the workbook, and choose it again.</p><div class="wide"><table><tr><th>Sheet</th><th>Row</th><th>What is wrong</th></tr>' + r.problems.slice(0, 300).map(function (p) { return '<tr><td>' + esc(p.sheet) + '</td><td>' + (p.row || '') + '</td><td>' + esc(p.message) + '</td></tr>'; }).join('') + '</table></div></section>';
        return;
      }
      out.innerHTML = '<section class="good"><h2>2. Compare these totals with your papers</h2><table>' + r.summary.map(function (s) { return '<tr><td>' + esc(s[0]) + '</td><td class="n">' + number(s[1]) + '</td></tr>'; }).join('') + '<tr><th>Records in the file</th><td class="n"><b>' + number(r.records) + '</b></td></tr></table><p><small>The HR Portal must report this same number after the import.</small></p></section>' +
        (r.given.length ? '<section><h2>New employee IDs</h2><p>These workers had no ID in the workbook.</p><div class="wide"><table>' + r.given.map(function (w) { return '<tr><td>' + esc(w[0]) + '</td><td>' + esc(w[1]) + '</td></tr>'; }).join('') + '</table></div></section>' : '') +
        '<section><h2>3. Save the file and import it</h2><button type="button" id="save">Save the file</button><ol><li>Open the LIVE site and sign in as HR.</li><li>In the menu open <b>Backup, import and clear</b>.</li><li>Under <b>Import a backup file</b> choose the saved file, type IMPORT and the PIN of the HR seat, and press <b>Import</b>.</li><li>Delete the saved file afterwards. It holds full identity and bank numbers.</li></ol></section>';
      $('save').onclick = function () { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(made)], { type: 'application/json' })); a.download = 'BALSONS_Starting_Records_for_HR.json'; a.click(); };
    } catch (e) { out.innerHTML = '<section class="bad"><h2>The workbook could not be read</h2><p>' + esc(e.message) + '</p></section>'; }
  }
  $('book').onchange = run; $('pay').onchange = run;
})();
</script></body></html>
`;
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { writeFileSync(process.argv[2], page()); console.log(process.argv[2]); }
