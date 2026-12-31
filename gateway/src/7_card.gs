// ===========================================================================
// PART 7c. The public tool card, opened by the QR code on a tool
// ===========================================================================
/** The check code on the label of an item. shared/qr.js works out the same one. It comes from the record code, which only signed-in devices know, so nobody can go through the list by trying the numbers. */
function labelCode_(recordId) { return sha256_('tool|' + recordId).slice(0, 16).match(/../g).map(function (h) { return CODE_LETTERS[parseInt(h, 16) % 32]; }).join(''); }
/** What stands on the tool itself, and nothing else: never the stock, the bin, a price, a vendor, a note or the person who holds it. With photo: the picture that the store took. */
function toolCard_(b) {
  publicLimit_('tool_minute', 120, 60); publicLimit_('tool', 2400, 3600);
  const id = text_(b.id, 20).toUpperCase(), check = text_(b.check, 12).toUpperCase(), ids = /^[A-Z]{2,6}-\d{3,}$/.test(id) && check.length === 8 ? column_('Tools', 'itemId') : [];
  let t = null;
  ids.forEach(function (x, i) { if (x === id && !t) { const r = rowAt_('Tools', i + 2); if (same_(labelCode_(r.recordId), check)) t = r; } });
  if (!t) return { found: false };
  const file = vaultPhotos_(true, [id], {})[id];
  if (b.photo) { let image = ''; try { if (file) image = dataUrl_(DriveApp.getFileById(file).getBlob()); } catch (err) { /* the file is gone: the card keeps the typical picture */ } return { found: true, image: image }; }
  return { found: true, photo: !!file, tool: { itemId: t.itemId, name: t.name, category: t.category, spec: Q.forVendor(t.spec), status: t.status, cert: C.certState(t), certNo: t.certNo, agency: t.agency, certDueDate: t.certDueDate } };
}
