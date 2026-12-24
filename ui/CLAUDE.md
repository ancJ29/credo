# ui

Stack: React with Mantine, Vite, Vitest on jsdom · Gate: `pnpm check` from the root, which runs this package's typecheck, lint and tests at 100 % · Ship: the files in S3 behind CloudFront

Everything a browser draws: the client app and the operator console, one bundle chosen by address.
Its only door to the back end is the object `ui/src/api.ts`'s `createApi` makes.
How it behaves, which a person at a screen can be surprised by:
[the memo](../docs/memo/ui.md), one section per claim.
How a screen is built (widths, kinds of screen, parts, words, what a company's settings change, when it is ready):
[the UI convention](../docs/conventions/ui.md), read before any screen is added or changed.

## What belongs here, and what does not

- **A screen, the words it shows, and the fake that lets it be walked** belong here. Which app a
  new screen belongs to is decided by its address: `ui/src/App.tsx`'s `App` picks the app
  (which address gets which is in [the code memo](../docs/memo/ui-code.md#where-a-call-goes-in-order)), and a screen
  is mounted in the one file that serves its address. What both apps import is common, and the
  repo records it nowhere but in those two files' imports
  ([open item 166](../docs/open-items.md)).
- **A name, bound, width or wire shape that another package reads, or that must agree with a value there (a server's
  limit), belongs in `shared/`**, not declared here. One that only the UI reads is declared once in `ui/`, and never in
  `design-system/` unless it is part of the look.
- **A rule the server must hold belongs in `bff/`;** a screen never guards.
- **`ui/frame-mock/` and `ui/signin-mock/` are static looks, outside lint,** not product code.

## The directories of `ui/src`

Where each directory sits and the road one screen's call takes through them: [the code memo](../docs/memo/ui-code.md).

Each but the last finishes "everything in here is a ___", by [`code.md`](../docs/conventions/code.md)'s C17;
a directory of your own making is not on this list and is not a directory (vitest's own
`__snapshots__/` beside a test aside), and a file with no sentence stays at the top.

- **`pages/client/`**: a screen the client app mounts at a path, and no other app mounts
  (`ui/src/pages/client/ListPage.tsx`'s `ListPage`); `App` draws one of them itself, `UnknownClient`, where the gallery's address is opened on a phone.
- **`pages/operator/`**: a screen the operator console mounts at a path
  (`ui/src/pages/operator/ClientsPage.tsx`'s `ClientsPage`).
- **`pages/`, loose**: a screen drawn by both apps or by `App` before either (`ui/src/pages/MorePage.tsx`'s
  `MorePage`, routed by `ui/src/ClientApp.tsx` and `ui/src/OperatorApp.tsx` alike; `ui/src/pages/SignUpPage.tsx`'s
  `SignUpPage`, drawn by `App` at `/sign-up`). A screen's own frame that both apps reach lives beside that
  screen, not in `frame/` (`ui/src/pages/SignIn.tsx`'s `SignInFrame`; `SignIn` itself is the client's alone and is
  drawn outside any route), and the wait words of the doors and the own-password page are `ui/src/pages/waitWords.ts`.
- **`frame/`**: the frame a screen is drawn inside: the shell, the providers, the boot, the load
  state (`ui/src/frame/Shell.tsx`'s `Shell`, `ui/src/frame/Loaded.tsx`'s `Loaded`).
- **`parts/`**: a piece a screen is built from that knows a record, a server call or a screen's own
  words, and that no route mounts (`ui/src/parts/PageShell.tsx`'s `PageShell`; `ui/src/parts/DetailCards.tsx`'s
  `DetailColumns`); it never imports `pages/`. A piece that only draws a look is a component, and a module
  with no screen goes to the top level.
- **`design-system/`**: the look in one place: a token, the app's own theme and the six palettes
  (every colour is made from the company's one, but the named fixed sets of `docs/conventions/ui.md`'s section 5, `ui/src/design-system/brandPalette.ts`'s `buildPalette`; `ui/src/design-system/appTheme.ts`'s `themeOf`, `ui/src/design-system/palettes.ts`'s `PALETTES`,
  `ui/src/design-system/tokens.ts`'s `ROLES`, the text on a colour in `ui/src/design-system/onBrand.ts`'s
  `onBrand`), and the gallery page that shows the parts (`ui/src/design-system/Gallery.tsx`'s `Gallery`,
  served at `/48b74d079/gallery`; each part's entry is a row of `ui/src/design-system/entries.tsx`'s
  `ENTRIES`). **The rules of the look, the goal and where to look are in
  `ui/src/design-system/guideline.ts`'s `GUIDELINE`: read it before drawing a screen, and ask what it
  does not say.**
- **`components/`**: a piece of the design system, in a level directory (`atoms/`, `molecules/`,
  `organisms/`), with its gallery entry; Mantine stays the base
  (`ui/src/components/atoms/StatusBadge.tsx`'s `StatusBadge`,
  `ui/src/components/molecules/DetailField.tsx`'s `DetailField`,
  `ui/src/components/organisms/SectionCard.tsx`'s `SectionCard`). A level is set by what a piece
  is: an organism is a block of a page, whatever it holds; below that the content test stands: an atom holds no part of ours, a molecule at least one atom of ours (`ui/src/components/organisms/DoorPage.tsx`'s `DoorPage`, the doors' template, is an organism); a piece imports
  only from the levels below, never its own, but an atom may draw `Tooltip` and `BottomSheet` (the lint names both). Every look a screen needs gets its part and gallery entry
  first, even at its first use: the rules are in the guideline.
- **`landing/`**: a page the build writes as static HTML for a visitor not signed in, never mounted by a route
  (`ui/src/landing/pages.ts`'s `LANDING_PAGES`; `ui/landingPages.ts` is the build step that writes them;
  `ui/src/landing/pictures/` holds the app's phone screens they show, two languages each, kept by the capture command).
- **`i18n/`**: the dictionary (`ui/src/i18n/en.ts`'s `en`).
- **`mock/`**: the standalone harness that draws a screen on fake data
  (`ui/src/mock/MockPage.tsx`'s `MockPage`).
- **The top level**: an entry, a route table, or a module with no screen in it: the API client,
  a sheet, a port (`ui/src/api.ts`'s `createApi`).

A test sits beside its subject, and beside the app where the subject is the app
(`ui/src/App.test.tsx`). A flow test with no source of its name (`ui/src/pages/client/Access.test.tsx`,
`ui/src/pages/operator/OperatorWalk.test.tsx`) sits in the directory of the screens it walks, and one
that walks the frame or the dictionary sits in `frame/` or `i18n/` (`ui/src/i18n/words.test.tsx`). A
stylesheet sits with the one directory that imports it (`ui/src/components/molecules/FilterBar.module.css`),
or in `frame/` when importers stand on both sides (`ui/src/frame/frame.module.css`). A helper that tests share lives in `ui/tests/`, never under `src/`; a test file sits beside its subject.

## The file to copy

- **A screen:** `ui/src/pages/client/ListPage.tsx`'s `ListPage`, which takes `PageProps`, reads through `useCopy` and draws through `Loaded`; the steps, for the client's screen and the console's, are [`ui-code.md`'s "Where a new screen goes"](../docs/memo/ui-code.md#where-a-new-screen-goes). A list the browser keeps a copy of is read through `useCopy`
  (`ui/src/copies.ts`); several days of one kept by day (the orders' weeks) through its `useCopies`; every other read goes through `useLoad` and `<Loaded>`; there is no other way, and the reads outside them are the exceptions [`code.md`'s read rule](../docs/conventions/code.md#server-data-and-client-state) lists; for a form, `ui/src/parts/ProductForm.tsx`'s `ProductForm`.
- **A second kind of record:** an entry in `ui/src/listSheet.ts`'s `LISTS`, and one entry in each
  record keyed by the kind in `ui/src/pages/client/RecordPage.tsx`'s `RecordPage` and
  `ui/src/pages/client/ListPage.tsx`'s `ListPage` (its add window, one entry per kind); never a copy of a page. A list page
  takes `ui/src/parts/PageShell.tsx`'s `PageShell` for its heading, action row and `Loaded`, and
  `ui/src/parts/KindRecords.tsx`'s `KindRecords` for its rows.
- **A call to the back end:** a method on `createApi`, with its twin in `ui/src/fake.ts`'s
  `createFakeApi`, which must answer the same shape, and a row of `ui/src/queries.ts`'s `STALE_AFTER`, naming the reads
  the call makes stale or `NOTHING` (`tsc` asks for it).
- **A save:** `ui/src/useSave.ts`'s `useSave`, in every screen that writes: busy through the call, the outcome of the
  last one, a 400 read as refused where the screen asks. A record's page edits through `ui/src/useRecordEdit.ts`'s
  `useRecordEdit` on it and says the outcome with `ui/src/components/organisms/SaveMessage.tsx`'s `SaveMessage`.
  There is no second way: a screen or a part that still writes its own save moves onto `useSave` in the piece that next changes it, whatever for, a restyle included; a new one never writes its own.
- **A screen's test:** `ui/src/pages/client/ListPage.test.tsx`, which opens the whole app through
  `ui/tests/open.tsx`'s `openApp` and walks a person's story.
- **A message to the next page:** handed in the address's state, taken once, through one helper, and dropped when what it says
  is no longer so (the one helper is still to be made).
- **A word:** both dictionaries, `ui/src/i18n/en.ts` first; `vi.ts` takes its shape from it. A test finds a word by
  `DICTIONARIES[language]`'s key (`const words = DICTIONARIES.en`, as in
  `ui/src/parts/Settings.test.tsx`), never typed: the wording is the partners', and a typed word reddens
  the test at the next returned file. An interpolated sentence is found as `t(key, values)`, or as `words.<key>` with its `{{…}}` filled; never typed whole. A test never checks a dictionary's value. A name, a code or a number stays typed, since it is data.

## This package's own rules

None minted: [code](../docs/conventions/code.md) governs this package, and a reviewer invokes it
by these headings.

- **Before a new screen**: any new screen, for the places it touches beyond its own file.
- **Server data and client state**: a screen that reads, keeps or re-reads server data.
- **The winner, named**: a form reporting a refusal; a screen reaching its data other than by
  `PageProps`; a part asking its width, which it does with `useMatches(node, query)`, since
  `useMediaQuery` reads the page's window, not the frame's.
- **A stylesheet and a test's name**: a test that reads a stylesheet as text, or is named after a bare number or before a bracketed review tag; an eslint `no-restricted-syntax` in test files holds both: a `readFileSync` of a `.css` path, and an `it`, `test` or `describe` name that starts with a digit, a review's tag (`C14:`) or `row N:`, or ends with a bracketed review tag.
- **A typing test**: a test that types, which sets up `userEvent.setup({ delay: null })`, since a bare
  `userEvent.type` fails under load; an eslint `no-restricted-syntax` rule on a bare `userEvent.type` call holds
  it (open item 27).
- **One home for one decision**: a second kind of an existing screen, or a name or status meaning
  written out again.
- **The patterns to copy**: a new call to the back end, or any `fetch` in a component.
- **Where a client's difference lands**: a screen that differs for one company
  ([the memo](../docs/memo/divergence-and-caching.md#1-where-a-clients-difference-lands)).

## Non-obvious facts

- **`useLoad` is named by its query key and its arguments**; the why and the hazard of a missing
  argument are in [the code memo](../docs/memo/ui-code.md#what-looks-wrong-but-is-not).
- **A page never answers a 401 or 403 itself:** `ui/src/page.ts`'s `refusal` signs the person out
  or has the app read who they are again, and the page shows its failure.
- **The operator's door is drawn outside the client's boot,** which asks a company's settings
  first; an operator belongs to no company (`ui/src/App.tsx`'s `App`).
- **`ui/src/tunnel.test.ts` scans every source file of `ui/src` but the tests:** none but `ui/src/api.ts` and `ui/src/tunnel.ts`
  may name `ROUTES` or write `/api/`, so a page that builds an address itself turns it red.
- **The two `main.tsx` entries are outside the 100 %,** held by tests elsewhere
  (`ui/vitest.config.ts`'s comment); logic put in one is unchecked.

## Where the rest is

- The big picture: [`architecture.md`](../docs/architecture.md#at-a-glance).
- The cross-package rules: [`code.md`](../docs/conventions/code.md).
- The sibling to copy: [`bff/CLAUDE.md`](../bff/CLAUDE.md), the other half of the same wire.

Revised 2026-12-06, the human's words "thank you, all as recommended" to the UI code review's item 8 (a save has one way, `useSave`, and a record's page edits through `useRecordEdit`). Revised 2026-12-03, the human's words "all yes" to the week's review (`useCopy` is the way a kept list is read, a part asks its width with `useMatches`, a bound only the UI reads stays in `ui/`, the typing test is a rule held by eslint, no new test reads a stylesheet).
Revised 2026-12-10, the human's words "all yes, as recommended" to the week's review (the read rule names `useLoads`, R19; the icon strip's stylesheet fact is dropped, no test has read it since 12-03, R20; a screen that writes its own save moves onto `useSave` in the piece that next changes it, whatever for, R21; a lint holds a stylesheet read as text and a test's name, R25).
Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: "A word" says an interpolated sentence is found as `t(key, values)`, or as `words.<key>` with its `{{…}}` filled, never typed whole, and a test never checks a dictionary's value (R20).
Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: the `components/` line says an atom may draw `Tooltip` and `BottomSheet`, which the lint names (R23, with finding 77).
Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: the `design-system/` line says every colour but the warning dot's fixed orange and the white on a tip is made from the company's one (R24).
Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: the `components/` line says an organism is a block of a page, whatever it holds, and below that the content test stands (R25).
Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: the directories say a helper that tests share lives in `ui/tests/`, never under `src/`, and a test file sits beside its subject (R26).
Revised 2026-12-24, the human's words "yes to both, as recommended" to the week's review: a screen's own save moves in a restyle too (R13); a message handed to the next page is taken once (R14).
