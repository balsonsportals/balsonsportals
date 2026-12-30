# Look of the database sheets

A small Apps Script project of its own, "BALSONS Database Look", in the owner's Google account. It is not part of the gateway and needs no change in it.

It joins, in this order: `const BOOKS = { TEST: { admin, hr, gate, store, expense }, LIVE: { ... } };` with the private sheet IDs (never in this repository), `shared/dictionary.js`, `plan.js`, `logo.js`, `look.gs`.

It joins with the text of the running gateway version. A new table needs a line in ABOUT, a new status word a place in WORDS (plan.js).

It changes only the look. Never add to it: a row above the headings, merged cells in a table, a changed number format, a filter or a sort, or a checkbox. The gateway finds records by row and column, and the audit log depends on the order of its rows.
