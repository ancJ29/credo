---
partner_page: docs/partners/what-credo-has.md
---

# What credo has on hand

**What runs on ridge.** Ridge runs what `main` held at the last push whose `ci` run deployed it, and a push to `main`
that touches code deploys onto it; the commit is named by that run, the last green `ci` run on `main` in GitHub's
Actions list, and nowhere on this page. The docs site and the walks page run on their own addresses, each deployed by
its own workflow (`docs.yml`, `walks.yml`). A row's "Runs" column says where a product runs and its "State" says
whether that run was read. Nothing runs in production: no client has a stack of its own yet. Ridge is the shared
pre-production environment, one box.

The products credo has, in five groups. A row's state reads in `main`, on a branch, not started, or data on ridge.

The page stays true at each piece's recap: the recap's commit adds or changes the piece's row here
([documentation](conventions/documentation.md#where-progress-lives-three-files-one-job-each)), never
on a calendar.

To check a piece on ridge without reading code, open the section
[Check a piece on ridge, without code](#check-a-piece-on-ridge-without-code) below and read the piece's card.

## 1. The app (UI, then BFF, then c-storage); a client's people

All pages exist in Vietnamese and English, on phone, tablet and PC. The menu shows a person only the
pages their permissions allow ([`ui/src/nav.ts#L27`](../ui/src/nav.ts#L27)).

| Product | What it does, for whom | Runs | State | Open or start | Recap or plan |
| --- | --- | --- | --- | --- | --- |
| Sign-in, own password | Staff sign in by code, email, a QR code (opened from the phone's camera link, or scanned, read from a picture or pasted on the sign-in screen's "Use a QR code", on for a company only while the credo operator has it on: a new company starts with code and password) or a passkey they add from the user menu, and change their own password. | local, ridge | in `main`, live on ridge, the looks yes | `pnpm stack` prints the root's sign-in once | [`recaps/2026-10-30-employee-list.md`](recaps/2026-10-30-employee-list.md), [`recaps/2026-11-26-sign-in-qr.md`](recaps/2026-11-26-sign-in-qr.md) |
| Sign-in by passkey | Each person of a company, the root too, adds a passkey from the user menu ("Passkeys", then "Add a passkey") and signs in by "Sign in with a passkey" on the door, beside the password; offered to a company only while the credo operator has it on in the client's "Sign-in methods" (the root does not choose it). The person's own list shows each passkey's device, the day it was added and last used, and removes one after a question; the root removes all of a person's passkeys from the person's page, for a lost phone, which signs the person out on every other device. Tested in Chrome and Safari on ridge only after the push. | local, ridge | in `main`, live on ridge, the looks yes | the user menu, then the door | [`recaps/2026-11-24-passkey-sign-in.md`](recaps/2026-11-24-passkey-sign-in.md), [`plans/2026-11-24-passkey-sign-in.md`](plans/2026-11-24-passkey-sign-in.md), [`recaps/2026-11-26-passkeys-kept.md`](recaps/2026-11-26-passkeys-kept.md) |
| Sign-in screens in the app's look | The ten sign-in doors first wore the app's coloured header and grey ground; the three join screens also carry the VI / EN switch, kept on the device. Since the sign-in card piece (11-23) every door instead stands on the legacy's colour sweep with the logo and name on the card and the switch in the corner, and the company's door gains "Remember me" and email sign-in on by default. | local, ridge | in `main`: the legacy's look since 11-23, on ridge since 11-24, your look yes 11-23 (given before ridge had the new build, and it stands) (before it, the app's look; the join switch 11-07: look yes) | the walks page, the nine sign-in doors | [`recaps/2026-11-05-signin-look.md`](recaps/2026-11-05-signin-look.md), [`recaps/2026-11-07-join-language.md`](recaps/2026-11-07-join-language.md), [`recaps/2026-11-23-sign-in-card.md`](recaps/2026-11-23-sign-in-card.md) |
| Staff and setup | The root keeps departments, positions, people (add, edit, switch off when they leave and back on when they return, import from Excel), photos and what each may do: each of the four records (customers, products, orders, delivery requests) has its own see, and customers and products their own add, change and delete for good, held by a department, a position or one person (the root everything, and an old layer's rights carried over without gaining either delete). A person's page and the add page wear the old app's cards: two columns on a PC, one on a phone. The staff list shows an Active or Inactive chip and a Status choice, and lists people in given-name order unless a column is sorted (under "all", the people who left come last); on a phone it is two sides, working and locked, in plain rows, each with the person's round picture and their department in its colour and position beside it (the one look every phone list takes). A company that keeps them switches on a start date, a birth date and an address in the staff setup, and the person's page and the add page show them. | local, ridge | in `main` (the cards and the list 11-04: look yes, full run green; the three fields 11-05: look yes on the person's page and the add page, full run green; switching a person off and back on 11-05: look yes, full run green) | menu: Staff, Staff setup | [`recaps/2026-10-30-employee-list.md`](recaps/2026-10-30-employee-list.md), [`recaps/2026-11-04-staff-cards.md`](recaps/2026-11-04-staff-cards.md), [`recaps/2026-11-04-staff-list.md`](recaps/2026-11-04-staff-list.md), [`recaps/2026-11-05-staff-fields.md`](recaps/2026-11-05-staff-fields.md), [`recaps/2026-11-05-staff-off-on.md`](recaps/2026-11-05-staff-off-on.md) |
| The legacy frame | Everyone signed in works in the old app's frame: a coloured header and a hideable side menu on a PC, a header and a foot bar of four pages and More on a phone; the console wears it too. | local | in `main`, its look answered yes | any signed-in screen; `/more` on a phone | [`recaps/2026-11-03-legacy-frame.md`](recaps/2026-11-03-legacy-frame.md) |
| Settings | Whoever may edit settings changes the company's name, its logo and a second logo for the coloured header (each under 200 KB, each a picture of its own saved at once when chosen, never with the rest of the settings), its tab icon and its phone-app icon (each made in the browser at its choice, saved at once, drawn from the colour and the first letter of the name where none is uploaded; on a phone, "Add to Home Screen" names the company, shows its icon and opens full screen at its sign-in, the bar in the header's colour), and its colour: one of six palettes by name, or any colour typed, the text on it white or dark by one rule, whichever reads at 4.5:1; three switches, off until on, turn the header white, the menu white, and the hidden menu to a strip of icons. The page is four titled blocks, Identity, Pictures, Color and frame and Languages, with one save after them; beside them, above them on a phone, a preview shows the header and the sign-in card in the name, logo and colour as typed, before any save, while the app around keeps the saved look. The Identity block also holds a formatted name (a bold part, a second colour, a line break, typed as HTML and cleaned at each draw, at most 1,000 characters) with a live preview, and a short description (at most 200); the header wears the company's logo beside its name (the second logo bare on the coloured header, the one logo on a white tile there, the logo on the white header, the stand-in where none is set), a stored logo moving to a picture of its own the first time the settings are read; the header and the sign-in card draw the formatted name and the card the description, the browser's tab says the plain name, and the page is marked in the language shown. | local, ridge | in `main`, live on ridge, the looks yes (the logos in the header: gallery 25 November, walks page and ridge 26 November; the tab and phone-app icons: gallery 25 November, walks page and ridge 26 November; the formatted name, description, tab and language: gallery, walks page and ridge yes 25 November; the four blocks and the preview: live on ridge, your looks on the mock, the gallery, the walks page and ridge yes; the palettes 11-04, six of them since 11-20; the white header, white menu and hidden menu's icon strip 11-05: look yes, full run green) | menu: Settings | [`recaps/2026-11-26-tab-icon.md`](recaps/2026-11-26-tab-icon.md), [`recaps/2026-11-26-header-logo.md`](recaps/2026-11-26-header-logo.md), [`recaps/2026-11-25-company-name.md`](recaps/2026-11-25-company-name.md), [`recaps/2026-11-24-settings-sections.md`](recaps/2026-11-24-settings-sections.md), [`recaps/2026-10-28-app-frame.md`](recaps/2026-10-28-app-frame.md), [`recaps/2026-11-04-palettes.md`](recaps/2026-11-04-palettes.md), [`recaps/2026-11-05-white-frame.md`](recaps/2026-11-05-white-frame.md) |
| Customers and Products | The root reads each list from an Excel template (vi or en), sees every row checked, then adds. A customer's or a product's name opens a page in the old app's cards: two columns on a PC, one on a phone, one full-width column when there is no note. The product's page shows code, name, unit, price and stock, and the note when it has one; whoever may change products corrects all but the code there, with the same conflict notice; whoever may only see it reads its boxes drawn as not to be typed in (from a tablet's width). Whoever may add a customer or a product does so from the list's Add button; the product's stock switch starts on, as a blank cell in an import reads. The customer's page is editable by whoever may change customers: the name, phone, address and note are corrected there and saved, and if someone else saved first the page says so, shows what they saved and keeps what was typed; the code is not editable. Whoever holds the right to delete deletes a customer or a product for good from its page, after a confirm; orders already made keep it as written. What was typed and not saved on either page stays when the width changes. | local, ridge | in `main` (the customer's page 11-05: look yes, full run green; the product's page 11-06: look yes, full run green; the customer's editing 11-07: look yes, full run green; the product's editing 11-07: look yes on all four screens, full run green; the adds 11-08: look yes on the four screens and again on the stock switch's screen, full run green; the one body for the four screens 11-10: no screen moved, picture run green) | menu: Customers, Products | [`recaps/2026-10-31-customers-products.md`](recaps/2026-10-31-customers-products.md), [`recaps/2026-11-05-customer-cards.md`](recaps/2026-11-05-customer-cards.md), [`recaps/2026-11-06-products-cards.md`](recaps/2026-11-06-products-cards.md), [`recaps/2026-11-07-edit-customer.md`](recaps/2026-11-07-edit-customer.md), [`recaps/2026-11-07-edit-product.md`](recaps/2026-11-07-edit-product.md), [`recaps/2026-11-08-add-records.md`](recaps/2026-11-08-add-records.md), [`recaps/2026-11-10-ui-shape.md`](recaps/2026-11-10-ui-shape.md) |
| Orders and Delivery requests | Office people make a priced order, confirm it with a driver and a day, and see a day's requests by driver. The order's page reads in the same two columns of cards as the other detail pages (full run green). An order that is still a draft is corrected on its page, its customer and lines; the draft shows the prices it was agreed at, marks a line whose price has moved, and a save reprices it, so the page's total and the driver's cannot differ. The driver and day chosen at the confirm, and a failed step's words, stay when the window's width changes. Whoever lacks a right (to save, confirm, send again, or cancel an order or a request, or to close a driver's day) is told which right they lack. | local, ridge | in `main` (the order's editing 11-07: look yes on all three screens, full run green) | menu: Orders, Delivery requests | [`recaps/2026-11-01-orders-delivery.md`](recaps/2026-11-01-orders-delivery.md), [`recaps/2026-11-06-orders-cards.md`](recaps/2026-11-06-orders-cards.md), [`recaps/2026-11-07-edit-order.md`](recaps/2026-11-07-edit-order.md) |
| My deliveries (driver's phone) | A driver scans a QR code, sees today's requests, calls the customer and sends Delivered with a photo, which goes to the photo store (R2) before the order becomes Fulfilled; the office opens the delivery and sees it, or reads that it did not arrive. | local, ridge | in `main`; on ridge 11-15, your photo from a phone showed on the office's request | menu: My deliveries (drivers only); [the check on ridge, step by step](partners/what-credo-has.md#example-the-delivery-photo) | [`recaps/2026-11-01-driver-phone.md`](recaps/2026-11-01-driver-phone.md), [`recaps/2026-11-15-delivery-photos.md`](recaps/2026-11-15-delivery-photos.md) |
| Đối soát | The office settles a driver's day against the cash handed in, sees the gap, then closes the day for good. A day closes once, so a second close cannot overwrite the first's cash, and it is recorded against the person who closed it; a person whose record goes mid-close is refused with nothing changed. | local, ridge | in `main` (the money fixes 11-08: no screen moved at all, full run green - a null proof, so there was no new screen to look at) | Delivery requests, a driver's group | [`recaps/2026-11-01-driver-reconcile.md`](recaps/2026-11-01-driver-reconcile.md), [`recaps/2026-11-08-money-defects.md`](recaps/2026-11-08-money-defects.md) |
| The app's screens on the design system's parts | Every screen is drawn by the parts, so a coder passes content and meaning, never a style. In `main`: the dialog title (landing 1) and every message under a form or an act, in one kind's colour and spoken role (landing 2, the look yes on the seven messages); every button drawn by its meaning, one size, the page's next step its one filled button (landing 3, the look yes); every loading, failed, forbidden, nothing-yet and not-found state drawn by one part (landing 4, the look yes); every order, request and person status drawn as one light chip, the person page reading Inactive, the list's word (landing 5, the look yes); every page's head, button row and table laid out one way (landing 6, the look yes); every number and price written in one place (landing 7, no look of its own). | local, ridge | in `main` (all seven landings; the looks of landings 2 to 6 yes) | the walks page; the page base's card in [Check a piece on ridge](#the-page-bases-card-landing-6-of-the-screens-on-the-parts-every-pages-head-the-button-rows-and-the-tables), the buttons' card in [Check a piece on ridge](#the-buttons-card-landing-3-of-the-screens-on-the-parts-the-operators-pages-begun) | [`recaps/2026-11-21-screens-on-parts.md`](recaps/2026-11-21-screens-on-parts.md), [`plans/2026-11-21-screens-on-parts.md`](plans/2026-11-21-screens-on-parts.md) |

Not built: stock beyond a flag and goods receipts
([`recaps/2026-11-02-road-to-1104.md`](recaps/2026-11-02-road-to-1104.md)).

## 2. The operator console (`/operator`, for the people who run credo)

| Product | What it does, for whom | Runs | State | Open or start | Recap or plan |
| --- | --- | --- | --- | --- | --- |
| Frame and Clients | An operator lists every client (newest first), adds one and copies its sign-in link, and approves, or refuses after a question, a company that signed itself up at `/sign-up` and waits in a list above the clients (an approval makes the company with the root password its requester chose); once the stack names a domain, the link is the company's own address, `https://<code>.<domain>/login`. | local, ridge | in `main`, live on ridge, the looks yes; the own address on ridge 11-14: your look yes, the first demo copy opened at its own address with its own sign-in page | `/operator`, section Clients | [`recaps/2026-10-30-operator-dashboard.md`](recaps/2026-10-30-operator-dashboard.md), [`recaps/2026-11-14-company-address.md`](recaps/2026-11-14-company-address.md), [`recaps/2026-11-26-own-sign-up.md`](recaps/2026-11-26-own-sign-up.md) |
| A, passkeys | An operator signs in by passkey, joins by a one-time link and keeps their own passkeys (Chrome only; Safari parked). | local, ridge | in `main` | `/operator`; link from `ops/operator.sh ridge` | [`plans/2026-10-29-operator-console.md`](plans/2026-10-29-operator-console.md) |
| B1, operators | An operator lists the operators and adds one by a name; the join link is shown once. | local | in `main`, its look answered yes | `/operator/operators` | [`recaps/2026-11-03-console-operators.md`](recaps/2026-11-03-console-operators.md) |
| B2, a lost passkey and delete | An operator gives another a new link for a lost passkey, shown once after a touch, and deletes another after a page and a touch, never oneself. | local | in `main` | Operators page, a row's "New link" and "Delete" | [`recaps/2026-11-03-console-operators-b2.md`](recaps/2026-11-03-console-operators-b2.md) |
| C, services status | Shows the app, the BFF and c-storage: answering or not, builds and times, refreshed each minute. | local, ridge | in `main` | `/operator/services` | [`plans/2026-10-29-operator-console.md`](plans/2026-10-29-operator-console.md) |
| D, a client's root password | An operator sets a client's root password anew from the company's page, confirmed by typing the client's code and a passkey touch; the root's sessions end. | local, ridge | in `main`, every look answered yes | the company's page, its root password card | [`recaps/2026-11-03-console-root-password.md`](recaps/2026-11-03-console-root-password.md) |
| E, delete a client | An operator deletes a client from the Clients list, on a red page that names the company, asks for its code typed and a passkey touch; irreversible. The first press takes the client's one door, so it leaves the list and every session of it is refused at once; its records then go in presses of 200, and a deletion left unfinished is shown nowhere (open item 133). | local, ridge | in `main`, its looks answered yes; on ridge 11-12, in your walk, a test company was added, its root and one person signed in, one order made, and that company deleted alone | Clients row, "Delete" | [`recaps/2026-11-05-client-delete.md`](recaps/2026-11-05-client-delete.md) |
| F, a company's box | An operator picks the box a new company lives on from a list showing each box's free disk and how many companies it holds; the company's line names the box and its people notice nothing. An operator adds a box to an environment by command, and release, app and check go over each box. | local, ridge | in `main`; on ridge 2026-11-16 a second box was added, both boxes released and checked (the home box's check red on its own list only, fixed since), and the box removed again, so ridge holds one box | `pnpm stack` (two boxes), `/operator`, Clients, add a client; `ops/stack.sh env ridge --more-boxes b2` (`ops/README.md`, "Adding a box") | [`recaps/2026-11-14-pooled-shape-first-landing.md`](recaps/2026-11-14-pooled-shape-first-landing.md), [`recaps/2026-11-14-pooled-shape-second-landing.md`](recaps/2026-11-14-pooled-shape-second-landing.md), [`plans/2026-11-11-pooled-shape.md`](plans/2026-11-11-pooled-shape.md) |
| G, move a company | An operator moves a company to another box from the company's page, its storage card, after a page and a passkey touch; its people are told to try again only while it moves, and a stop before the switch puts it back whole. The list shows each company's box. | local, ridge | in `main`; on ridge 2026-11-17 a company was moved to a second box, the look answered yes and both boxes read green after, then the second box was removed again, so ridge holds one box | the company's page, its storage card, shown when the back end holds more than one box | [`recaps/2026-11-16-shape-move.md`](recaps/2026-11-16-shape-move.md), [`plans/2026-11-16-shape-move.md`](plans/2026-11-16-shape-move.md) |

Usage and costs, and Activity, are menu entries with an empty "coming soon" page
([`ui/src/operatorNav.ts#L17-L18`](../ui/src/operatorNav.ts#L17-L18)).

## 3. The walk and the walks page (how the human confirms UI)

| Product | What it does, for whom | Runs | State | Open or start | Recap or plan |
| --- | --- | --- | --- | --- | --- |
| The walk specs | 12 Playwright walks (`walk/specs/`) take every screen in vi and en on three widths, on the fake and on a real stack, and compare pixels raw. | local | in `main` | `walk/specs/*.spec.ts` | [`recaps/2026-10-31-walk-steady.md`](recaps/2026-10-31-walk-steady.md) |
| `walk/run.sh` | One command runs any walk, green only when fake, stack and stack again match pixel for pixel; it needs the human's own terminal. Many walks run in three lanes at once. It keeps a claim on its browser and says in one line if the browser is removed mid-run. | local | in `main` | `bash walk/run.sh <walk> [--moved <screen>] [--write] [--serial]` | [`recaps/2026-10-31-walk-steady.md`](recaps/2026-10-31-walk-steady.md), [`recaps/2026-11-07-browser-guard.md`](recaps/2026-11-07-browser-guard.md) |
| `ops/full-run.sh` (the full run) | Runs all twelve walks in three lanes (run 1 writes each walk's bases on its own reads, under a lock of its own, and the verdict names what moved), then run 2 as a byte compare of run 1's pictures against the bases; green only when every count is 0. 16 minutes in the adoption run, about 70 the serial way. | local | in `main` | `bash ops/full-run.sh` in the human's terminal | [`recaps/2026-11-04-full-run-speed.md`](recaps/2026-11-04-full-run-speed.md), [`recaps/2026-11-06-walk-machinery.md`](recaps/2026-11-06-walk-machinery.md) |
| `pnpm report` (the walks page build) | Builds the walks page: 100 screens in two languages, each shown full window, answered yes or no in one key (Yes to all per walk), with a memo on a No. | local | in `main` | `pnpm report`, open the built file from disk | [`recaps/2026-11-03-walks-page.md`](recaps/2026-11-03-walks-page.md) |
| The deployed walks page | The same page for partners (`p1`, `p2`), opened by a password box the page itself draws (a courtesy against a curious outsider, set by `ops/site-password.sh`; [the runbook](../ops/README.md#the-sites-password)); `walks.yml` redeploys it on a push to `main` that touches it. | the walks page's hosting (Cloudflare Pages) | in `main` | the page by name, "walks"; `ops/walks-preview.sh` for a preview | [`recaps/2026-10-29-walks-share.md`](recaps/2026-10-29-walks-share.md) |
| The design system's gallery | A page of our own, no Storybook: the legacy app's colours, type and spacing read from the theme, Mantine's button and field in it, then eleven sample components in three levels (atoms, molecules, organisms), each in its states. A lint rule keeps a level importing only from below; no screen of the app changed. The gallery's list hides and folds by group and kind, its parts can be drawn in six colour themes (the gallery's alone), and its "On the brand" entry shows the text the rule picks on each of those six and on two typed colours, and the links on white, before and after, each with its ratio; it opens on "Start here", the design guideline's charter (your goal, what credo is, where a coder looks, ten rules); "Values" gives each colour role, text style, gap, width, icon size, corner, shadow and format its use, and draws it; each part's entry says when to use it, when not and what instead; "Pages" draws the page base, the frame, the kinds of page (the list, the driver's phone page, the form, the day sheet, the import, the menu, the confirm and the settings page, each drawn from parts in its states with what a new page of its kind must have, the phone's at 390 px) and then one page from parts only, with a contract on every part's entry; six groups, the empty Rules one gone (the colour check, in `main` and on ridge, your look yes); it is laid out as layout B; every sample opens in Vietnamese, the staff's language, a "Sample language" picker beside the colour theme turning them English while the gallery's own words stay English; the missing parts join: Mantine's own Fields (with the filter bar), Choices, Menus, Photos and codes, Links and Dialog, and five parts of ours, the table (`DataTable`), the framed panel (`Panel`), the menu row (`MenuRow`), the copy button (`CopyText`, moved to the molecules) and the small tag (`Tag`), each with its entry, use and contract, no screen moved. | local and ridge | landing 1 of 3 of the design guideline's skeleton (the charter and every value with its use), in `main` (the review before `main` done), no screen moved, your look at point 1 yes; landing 2 of 3 (the contracts of FormMessage, PageState, ActionButton and StatusBadge, drawn in their entries, no screen moved), your look at point 2 yes; landing 3 of 3 (the Pages group and the contracts of the other parts, no screen moved), your look at point 3 yes; for a computer only, a phone or a tablet getting the not-found screen at its address (the human's decision of 2026-11-19, in `main`); landing 2 of 3 (one home for the colours, light only): no picture moved, your run green; in `main`: five sign-in parts added, eleven in all, your look yes; landing 3 (the legacy's values on the cards, headers, menu and dialog) in `main`: 728 of 786 pictures moved, your first picture run green, your second run green with every picture the same and no base written, your look at the walks page open; in `main`: the gallery at its own address, the parts in a list, one part at a time, your look on ridge, on a computer and a phone, yes 2026-11-17; the missing parts and the samples in Vietnamese: all three landings in `main`, your look yes; the kinds of page: landing 1 (the phone's frame and five pages) and landing 2 (the menu, confirm and settings pages) in `main`, your look yes | `/48b74d079/gallery` at the app's address, on ridge or locally; in `ui/`, `pnpm exec vite --open /48b74d079/gallery` (Ctrl-C ends it) | [`recaps/2026-11-16-design-system-skeleton.md`](recaps/2026-11-16-design-system-skeleton.md), [`recaps/2026-11-17-gallery-workbench.md`](recaps/2026-11-17-gallery-workbench.md), [`recaps/2026-11-19-gallery-side-list.md`](recaps/2026-11-19-gallery-side-list.md), [`recaps/2026-11-19-gallery-desktop-only.md`](recaps/2026-11-19-gallery-desktop-only.md), [`recaps/2026-11-20-design-fixes.md`](recaps/2026-11-20-design-fixes.md), [`recaps/2026-11-21-design-skeleton.md`](recaps/2026-11-21-design-skeleton.md), [`plans/2026-11-12-design-system.md`](plans/2026-11-12-design-system.md), [`plans/2026-11-21-design-skeleton.md`](plans/2026-11-21-design-skeleton.md) |

The human uses the page as the confirmation form: answers are kept in the browser under the name
typed, and the pasted block is what the machine reads; a No becomes a case
([`plans/2026-11-02-walks-page.md`](plans/2026-11-02-walks-page.md)).

## 4. The demo set

| Product | What it does, for whom | Runs | State | Open or start | Recap or plan |
| --- | --- | --- | --- | --- | --- |
| `pnpm stack` | The whole app on one machine (c-storage, BFF, UI) with a demo company; it goes down on Ctrl-C and takes the data with it. | local | in `main` | `pnpm stack` | [`README.md`](../README.md) |
| `pnpm local` | The app on one Mac that stays up after the command returns: `up` leaves c-storage, the BFF and the front standing on fixed ports (front 3180, c-storage 3181) and prints the demo company's link and the root's password; `status` reads each part; `seed <code> [<name>]` makes another company with the demo set's records; `stop` turns it off and keeps its data, which the next `up` resumes; `down` stops it, deletes its data and reads back that nothing is left; `up` also starts the audit service (ports 3184 and 3185), and `activity <code> <record id>` prints one record's history, newest first: when, who, what was done and the names of the fields changed. | local | in `main` | `pnpm local up`, then [`quick-start.md`](quick-start.md) | [`recaps/2026-11-10-local-env.md`](recaps/2026-11-10-local-env.md), [`recaps/2026-11-10-audit-bff.md`](recaps/2026-11-10-audit-bff.md) |
| `pnpm seed` | Adds the demo's staff, customers and products to one company of a running app, local or deployed: a screen of checkboxes asks what (or `--areas`; `--check` adds nothing), then the app's address, the company's code and the root's password (typed unseen); signs in as that root through the app's own sealed API and adds only what the company does not hold, so a second run adds nothing; signed out at the end, also after Ctrl-C. | local, ridge | in `main` | `pnpm seed` | [`scripts/src/seed.ts`](../scripts/src/seed.ts)'s `runSeed` |
| `pnpm fake` | The UI alone over invented data, no server: open the address with `?fake`, sign in as `root` with any password. | local | in `main` | `pnpm fake` | [`README.md`](../README.md) |
| `pnpm mock` | Every screen state of the first piece as one page. | local | in `main` | `pnpm mock` | [`README.md`](../README.md) |
| `pnpm demo` | The same stack plus a demo copy per partner, filled as of four days ago and run forward; each copy's link and root password print once. | local | in `main` | `pnpm demo` | [`recaps/2026-11-01-demo-seed.md`](recaps/2026-11-01-demo-seed.md) |
| `pnpm demo-files` | Eight Excel files (10 rows each, one code already there, one refused) for the presenter's import step, written outside git. | local | in `main` | `pnpm demo-files` | [`recaps/2026-10-31-customers-products.md`](recaps/2026-10-31-customers-products.md) |
| `pnpm words` | `out` writes the app's 861 words, English and Vietnamese, to one spreadsheet file a partner can open and change; `in` reads the returned file against the one sent, shows each change and writes the ones you answer y to into the two word files. | local | in `main`, both looks yes; the one-paste return (`ops/words-in.sh`) too | `pnpm words out <file>`; `pnpm words in <sent> <returned>`; the whole round trip with a partner, by one paste, in [`ops/README.md`](../ops/README.md#a-partners-returned-words) | [`recaps/2026-11-16-words-csv.md`](recaps/2026-11-16-words-csv.md), [`plans/2026-11-17-words-paste.md`](plans/2026-11-17-words-paste.md) |
| Ridge's demo copies | Two invented companies (S1 building materials, S2 drinks) with three copies each; the `-1` copy is `p1`'s, the `-2` copy is `p2`'s, the `-3` copy the human's. | ridge | made once, by a command since removed; they keep their records as last written, no script or job refills them, and a destroy takes them with ridge's disk (the decision of 2026-12-06 in [`decisions.md`](decisions.md)) | the copy's link; a root password later by `ops/root-password.sh ridge <code>` | [`recaps/2026-11-01-demo-seed.md`](recaps/2026-11-01-demo-seed.md), [`recaps/2026-11-13-long-runs.md`](recaps/2026-11-13-long-runs.md) |

## 5. The machinery around them

| Product | What it does, for whom | Runs | State | Open or start | Recap or plan |
| --- | --- | --- | --- | --- | --- |
| The gate | One check: types, lint, format, tests at 100 percent, unused code; the BFF's tests build the real c-storage, so Go is needed. | local, CI | in `main` | `pnpm check`, and five more ([the gate](../CLAUDE.md#the-gate)) | [`CLAUDE.md`](../CLAUDE.md#the-gate) |
| CI and ridge's deploy (`ci.yml`) | On a push to `main`, or a press of **Run workflow** on `main`: the checks, then c-storage's release, the BFF and UI shipped, and ridge checked. | CI, ridge | in `main` | push to `main`, or the press | [`recaps/2026-10-28-ridge-app.md`](recaps/2026-10-28-ridge-app.md), [`recaps/2026-11-12-ridge-by-script.md`](recaps/2026-11-12-ridge-by-script.md) |
| The docs site (`site/`) | The pages of the docs map (`docs/partners/map.md`, the site's first page) in one site, for partners and readers who do not code; a page not on the map is not published. Open by its link, kept out of search engines. `docs.yml` builds it on every push that changes a page it shows and, on `main`, publishes it to its own Cloudflare Pages project. | local, CI, its Pages project | in `main` and live on its own address: `docs.yml` publishes it on a push that changes a page it shows, the address answers and is kept out of search engines | `pnpm --filter @credo/site start`; on `main`, its project's name in the secret `CLOUDFLARE_PAGES_DOCS_PROJECT` of the environment `walks` | [`site/CLAUDE.md`](../site/CLAUDE.md) |
| c-storage and its Bruno check | The key-value service behind the BFF; 25 requests prove its routes and refusals. | local, ridge | in `main` | `services/c-storage/scripts/e2e.sh` | [`recaps/2026-10-28-c-storage.md`](recaps/2026-10-28-c-storage.md) |
| `ops/` stack scripts | Make the network, GitHub's provider and an environment by change sets; release, app and check scripts, and the crash drill. Run against ridge, which is the only environment there is — but only seven scripts refuse another environment name (`company-restore.sh`, `destroy.sh`, `drill.sh`, `night.sh`, `remake.sh`, `root-password.sh`, `tunnel.sh`); the check only reads there and the rest act as their table says (`ops/README.md`, "On production"). | ridge | in `main` | `ops/README.md` (table "At a glance") | [`plans/2026-10-28-ridge.md`](plans/2026-10-28-ridge.md), [`recaps/2026-11-12-safe-scripts.md`](recaps/2026-11-12-safe-scripts.md) |
| `ops/tunnel.sh ridge` | Opens ridge's c-storage on the Mac for Bruno or curl, for up to an hour. | ridge | in `main` | `ops/tunnel.sh ridge` | [`recaps/2026-10-28-ridge-tunnel.md`](recaps/2026-10-28-ridge-tunnel.md) |
| `ops/operator.sh`, `ops/root-password.sh` | Make the operator with a one-time join link; set a demo copy's root password, typed once and never shown. | ridge | in `main` | `ops/operator.sh ridge`; `ops/root-password.sh ridge <code>` | [`recaps/2026-11-02-ridge-root-password.md`](recaps/2026-11-02-ridge-root-password.md) |
| `ops/destroy.sh`, `ops/remake.sh` | Take ridge down: switch the workflow off, ask for the name typed, delete the box, its disk and the stack, and read each back as gone (it refuses a stack that is not this repository's). Bring it back: make the stack, release, ship the app, run the check, switch the workflows on; a red stops it there, workflows off. Both refuse any name but ridge. | ridge | in `main`; the third run on ridge ended 0, destroy and remake each read back (the recap's "What the rehearsal showed") | `ops/destroy.sh ridge`, then `ops/remake.sh ridge`, then `ops/operator.sh ridge` | [`recaps/2026-11-12-ridge-cycle.md`](recaps/2026-11-12-ridge-cycle.md), [`plans/2026-11-12-ridge-cycle.md`](plans/2026-11-12-ridge-cycle.md) |
| `ops/restore.sh`, the copy in `ops/check.sh`, `ops/drill.sh` row 17 | The records sit on a disk of their own and Litestream copies each change to a bucket within about a second, kept seven days, and each commit is synced to disk before it is answered, so a power cut keeps every save it confirmed; the check says whether the newest copy is fresh and the disk has room; the restore puts the records back on the box, into a new file by default, or onto a blank disk; the drill restores and finds a save made before. | ridge | in `main`; on ridge the stack runs, the release and the drill ran green, the drill's restore of the newest copy holding a code (the recap's "On ridge") | `ops/restore.sh ridge`; `ops/check.sh ridge` | [`recaps/2026-11-12-continuous-copy.md`](recaps/2026-11-12-continuous-copy.md) |
| One company's records copied, a long list in pages | The store answers a list in pages and the back end reads them all, so a company past 1,000 records still sees a whole list. The operator copies one company's records to another store and compares them, and puts one demo copy back from the continuous copy while the others keep their later changes. | local, ridge | in `main`; on ridge the first restore of one demo copy ended green, the others left as they were (the recap's "Still yours") | `ops/company-restore.sh ridge <code>` | [`recaps/2026-11-13-store-pages-copy.md`](recaps/2026-11-13-store-pages-copy.md) |
| `ops/legacy-capture.sh` | Signs in to the legacy app as its root and pictures the screens a file names, on a PC and a phone, opening only and never saving; for whoever compares the legacy with the new app. | the human's terminal only | in `main`; run green 11-04 | `ops/legacy-capture.sh`, whose header holds the usage | [`recaps/2026-11-04-legacy-capture.md`](recaps/2026-11-04-legacy-capture.md) |
| API access log | Every call to a client's API leaves one line in a 14-day log group (time, address, path, answer; on a deployed environment every call reads `POST /api/request`, answered 200, as [the index](README.md#where-the-system-answers-faster-than-any-file) says); a guard refuses a template that loses it. The address, measured once: three calls through the distribution on ridge (2026-11-08, 18:11) left three lines with one address, a public one outside AWS's published ranges and consistent with the caller's own, not an edge node; why is not established (item 157). Throttled calls (429) appear here only. | ridge (applied) | in `main` and live on ridge: the change set ran green there on 2026-11-08 at 17:10 (the project's logs folder, `logs/2026-11-08-171042-stack-ridge.log`, exit 0), and three lines were read back from the log group at 18:12, each carrying all ten fields of the stage's format (the project's logs folder, `logs/20261108-1809-ridge-access-log-read.log`) | `/aws/apigateway/credo-ridge` | [`recaps/2026-11-08-access-log.md`](recaps/2026-11-08-access-log.md) |
| Front door keys (`ops/keys.sh`) | The back end answers only the front door: a call to its own address without the door's key is refused with 403, and one script replaces a key (`front-door`, `internal`, `admin` or `service`) and reads the old one back refused. | ridge | in `main` and live on ridge: the check after all four key runs green on 2026-11-13, the old keys refused and the new ones answered | `ops/keys.sh ridge front-door` | [`recaps/2026-11-13-front-door-keys.md`](recaps/2026-11-13-front-door-keys.md) |
| The activity log (`services/audit-backbone/`) | Every change a person makes through the back end leaves an entry in the log's own store; one writer takes the writes and the feeds read beside it. Only a person's page shows entries, what was done to that person and what that person did; `pnpm local activity` prints any one record's. Its file has its own copy in the same bucket and its own restore (`ops/restore.sh <env> --log`), and a lost entry raises an alarm. Not covered yet: an always-on box whose log gets no entry for a week keeps no copy, and the night stop proves the records' copy only ([`client-readiness.md`](client-readiness.md#what-the-hardening-pieces-closed-and-what-they-leave-open)). Its design is [`activity-log.md`](activity-log.md). | local, ridge | in `main` and live on ridge: the release installs it beside c-storage and `ops/check.sh` found a customer's entry on the box (2026-11-13); the one writer deployed with the push of 2026-11-18 | `pnpm local activity`; `ops/check.sh ridge` | [`recaps/2026-11-13-activity-log.md`](recaps/2026-11-13-activity-log.md), [`recaps/2026-11-09-audit-backbone-move.md`](recaps/2026-11-09-audit-backbone-move.md) |
| Ridge asleep at night | Ridge's box stops itself at 22:00 and AWS starts it at 9:00 (+07), after a proof that the copy holds the last write; two commands put it to sleep or wake it by hand, and a push after 22:00 wakes it first; off by default, switched by the stack's `NightStop`. | ridge | in `main`; whether it is on is the stack's `NightStop` | `ops/night.sh ridge stop`, `ops/night.sh ridge start`, `ops/stack.sh env ridge --night on` ([the runbook](../ops/README.md#ridge-asleep-at-night)) | none |
| The watch (five alarms, a topic, Slack) | Five alarms on an environment (the app's calls failing, which is the door's own `5xx`: a handled 503 or a route's 500 does not raise it, as [the index](README.md#where-the-system-answers-faster-than-any-file) says; the back end's errors, the back end refusing work, the box failing its check, an activity entry lost), and a sixth when the night is on (the morning start failing), each alarm and its return to normal sent to one topic, which AWS's Slack app carries into one channel when the stack is given the two Slack IDs; for the human. | ridge (applied) | in `main` and live on ridge: applied there on 2026-11-13, and one alarm forced there, its alarm and its return to normal each reaching the channel; the lost-entry alarm proved there on 2026-12-09 by one test line, in ALARM about a minute later with its message in Slack | the Slack steps, then `ops/stack.sh env ridge` ([the watch](../ops/README.md#the-watch)) | [`recaps/2026-11-12-slack-alarm.md`](recaps/2026-11-12-slack-alarm.md) |
| A session tied to its device, a time budget a call | A session used from another device than the one that signed in is removed and the call is refused as signed out, so both browsers land on the sign-in page; each call has a budget, and a call that meets two slow reads ends as the back end's own 503 before the host stops the function ([the memo](memo/bff.md)). | local, ridge | in `main` | the sign-in and the call's budget run in every call; `ops/check.sh ridge` sees a copied handle let in from its own device and refused from another | [`client-readiness.md`](client-readiness.md#what-the-hardening-pieces-closed-and-what-they-leave-open) |

## Check a piece on ridge, without code

Ridge is where a person who reads no code checks a piece before anyone relies on it. Each piece that
changes what ships has a card here: what to open, at most six steps, what one should see, and one
question.

- **Who can check:** anyone holding a demo copy's link and its root password. The `-1` copies are
  `p1`'s, the `-2` copies `p2`'s and the `-3` copies the human's. The human sends a partner their link
  and password by their own channel.
- **The receipt:** within two hours of the check, the human is to run one command in their own terminal
  that prints the card's calls: time, method, path and answer, never an address or a browser's name.
  **No such command exists yet** (nothing in `ops/` or `scripts/` reads a log for it). It cannot read
  ridge's door log, `/aws/apigateway/credo-<env>`, which shows every call as `POST /api/request` answered
  200 with the inner status sealed ([`ops/lib.sh`](../ops/lib.sh)'s `body_encoding_of` is `on` for every
  deployed environment; [`bff/src/routes/tunnel.ts`](../bff/src/routes/tunnel.ts)'s
  `registerTunnelRoutes`); it has to read the back end's own log, `/aws/lambda/credo-<env>-bff`, whose
  lines name the real method, path and status ([the index](README.md#where-the-system-answers-faster-than-any-file)).

For partners, the plain version, with the delivery photos' card, is [What credo has today](partners/what-credo-has.md#check-a-piece-yourself-without-code).

### The gallery's card

Open the app's ridge address with `/48b74d079/gallery` after it. No sign-in. You need a PC, and a phone or a tablet for step 6.

1. On the PC, the gallery opens on "Start here": your goal, what credo is, where a coder looks first, and that a gap is asked, then written as a rule. Read the list down the left: Start here, Foundations, Pages, Atoms, Molecules and Organisms, each with its count.
2. Press "Values" under Foundations: every colour, text style, gap, width, icon size and corner has a line saying what it is for. Then press a part, such as "Door card"; its "Use when" and "Don’t use when" lines are under its description on the right. Its states appear side by side in the middle; its name, description and props are in the right-hand column.
3. In that column, under "Show", press "One at a time" and pick another state from the list that appears under it.
4. Press Atoms, then "ActionButton" and "StatusBadge", Molecules, then "FormMessage", and Organisms, then "PageState": the right-hand column has "Takes from a screen" and "Decides itself", and a part to come says so. Does each read as the one way, with nothing left for a screen to choose?
5. Press Pages, then "The page base": the frame (header, menu, phone bar, page), then one page drawn from parts only. Press each part under Pages and, in the other levels, any part: every right-hand column has "Takes from a screen" and "Decides itself". Is this the base a new page is built from, with no style chosen in the page?
6. Open the same address on a phone or a tablet.

You should see, on the phone or the tablet, the not-found screen ("Không tìm thấy không gian làm việc"), not the gallery.

**Question: could a coder pick each colour, style, gap, width, icon size and corner from these pages without asking, and is the phone or tablet turned away?** Say yes or no; with a no, name the line, or the step number where it went wrong.

Added with the missing parts (a computer; asked once the parts are on ridge):

1. The gallery opens in Vietnamese. Press "Sample language" beside the colour theme and pick English, then Vietnamese again: the samples change, the descriptions stay English.
2. Press Fields, Choices, Menus, Photos and codes, Links and Dialog under Foundations, each under "Mantine's own", then press the button in Dialog.
3. Press the table (`DataTable`), the panel (`Panel`), the menu row (`MenuRow`), the copy button (`CopyText`) and the tag (`Tag`).

**Question: do the Vietnamese samples read as your staff would read them, does each of the five parts look the way the screens should draw it, and does each of Mantine's own read as the app's?** Say yes or no; with a no, name the entry.

Added with the kinds of page (a computer; asked once the pages are on ridge):

1. Press Pages, then each of the eight "Kinds of page" entries in turn: the list, the driver's phone page, the form, the day sheet, the import, the menu, the confirm and the settings page. Each draws its states from parts, with "A new page of this kind must have" under its use line; the phone's pages are drawn 390 px wide.

**Question: does each kind read as the pages your driver and staff use, and do the phone's pages read as a phone shows them?** Say yes or no; with a no, name the page.

### The messages' card (landing 2 of the screens on the parts; the saved line, begun)

Open the app's ridge address and sign in as a person who may edit settings. You need a PC.

1. Press "Settings" in the menu.
2. Press the save button at the foot of the form, with or without a change.
3. Read the line that appears at the top of the form, above the cards.

You should see a green line, spanning the width of the form, saying the settings were saved. A save that fails, or is refused, shows the same line in red.

**Question: is the saved line green, as wide as the form, and easy to read?** Say yes or no; with a no, name the line.

### The buttons' card (landing 3 of the screens on the parts; the operator's pages, begun)

Open the walks page (the link your orchestrator gives you after the walks run). You need a PC. Open these screens, each at its desktop width, and look only at the buttons:

1. The operator's clients list ("op-5-dashboard"): the "add" button above the table is the one filled button; the three buttons in each row ("root password", "move", "delete") are the plain look, and the delete one is no longer red.
2. The new client ("op-2-new-client") and the colleague's name page ("tm-2-name"): the make button is the one filled button; on the colleague's page the back link beside it is plain (the new client's page has no back link).
3. The delete-a-client page ("dc-1-page"): the delete is the only red button, and it is red and filled; nothing else on the page is red.
4. The services page ("sv-1-all-well"): the check-now button is plain, not filled, since the page checks by itself every minute.
5. A client's person page ("staff-4-person"): the record's save is the one filled button. Then "staff-7-archive", where the lock confirm is open: the page draws two filled buttons, the save ("Save changes") and the confirm ("Lock account for ..."). A saved draft order draws two as well ("orders-13-moved-price": its save is filled, and the confirm's send is filled too once a driver is picked, here grey only for want of one). Landing 3 is in no live app yet, so these pictures are the only place to see it.
6. Any other screen you wish: every button is one size, as wide as its words, except the three sign-in doors ("op-1-sign-in" and the two other sign-in screens), which are larger and span their column (item 651).
7. Acts whose look changed, for your yes to cover: the order's finalize-day confirm ("reconcile-4-check") and the lock confirm ("staff-7-archive") went from red to the filled main look; the order line's remove ("orders-13-moved-price") is no longer red; the order's and the request's cancel confirm ("Yes, cancel order") went from red to plain, and the move's stop is no longer red: both show only once asked, which no picture shows; the driver's two phone buttons ("driver-2-request", "driver-3-photo", at phone width) went from large to small.

You should see mostly one filled button a page (red only at a delete's last step, and two together in the cases above), all other buttons in the plain look, quiet ones as plain text, every button the same size (the sign-in doors apart).

**Question: does each page show its next step as its one filled button?** Say yes or no; with a no, name the screen and the button.

### The page states' card (landing 4 of the screens on the parts; the start page and the services page, begun)

Open the walks page (the link your orchestrator gives you after the walks run). You need a PC. Open these screens, each at its desktop width, and look only at the state the page is in:

1. The start page when the service is down ("6-service-down" of the first walk, and "sv-5-unavailable" of the services walk): the app's name, a red message saying the service does not answer, and under it a retry button in the plain look, no longer filled.
2. Where the page is empty or loading, a short grey line reads the same on every page (the clients list, the orders list, the staff list, a record's list), and a loader is the same size on every page. No picture shows these states, since the walks run with data; the unit tests hold them.

You should see the same red message and the same plain retry wherever a load fails.

**Question: does the failed start page read right, the red message with the plain retry under it?** Say yes or no; with a no, name the screen.

### The status chips' card (landing 5 of the screens on the parts; the orders, the requests and the staff)

Open the walks page (the link your orchestrator gives you after the walks run). You need a PC. Open these screens, each at its desktop width, and look only at the chip beside a status:

1. The orders list ("orders-1-list") and one order ("orders-4-confirmed"): confirmed is orange, delivered green, cancelled red, a draft gray, each a light chip.
2. The staff list ("staff-1-list") and the list of people who left ("staff-8-left"): an active person is a green chip, a person who left is a gray chip reading "Inactive" on the list and now on the person's page too, where it read "Resigned". The walks' pictures do not show the word's change on the person's page; the unit tests hold it.

You should see the same chip for the same status on every screen.

**Question: is one word a status right, the person's page reading Inactive like the list?** Say yes or no; with a no, name the screen.

### The page base's card (landing 6 of the screens on the parts; every page's head, the button rows and the tables)

Open the walks page (the link your orchestrator gives you after the walks run). You need a PC. Nearly every screen is asked again, since each page's head now comes from one base; look at these first, each at its desktop width, and look only at the head, the buttons' row and the table:

1. A page's head: the title, then the line under it in dimmed text at the normal body size (not small), its status chip beside the title where the record has one, and its way back as an arrow and words above the title where the page has one. Open "orders-4-confirmed" (the order: the title and its confirmed chip beside it; this page has no way back), "staff-4-person" (the person: the code under the title and a way back above; there is no chip, since a person who has not left has none, and no picture shows a person page with one) and "reconcile-2-day" (the driver's day: the day under the title, now dimmed like the other lines under a title, and a way back above).
2. The button rows, each now one row at the end of its block, in the order the buttons are read, one gap between them: "tm-3-added" (the colleague added: the way back and the add-another button), "dc-1-page" (the delete-a-client page: the red delete and the way back), "rp-1-form" (the root password's set button and way back), "lists-3-customers-preview" and "staff-20-preview" (an import's preview: add and choose another), "orders-2-new" (the order's save).
3. The tables, each scrolling sideways below one least width, never the page: "orders-1-list", "staff-1-list", "lists-1-customers", "reconcile-1-requests", "pk-2-passkeys" and "tm-1-list". On a PC the width shows no scrolling; a table kept its columns and only its least width changed, from five different widths to one.
4. Left as they were, on purpose: the row of buttons inside each line of the operator's clients list ("op-5-dashboard") and colleagues list ("tm-1-list"), which keep their own tighter gap and no wrap, since a table cell needs both; and the sign-in doors' buttons (item 651).

You should see the same head, the same button row and the same table scroll on every page.

**Question: is this the one page you want, its head, its buttons in one row at the block's end, its tables below one width?** Say yes or no; with a no, name the screen and the slot (title, line under it, status, way back, buttons or table).

### The settings page's card (the branding campaign's first milestone; the four blocks and the preview)

Open the app's ridge address and sign in as a person who may edit settings. Do this on a PC and again on a phone.

1. Press "Settings" in the menu. Read the page down: Identity, Pictures, Color and frame, Languages, then the save. The preview is beside the blocks on a PC and above them on a phone.
2. Type another name and pick another colour, or type a colour. Watch the preview's header and sign-in card take both while the app around keeps the saved look.
3. Press the save, then reload the page.

You should see the four blocks holding what you saved, and the whole app in the new name and colour after the save.

**Question: does the page read in clear sections, and does each field still save?** Say yes or no; with a no, name the block.

### The tab and phone-app icons' card (the branding campaign's last milestone; the company's icon on a phone)

Do this on an iPhone, in Safari, on your demo copy's link, as a person who may edit settings. The phone takes the icon once, when the app is added, so upload before you add.

1. Open the copy's link and sign in. Press "Settings", then "Upload phone app icon" in the Pictures block, and choose a square picture of at least 512 pixels. A picture the page cannot use says why under its field.
2. On the same signed-in page, press Safari's share button, then "Add to Home Screen". Read the name and the icon it offers, then add it.
3. Open the new icon from the home screen.

You should see the company's name and the icon you uploaded (a mark in the company's colour with its first letter where none is uploaded) when adding, and the app open full screen on the company's own page, never an unknown-company screen, with the bar in the header's colour. On a PC, the browser's tab shows the company's tab icon.

**Question: does the phone app read as the company's, its name, its icon and its bar?** Say yes or no; with a no, say what the phone showed.

## Next, in order

What comes next, in the order the human's page on the orchestrator branch lists it (the evening's session refreshes this list from it):

1. The working rules are trimmed on a schedule, once their pages pass their word limit, rather than when
   someone happens to notice.
2. Pinning the test browser's version gets a home the index can find; today only one recap records it. It
   waits for the check of the documents' citations, which touches the same pages.
3. CI's runs on this machine, the wait for the test lock and CI's cache are each brought under 15 minutes.
   It waits behind this week's milestones.
4. The scripts that picture the legacy app's screens, parked for now.
5. The parked open items, taken up again.
6. What got in `p1`'s way when they tried the app on ridge is fixed and live, so the staff of a small
   business can use it without stumbling there.
7. The rules that hold in every project reach the kit, the shared set of working rules named in the
   [front page](../README.md#where-to-look), in its own words, so every project started has them.
8. The human reads the page above again after a week and says how it felt; what still costs effort is
   changed from those words.

Open items a newcomer can take first, each small:

- [Item 63](open-items.md): one page test for the root-password page when the BFF refuses (403), copied
  from its 503 test. Safe: a test on the fake alone, no credential and no rule to decide.
- [Item 58](open-items.md): the walks page's two builds run one after the other, so `NODE_ENV` comes back
  as it was. Safe: build code on this machine alone, nothing deployed and nothing to decide.
- [Item 475](open-items.md): a doc comment moved back above its function, a test's label and a stale
  comment reworded. Safe: words in comments and a label, no behaviour changes.

This section is refreshed at each evening's push.

## Known gaps

The numbers are [open items](open-items.md).

1. Six wrong passwords at the sign-in or at one's own password make that name wait, 30 seconds
   doubling to 15 minutes, and a right one is refused during the wait. It is counted per name, not
   per address, so one guesser trying many names meets only the door's throttle, and each invented
   name leaves a small record (open item 256).
2. Five alarms are written in `ops/env.yml` and have run on ridge: the Slack steps were done, the stack
   was updated with the two IDs, a forced alarm reached the channel, with its return to normal, and the lost-entry alarm went off on one test line and reached it
   ([the watch](../ops/README.md#the-watch), open item 1); the continuous copy of the records and its
   restore have run on ridge, and the drill's restore read back (item 6).
3. A client's own production stack (item 4) and the public address in front of ridge's c-storage
   (item 13) are not built.
4. The console's passkeys are tested in Chrome only, and adding one in Safari may be refused
   (item 30). Adding and removing operators is built and in `main` (rows B1 and B2 above).
5. Two UI tests fail now and then under a heavily loaded machine (item 56), so the gate can read red
   without a defect.
