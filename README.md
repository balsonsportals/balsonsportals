# BALSONS Enterprise Command Portal v2027

The pages, the Google gateway script and the tests of the BALSONS portals. This repository is public. It holds no records, PINs, keys, database addresses or project documents.

**State:** six portals: Admin, HR, Main Gate, Store, Purchase and Expense. LIVE is open since 27 December 2026 and runs 2027.33 with all six since 31 December 2026. 2027.27 brought the Expense Portal: the money of the site, daily expenses, bills and five reports, only for Admin (see "Expense Portal"). Since 2027.26 the portal checks every vendor bill and asks for a decision, learns from corrections after Admin has approved them, shows everything about one vendor on one page, has twelve vendor reports, and an edit in Google Sheets goes through the checks of the portals (see "Typing in Google Sheets"). Since 2027.25 the Purchase Portal reads the bills of vendors from photos and PDFs, and makes the order of goods that were bought before (see "Reading of bills").

| Path | Contents |
|---|---|
| `index.html`, `admin.js`, `admin.css` | The Admin Portal |
| `balsons-admin-dossier.js`, `.css` | The 360° Dossier and the search over all records |
| `hr.html`, `hr.css`, `hr.js`, `hr-main.js` | The HR Portal: dashboard, registrations, workers, certificates, leave, transfers, vacancies |
| `hr-muster.js`, `hr-pay.js`, `hr-contract.js`, `hr-help.js` | Attendance and man-days, payroll, contractors with work orders and bills, and the help in English and Hindi |
| `store.html`, `store.css`, `store.js`, `store-main.js` | The Store Portal: dashboard, catalogue and the page of one item |
| `store-issue.js`, `store-track.js`, `store-buy.js`, `store-tools.js`, `store-reports.js`, `store-papers.js`, `store-help.js` | Issue, returns, crew kits, tool passes and Gate entries; certificates, sites, counts, safety items, log and backup; quotes, hire and reorder; tools we have and tools to buy, stock verification and purchase requirements; the five tool reports; the printed papers; the help in English and Hindi |
| `gate.html`, `gate.css`, `gate.js`, `gate-main.js` | The Main Gate Portal: dashboard, reports, backup and reserved numbers |
| `gate-material.js`, `gate-challan.js`, `gate-people.js`, `gate-papers.js`, `gate-help.js` | Inward and outward; Challan v4 with returns in parts; workers, visitors, vehicles, contractors and who is inside; the printed papers; the help in English and Hindi |
| `purchase.html`, `purchase.css`, `purchase.js`, `purchase-main.js` | The Purchase Portal: dashboard, requirements and the parts that its screens share |
| `purchase-buy.js`, `purchase-orders.js`, `purchase-pay.js`, `purchase-read.js`, `purchase-other.js`, `purchase-records.js`, `purchase-vendor.js`, `purchase-help.js` | Enquiries and the comparison of quotes; orders with approval, changes and papers; deliveries, bills of vendors and payments; bills from photos and PDFs; goods and services that are not tools, and what the site asks for; vendors, spending, reports, log and backup; the page of one vendor and the learned rules; the help in English and Hindi |
| `admin-purchase.js`, `store-orders.js` | The orders in the Admin Portal (approval and quick screen), and the goods of an order in the Store Portal |
| `expense.html`, `expense.css`, `expense.js`, `expense-main.js` | The Expense Portal, only for Admin: the parts that its screens share, menu and search |
| `expense-entry.js`, `expense-money.js`, `expense-control.js`, `expense-costs.js`, `expense-reports.js`, `expense-help.js` | Entries and bills; site fund, wallets, advances, own money and cash counts; closing a day, regular payments, limits, log and backup; dashboard and cost intelligence; the five reports; the help in English and Hindi |
| `admin-expense.js` | The main figures of the Expense Portal on the command centre |
| `hr-register.html`, `hr-verify.html` and their `.js` | The public registration form in 10 languages and the public card check. The form does not ask for the employment category or the contractor: HR chooses them when it approves. The two pages can send, and can never read a stored record |
| `tool.html`, `tool.js`, `toolcard.css`, `shared/toolcard.js`, `gateway/src/7_card.gs` | The tool card. The QR code of a tool holds its address with a check code, so any phone camera opens it. Without a sign-in it shows the picture, name, size, number and certificate, and never stock, bin, price, vendor, notes or the person who holds the tool. The Scan window of every portal draws the same card with what that seat may see. Labels with the older code are still read inside the portals |
| `check.html`, `check.js`, `check.css` | The device check page |
| `links.html`, `links.css` | One public page with the links to all portals, LIVE and TEST. It never names a database, a script or a folder. The owner's page with the database links is private and stays out of this repository |
| `balsons-ent-suite.js`, `.css` | Sign-in screens, tools (scan, camera, sign, vault, links), windows and design used by every portal |
| `shared/` | Field dictionary, field checks, offline storage, session, waiting entries, QR codes, printing, `payroll.js` (all wage and bill sums, used by the pages and the gateway), `purchase.js` (all sums of orders, bills and due dates, used by both too), `invoice.js` (from the text and the QR code of a bill to its figures), `expense.js` (all balances and sums of the Expense Portal, used by both too), `expense-book.js` (its records as these sums read them), `xlsx.js` (makes an Excel file), `orders.js` (the papers and states of an order), `reports.js` (the five tool reports), `frame.js` (side menu, top line and phone keys, the same in all portals), `shell.js` (screens of a portal), `workspace.js` (forms, editing in the row, lists, history) and `documents.js` (ID card, slip, Challan v4, reports, labels) |
| `common-help.js`, `admin-help.js`, `hr-help.js`, `gate-help.js`, `store-help.js`, `purchase-help.js`, `expense-help.js` | Every help text in English and Hindi. The help tab, the manual and the PDFs are made from these files |
| `store-photos.js`, `photos/` | The typical pictures of the tools, with the maker and the licence of each one in `photos/photos.js`. `tools/photos.mjs` writes that file from a private link file. Item names never go into it |
| `help/` | The pictures of the help, the two manual PDFs and the five quick-cards. The offline manual is made from them when the site is built |
| `gateway/src/` | The Google Apps Script gateway, in parts. `5_rules.gs`, `6_hr.gs`, `7_store.gs`, `7_tools.gs`, `7_card.gs`, `8_gate.gs`, `8_purchase.gs` and `8_expense.gs` hold the rules of each table. `8_reading.gs` lets Google read a photo and saves goods that were bought before. `8_vendor.gs` holds the findings of a bill and the learned rules, `8_sheets.gs` and `8_newrows.gs` the typing in Google Sheets. `9_live.gs` holds the daily check, the trial of the backups and the way back to one. `tools/build-gateway.mjs` joins them into seven files |
| `config/` | The published gateway address for TEST and for LIVE |
| `libs/`, `fonts/`, `icons/` | Stored copies, so that nothing loads from another site. `libs/reading/` reads QR codes and PDFs and is loaded only when a bill is scanned. `icons/tab-<seat>-*.png` is the tab logo of a portal on its own colour, made by `tools/tab-icons.py` |
| `signin/`, `signin.css`, `shared/signin.js` | Sign-in pages: one picture for each portal (supplied by BALSONS) for PC and phone, the moving parts, and the lists of the two boxes. A device keeps only the picture of its own portal |
| `tools/`, `tests/`, `.github/workflows/` | Building, checking and publishing |

