# BALSONS Enterprise Command Portal v2027

The pages, the Google gateway script and the tests of the BALSONS portals. This repository is public. It holds no records, PINs, keys, database addresses or project documents.

**State:** Phase 1, the shared core. `index.html` is a sign-in and check page. The four portals follow in later phases.

| Path | Contents |
|---|---|
| `index.html`, `check.js`, `check.css` | Sign-in and the check page of Phase 1 |
| `balsons-ent-suite.js`, `.css` | Sign-in screens, toolbar, windows and design used by every portal |
| `shared/` | Field dictionary, field checks, offline storage, session, waiting entries, QR codes and printing |
| `gateway/src/` | The Google Apps Script gateway, in four parts |
| `config/` | The published gateway address for TEST and for LIVE |
| `libs/`, `fonts/`, `icons/` | Stored copies, so that nothing loads from another site |
| `tools/`, `tests/`, `.github/workflows/` | Building, checking and publishing |

## Work on it

```
npm ci
npm run scan          # secrets, personal data, outside links, field names, offline files
npm test              # gateway, shared parts and pages
npm run site          # builds the TEST site in dist/
node tools/build-gateway.mjs TEST owner@example.com gateway.local.gs
```

The tests run the gateway in an imitation of Google (`tests/google-emulator.mjs`). They do not prove that a version works in Google itself. That is tried in the TEST environment.

## Rules

- Every field is defined once, in `shared/dictionary.js`. The gateway and the pages read it from there.
- A table can be written only after its rules are built. `OPEN_TABLES` in `gateway/src/4_web.gs` lists those tables.
- Use invented names and numbers in tests. `npm run scan` stops anything that looks real.
- A change goes to `test` first and is published under `/test/`, which uses the TEST gateway. After approval it goes to `main`, which is the live site.
- Update the gateway before the pages that need it. Use a new version of the same deployment, never a new deployment.
