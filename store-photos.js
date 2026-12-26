/* BALSONS v2027 Store Portal: the typical pictures of the tools, one for each kind of tool. The pictures lie in photos/, and photos/photos.js says which item shows which one.
 * An item is found by a mark of its name, so that the public files hold no list of the store. After a new name an item shows no picture rather than a wrong one. */
(function (root) {
  'use strict';
  /** The mark of an item name: 53 bits, as letters and digits. Small and capital letters and spaces make no difference. */
  function mark(name) {
    const s = String(name || '').toLowerCase().replace(/\s+/g, ' ').trim(); let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return 'n' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  const all = () => root.BALSONS_PHOTOS || { kinds: {}, items: {} };
  /** The typical picture for an item: { file, title, by, licence, page }, or null when there is no correct one. */
  function of(name) { const P = all(), k = P.items[mark(name)], x = k && P.kinds[k]; return x ? { file: 'photos/' + k + '.webp', title: x[0], by: x[1], licence: x[2], page: x[3] } : null; }
  const files = () => Object.keys(all().kinds).map(k => 'photos/' + k + '.webp');
  const api = { mark: mark, of: of, files: files };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.BALSONS_TYPICAL = api;
})(typeof globalThis === 'object' ? globalThis : this);