## Work on it

```
npm ci
npm run scan          # secrets, personal data, outside links, field names, offline files, and a test for every feature number
npm test              # gateway, shared parts and pages
npm run site          # builds the TEST site in dist/
node tools/build-gateway.mjs TEST owner@example.com gateway.local letterhead.json   # seven files to paste
```

For LIVE, when a series of papers goes on after papers that exist already, add its first number: `node tools/build-gateway.mjs LIVE owner@example.com gateway.local letterhead.json '{"BHLS-CHL-26-27-":58}'`

`tools/opening/` makes the workbook for the first workers and contractors, and the page that turns the filled workbook into one file for the import of the HR Portal. The page works without internet and sends nothing.

After a change of a screen or of a help text:

```
node tools/manual/shots.mjs            # takes all pictures again, or only: node tools/manual/shots.mjs hr:bills
node tools/manual/books.mjs            # makes the PDFs and the quick-cards again
```

The pictures come from an invented site (`tools/manual/data.mjs`). A test stops a version whose PDFs are older than its texts or pictures.

`letterhead.json` holds the company address, tax numbers and signatory for the printed documents. It is private and stays out of this repository. The pages receive it from the gateway after sign-in.

Every page of every paper has the box border of the letters of BALSONS: 0.5 pt, black, square, 7 mm from the edge of the paper (`shared/print.js`, and `hr-public.css` for the receipt of the registration). The text stays 10 mm from the edge, so a layout does not move. A document with `cards: true` (ID cards, labels, tags) has none. Chrome and Edge draw it; another browser prints the paper without it.

The tests run the gateway in an imitation of Google (`tests/google-emulator.mjs`). They do not prove that a version works in Google itself. That is tried in the TEST environment.

## Speed

Google itself needs about 1.4 seconds for every request, also for one that does nothing, and opening a database about 0.8 seconds more. So a request opens only the databases that it needs: what it must know about a seat and the idle time stand in the script settings, and only a request that holds the lock may keep them there. A sign-in and a save ask for the end of a table once and write the settings once (`withLock_`). On the device the key for work without internet is made after the portal has opened, news are fetched before notes for the audit log are sent, and an update loads only the files whose content changed (`sw.js`). `tests/speed.test.mjs` guards this.

## Lists of the sign-in page

