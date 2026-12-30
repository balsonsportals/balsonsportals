/* links.html is public: it leads to every portal, LIVE and TEST, and names nothing else. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME } from '../tools/assemble.mjs';

test('the public page of links leads to all portals and names no database, script or folder', () => {
  const html = readFileSync(join(HOME, 'links.html'), 'utf8'), links = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map(m => m[1]), pages = ['', 'hr.html', 'gate.html', 'store.html', 'purchase.html', 'expense.html'];
  assert.deepEqual(links, ['/balsonsportals/', '/balsonsportals/test/'].flatMap(b => pages.map(p => b + p)));
  pages.forEach(p => assert.ok(existsSync(join(HOME, p || 'index.html')), p));
  assert.doesNotMatch(html, /google\.com|spreadsheets|<script/i);
});