- Admin sets the persons on duty of each seat under Seats and PINs (column Persons On Duty of the table Seats). The username is the one of the seat.
- The page is open to everybody. The gateway gives a list only to a device that proves an earlier sign-in to that seat with its device key (`signInLists_`). A device of Admin gets the lists of all seats, because Admin works on the pages of all departments. A new device gets nothing before the right PIN.
- The lists come with the ping of the page and with the sign-in, and stay on the device for work without internet. Until Admin has set names, the list holds the names that were used on this device.
- Nobody has to type. Each page shows its own seat, already chosen, and Admin as the second choice. A new device shows the name of the seat (Store) and sends it as the username. After the right PIN the gateway answers `choose` with the username and the names, without signing in, and the person confirms the name.
- Because a username is no longer needed, wrong PINs from new devices lock for 1, 5, 15, 60, 240 and then 1,440 minutes. A device that has signed in before has its own count, so a stranger cannot lock it out. Admin ends a lock with Unlock.
- A name that is not in the list can be typed. It stands in the audit log like every other name.

## Reading of bills

Google reads the photo of a bill in the account of the script. This is set up once for each script, by hand, before the new version is made:

1. Project Settings: show `appsscript.json`. Services: add "Drive API", version v3, name `Drive`.
2. In `appsscript.json` write these seven scopes into `oauthScopes` and save: `script.scriptapp`, `script.send_mail`, `drive`, `spreadsheets`, `script.container.ui`, `userinfo.email` (as before) and `script.external_request`. Without the list Google adds a scope that is not needed.
3. Run `tryReading` at once and allow "Connect to an external service". Until that is done the daily jobs do not run. The script uses it for one address only, the text of its own reading in Google Drive: `Drive.Files.export` of the service gives no more than the first 1,000 letters.
4. It says "The reading of bills works." Then make the new version.

## Expense Portal

- It has a database and a vault of its own and no seat. Only the Admin seat opens it. The server gives the other seats no record of it, and does not say that it exists.
- `shared/expense.js` works out every balance and sum, in paise. The page and the gateway run the same file. The tests compare it with sums that were worked out by hand.
- Money given to a person is not spent. It stands in the wallet of the person until it is spent, passed on or returned.
- After a day was closed nothing of it changes. A wrong entry gets a reversal with the date of today.
- The first request after the new script version makes the database, the vault and the wallets "Cash box" and "Bank / UPI" by itself. Run `sheetsOn` once more if typing in Google Sheets is on.

## Typing in Google Sheets

The owner of the Google account may type in the databases. Every edit goes through the same checks, history and audit log as an entry of Admin (`gateway/src/8_sheets.gs`). It is off until it is switched on, once for each script, by hand:

1. Open a portal once after the new version was made, so that the tables are of this version.
2. Run `sheetsOn`. It needs no new permission. It watches the five databases and gives each of them the tab "ADD A RECORD".
3. `sheetsOff` takes both away again. Run `sheetsOn` once more when the daily check says that a database is not watched.

- One cell or a paste: the old value is put back first, then the new one is saved through the checks. At most 25 rows are saved and 500 rows are put back at once. What is refused leaves a note on the cell.
- A new record: in the first free row below its table (`gateway/src/8_newrows.gs`), typed or pasted, or on the tab "ADD A RECORD". The row waits with a note until every needed cell is filled. Until then no portal, sum or number sees it. Then it is saved in that row and gets its number. An optional cell that is typed later is a normal edit.
- A row that is refused stays with the reason as a note. A row between the records moves to the end. An exact copy of a record is not saved until something in it is changed. A long paste is saved in steps of 25 rows.
- Tables without typed new records: settings, kits, challans, site advances, quote requests, vendor bills, repayments and cash counts (they need a list or a second record), and everything that is closed for typing.
- Closed for typing: record numbers, technical columns, PINs, sign-ins, history, audit log, payroll months, contract bills and advances, files, and lists inside a cell.
- Google cannot forbid the owner of a file to delete rows, move columns or sort. The portal cannot put these back. It sends an e-mail at once, and every night before the backup it compares all records with the last backup and the history. It corrects nothing silently.
- The databases stay shared with nobody. An edit by any other person is refused and reported.

Google keeps what a script writes through an edit event (`e.range`, `e.source`) apart from the file that the script opens itself. So the script always works with its own copy of the sheet.

## Rules

- Every field is defined once, in `shared/dictionary.js`. The gateway and the pages read it from there.
- A table can be written only after its rules are built. `OPEN_TABLES` in `gateway/src/4_web.gs` lists those tables.
- Use invented names and numbers in tests. `npm run scan` stops anything that looks real.
- A change goes to `test` first and is published under `/test/`, which uses the TEST gateway. After approval it goes to `main`, which is the live site.
- Update the gateway before the pages that need it. Use a new version of the same deployment, never a new deployment.
