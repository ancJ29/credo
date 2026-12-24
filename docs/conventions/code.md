# Code

This page is for a new developer, and for every session that adds or changes code here. After it you know where a new file goes and which file decides how each part behaves. You also know the one way to write each job the code already does in two ways.

**These rules bind every session that adds or changes code.** How the code here is written is the machine's own decision, so the project's owner does not approve it. Where these rules say "the human", they mean that owner, whom the partner pages call "us". The page names one way only where the code holds two ways of doing one job. It names the file to copy where the code already holds the shape.

The page answers "where does this code live, and what do I open or copy". [How credo is built](../architecture.md) answers how the system is put together, and is not repeated here. Three decisions are the owner's and not the machine's: where a client's own difference lands, that a tier changes what a screen offers and never how it behaves, and when server data may be cached. [That memo](../memo/divergence-and-caching.md) holds them, with what a yes commits to. This page holds the rules as they stand. Its dated history is at the end.

## At a glance

**A decision has one home.** The rule is held by the code that does the work, not by whoever
reads the diff. The review's cost sat in one habit: a decision written out by hand in several
places, with nothing failing when a copy is missed.

| The next change | The one way | Copy | [Marks](#how-to-read-a-rule) |
| --- | --- | --- | --- |
| reaching the back end, or storage | one object, handed down, never imported into a screen | `ui/src/api.ts`, `bff/src/server.ts`'s `buildBff` | next copy · reader |
| a name, a bound, a width, a status's meaning; a time worked out from another bound | one exported declaration, imported; the worked-out time written as its sum (C25) | `shared/`, `shared/src/calls.ts`'s `CALL_WAIT_MS` | next copy · reader |
| a new route | its own module: resolve, authorise, parse, then storage | `bff/src/routes/staff.ts`'s `parse(saveEmployeeRequestSchema, request.body)` | next copy · reader |
| a second kind of record; what else differs by a kind | a parameter on the one body; what differs by the kind, a record keyed by the kind (C26) | `ui/src/pages/client/ListPage.tsx`'s `ListPage`, `ui/src/listSheet.ts`'s `ROWS` | next copy · reader |
| pointing at a record | its hidden id, never its code, which a person may change at any time (C30) | `shared/src/orders.ts`'s `customerId` | holds · check |
| a transaction (an order, a delivery, and the kinds to come) | filed by the day it was made, its id says that day and alone finds it; a list by another date is a filter over the last 90 days read five at a time (C31) | `shared/src/ids.ts`'s `FILED`, `ui/src/copies.ts`'s `useMadeDays` | holds · check |
| a refused save | the message on the field | `ui/src/parts/ProductForm.tsx`'s `ProductForm` | next copy · reader |
| a client's own difference | config; else that client's own page, on the human's call | `shared/src/fields.ts` | next copy · reader |
| a kind of business (a trade, a demo shop) | config only: a company's settings and records, one entry of `shared/src/demo-kinds.ts`; a new need a company's setting, off by default; no code reads a kind or a client (C32) | `shared/src/demo-kinds.ts`, `shared/src/flow-config.ts`'s `confirmFirst` | holds · reader |
| reading server data | a list the browser keeps a copy of, `useCopy`; several days of a list kept by day (the orders' weeks), `useCopies`; every other read, `useLoad` and `<Loaded>`; no other way, no store | `ui/src/copies.ts`'s `useCopy` and `useCopies`, `ui/src/page.ts`'s `useLoad` | holds · reader |

- **One decision, one home**, and the best home is one the working code appends to
  ([one home](#one-home-for-one-decision)).
- **Where two patterns compete the winner is named**, and the loser is not copied again
  ([the winner](#the-winner-named)).
- **Three mechanisms are held by a check; five more rules are counted by `pnpm counts`, which shows drift and stops nothing; the rest are held by a reader**
  ([how to read a rule](#how-to-read-a-rule)).
- **Where a client's difference lands, and when server data may be cached, are the human's decisions**,
  with what a yes commits to, in [that memo](../memo/divergence-and-caching.md).
- **The one file to open for a part, and where each new file goes**
  ([where a new thing goes](#where-a-new-thing-goes)).

## How to read a rule

| Mark | What it says |
| --- | --- |
| `holds` | the code already follows this everywhere the rule reaches |
| `next copy` | it does not. The rule binds the next file written and fixes none of the existing ones: no piece is asked to go back, and the counter-examples named below stay as they are until a piece touches them for its own reason |
| `check` | following the rule makes a check: a command in [the gate](../../CLAUDE.md#the-gate) goes red on a breach |
| `reader` | nothing goes red. A reviewer reading the diff is the guard, and for C1, C4, C5, C6 and C7 `pnpm counts` also shows the drift without stopping it |

The rules stand in the sections below, and the glance table above is a view of them, marked the
same way. **Each carries an id, `C1` onward, in the order the sections hold them, minted once and
never renumbered or reused**, the discipline [`open-items.md`](../open-items.md) keeps for its items.
A table that reports on the rules is read against the ids, and a rule that is retired leaves its id
unused.

**A guideline states no count or size of the code that no check holds; it names where to read it (`wc -l <file>`, `ls <dir>`), as C19 does.** Five such counts went stale in a week with nothing red.

**How much of the code follows C1, C4, C5, C6 and C7 is read by running `pnpm counts`, never
typed into this file.** It prints each count with its blind spot beside it, never reds, and ends with
the table of the living documents' citations. Beside them it names the files under `ui/src/pages/` and `ui/src/parts/` that call `refusal(` by hand, outside `useSave` and the read hooks (C1's third bullet, `scripts/src/counts.ts`).

**The rules marked `check` are held by mechanisms** (`pnpm counts` and the gate show which): the registration function that appends a
route's pattern to the list a test reads (`Server.handle` in `services/c-storage/internal/server/server.go`, held by
`TestEveryRegisteredRouteIsListed`), written before the review. C15 names it as a shape to copy. C2
makes it a rule, `next copy`, so nothing fails anywhere but that one place. Another is a lint: C18's `no-restricted-syntax` rules in `eslint.config.js` (`WIDTH_RULES`), in the gate's first row, go red on a `useMediaQuery` or a bare `matchMedia`.

**Every other rule carries the
mark `reader`; some of them are also counted by `pnpm counts`**. Making them checks is what the structure review's own open item exists to do, one check at a time
([open item 160](../open-items.md)).

## Where a new thing goes

**Nothing in this section is a new rule.** It states where the code already puts each kind of file
and which file decides each part. Every row links the rule that binds it. For how the system is
put together, read [`architecture.md`](../architecture.md); this section answers only where the
code lives.

**The shape of a package:** which directories a package has is that package's own decision, made by
[the shape of a package](#the-shape-of-a-package) and written in that package's own `CLAUDE.md`. A
reader asking where a file goes opens the guideline of the package it goes in. This section does not
hold a layout for all of them.

Go is divided by internal package instead (`services/c-storage/internal`), one
package to a thing in the running system. A file is named for the thing it serves, never for its
layer, and a screen's test sits beside it, named for the screen (`<Name>Page.test.tsx`) or for the flow it walks (`StaffPages.test.tsx`).

### The one file to open, by part

This table is by part, by what decides the file to open; [the codemap](../architecture-detail.md#the-codemap) is by folder, and each links the other, so neither grows the other's axis.

| The part | What decides it | Next, if that was not enough |
| --- | --- | --- |
| which app an address gets | `ui/src/App.tsx`'s `App`; the gallery's door is its `isGalleryPath`, the public sign-up page's its `isSignUpPath`, the operator's its `isOperatorPath` | `ui/src/ClientApp.tsx`, `ui/src/OperatorApp.tsx` |
| what is on screen before any data, and when the service does not answer | `ui/src/frame/Boot.tsx`'s `Boot` | the verdict is `ui/src/boot.ts`'s `boot`, whose catch answers the failing case |
| what one page shows while loading or after a failed load | `ui/src/frame/Loaded.tsx`'s `Loaded` draws it | `ui/src/page.ts`'s `useLoad` and `ui/src/copies.ts`'s `useCopy` decide the state: a failed re-read over data held keeps the data, and only a refusal or no data fails |
| what every screen is handed | `ui/src/page.ts`'s `PageProps` | built at `ui/src/ClientApp.tsx`; see [the winner](#the-winner-named)'s third row before assuming it |
| the words a screen shows | `ui/src/i18n/en.ts`'s `en`, whose shape `vi.ts` must match | — |
| a list of customers or of products | `ui/src/listSheet.ts`'s `LISTS`, drawn by `ui/src/pages/client/ListPage.tsx`'s `ListPage` | `bff/src/routes/lists.ts` serves both |
| the day an order is filed under | `ui/src/day.ts`'s `localToday` — the browser's calendar day, not the server's clock | — |
| whether a call is allowed | `bff/src/guard.ts`'s `guarded`, the guard each route names on its own line (the app does not start without one), whose rights `bff/tests/guards.ts` lists | who the caller is, `bff/src/app.ts`'s `signedIn`; the booleans, `shared/src/permissions.ts`'s `resolvePermissions`; the catalogue, `PERMISSIONS` |
| what a failure becomes on the wire | `bff/src/errors.ts`'s `replyFor` | a 400 that names its field, `bff/src/errors.ts`'s `parse` |
| a person's sign-in | `bff/src/routes/sign-in.ts`'s `registerSignInRoutes`, in the route on `ROUTES.signIn`; every way in ends in `bff/src/app.ts`'s `signInAs` | the refusal and why it names nothing, the same route's one answer for an unknown name, a wrong password and a person who left |
| which records exist, and under which key | `shared/src/records.ts`'s `recordKeys`, the layout's one home | — |
| how the back end reaches storage, and how long it waits, and the call's budget | `shared/src/c-storage.ts`'s `DEFAULT_TIMEOUT_MS` (5 s), the signal, `AbortSignal.timeout(timeoutMs)` | `bff/src/server.ts`'s `buildBff` builds the one client, and `bff/src/deadline.ts`'s `createDeadline` ends each wait at the call's budget |
| what [c-storage](../partners/words.md#c-storage) will answer | `Server.handle` in `services/c-storage/internal/server/server.go`, which registers a route and appends its pattern to the list a test reads | `services/c-storage/internal/` by package |
| what `pnpm stack`, `pnpm fake` and `pnpm demo` do | `scripts/src/cli.ts`, which drives `withStack`, `withFake` and `startDemo` (imported from `./fake`, `./demo/apply` and `./stack`) | `scripts/src/stack.ts`, `fake.ts` |
| which commands must be green | [the gate](../../CLAUDE.md#the-gate) | [QA](qa.md)'s rule 6 for which of them a step runs, unless the way of working in force, the orchestrator's (its page is the CLAUDE.md on the `orchestrator` branch, "Commands and coders"), replaces it: a piece merges on its coder's light check, see [section 8 of the first-change page](../partners/first-change.md#8-run-the-checks-then-hand-it-in); that page is local, not on GitHub |
| what the human runs against [ridge](../partners/words.md#ridge) | [`ops/README.md`](../../ops/README.md) | each script's log in `logs/` in the credo root |

### Where a new file goes

| A new … | Where it goes | Copy | The rule |
| --- | --- | --- | --- |
| screen | `ui/src/pages/client/<Name>Page.tsx`, or `pages/operator/` for the operator's console, or `pages/` itself for one both apps mount or `App` draws before either, with its test beside it, `<Name>Page.test.tsx` or a flow's name | `ui/src/pages/client/ListPage.tsx`'s `ListPage` for a list of a second kind | the places it touches, [before a new screen](#before-a-new-screen) |
| word a screen shows | both dictionaries, `ui/src/i18n/en.ts` and `vi.ts` | — | [before a new screen](#before-a-new-screen) |
| [BFF](../partners/words.md#bff) route | its own module, `bff/src/routes/<area>.ts`, with `bff/src/routes/<area>.route.test.ts` beside it (`ls bff/src/routes`), and a route still declared inline has its test at the top of `bff/src`, beside the `bff/src/app.ts` that declares it | `bff/src/routes/staff.ts`'s `parse(saveEmployeeRequestSchema, request.body)` for the order: resolve, authorise, parse, then storage | [the winner](#the-winner-named), and C10's bound on a route file |
| read or write of a record kind | a module of its own, never the route closure | `bff/src/records/staff-list.ts`'s `readEmployee` | [the winner](#the-winner-named)'s second row |
| name, bound, status meaning or wire shape | `shared/src/<area>.ts`, re-exported from `shared/src/index.ts`, one `export *` an area, and `demo` deliberately absent from it | `shared/src/records.ts`, `shared/src/permissions.ts` | [one home](#one-home-for-one-decision) |
| c-storage route | `services/c-storage/internal/server/`, registered through the function that appends its pattern | `Server.handle` in `services/c-storage/internal/server/server.go` | [the patterns to copy](#the-patterns-to-copy) |
| local command | `scripts/src/<name>.ts` holding the work, with a `<name>-main.ts` of wiring only, as `fake-main.ts` shows | `scripts/src/fake-main.ts` with `fake.ts` | [the patterns to copy](#the-patterns-to-copy), entry points hold no logic |
| [walk](../partners/words.md#walk) | `walk/specs/<name>.spec.ts`, its name in the walk table at `walk/run.sh`'s `WALKS`, its base images in `<name>.spec.ts-snapshots/` beside it | an existing spec | [before a new screen](#before-a-new-screen) |
| screen on the walks page | `visual/src/` | `visual/src/walks.ts` | [before a new screen](#before-a-new-screen) |
| ops script or template | `ops/`, its steps added to the runbook in `ops/README.md` | its siblings in `ops/` | [the gate](../../CLAUDE.md#the-gate)'s rows 3 to 5 are what an `ops/` change needs |

### Where a reader still has to follow a chain

Named because a structure can be disciplined and still be slow to read under pressure, and because
the 2026-11-08 review measured the first and not the second. These are not rules and nothing here
asks for a fix.

- **A 403 takes four hops to explain.** `bff/src/guard.ts`'s `right` asks one boolean through `shared/src/permissions.ts`'s `can`; the caller is
  built by `signedIn`, whose view comes from `viewOf`, which resolves the
  booleans through `shared/src/permissions.ts`'s `resolvePermissions` over the layers its `layersOf` returns. And the data
  that decided it — the [tenant](../partners/words.md#tenant)'s setup and the person's own layer — is in two records, not in any
  file a reader can open.
- **How a screen gets its data cannot be read off the screen.** The one way is handed down in
  `PageProps` (`ui/src/page.ts`'s `PageProps`), and [the winner](#the-winner-named)'s third row records how
  many screens import the client directly instead. Until that is one way, a reader opens the
  particular screen's imports first.
- **Two routes do not use the one error path**, so a wrong reply shape is not always explained by
  `bff/src/errors.ts`'s `replyFor`; [the winner](#the-winner-named)'s fourth row names both.

## One home for one decision

**C1 · A name, a bound, a width, a status's meaning or a path derivation is declared once and
imported; no file reads another file's source text to check that two copies agree.**
`[next copy · reader]` *Why:* a
missed copy fails nothing — `walk/run.sh`'s `listing_env` still hands out `CREDO_OPERATOR_PASSWORD`, a name
dropped when the operator console replaced it with `CREDO_OPERATOR_LINK`, and a wrong name reads as
`undefined` and fails at some later assertion in another file.

A comment names the constant, never its value: a doc comment that writes out a bound ("at most 40 characters") goes
stale with nothing red. No doc comment stands directly above another (a file's first comment aside), since the upper one describes something else; a lint is to hold this and is still to be built. A part's description is written once, in its `entries.tsx` row; its doc comment says `See its gallery entry.` and writes no value. A part whose doc comment still copies its description gives the copy up in the piece that next changes it. Where a shell script needs a list `shared` declares, it asks the product (`ridge_cli`) or reads
a file the product writes; it never holds a copy. Where TypeScript must keep under a bound a Go service declares, one TS constant holds it beside the service's client, and a test against the real service sends that many and one more.

The review's worst instances are the shape to recognise. Each has since been given the one home named at the
end of its line:

- Eleven environment names were minted in `scripts/src/cli.ts`, ten of them in one block, `CREDO_COPIES` apart. Twelve `walk/specs/*.spec.ts` read them as string literals. They now come from `STACK_ENV` in `shared/src/env.ts`.
- The retry bound was four constants all `3`, in `bff/src/records/staff-records.ts`, `bff/src/records/operators.ts`, `bff/src/routes/orders.ts` and `bff/src/calling/sessions.ts`, so whoever found one believed they had found the bound. It is now `ATTEMPTS` in `shared/src/c-storage.ts`.
- What a 403 means was re-decided in five screens: the customer's add page, the customer's page, the product's page, `ui/src/pages/client/PersonPage.tsx`'s `PersonPage`, and `ui/src/pages/client/SettingsPage.tsx`'s `SettingsPage`, which re-implemented the helper rather than calling it. The first three are now the add window (`ui/src/parts/AddRecordDialog.tsx`'s `AddRecordDialog`, one for both kinds, held by `ui/src/pages/client/ListPage.tsx`'s `ListPage`) and `ui/src/pages/client/RecordPage.tsx`'s `RecordPage`. The meaning is now `refusal` in `ui/src/page.ts`, which returns the kind of refusal.
- "List under a prefix, refuse a truncated answer, parse each one" was written four times, in `bff/src/records/clients.ts`, `bff/src/routes/lists.ts`, `bff/src/routes/orders.ts` and `bff/src/routes/staff.ts`, the last three as a local function each, while `bff/src/routes/orders.ts` already held the general version. It is now `every` in `bff/src/records/records.ts`'s `recordTools`.
- The three screen widths were declared four times, in `visual/src/walks.ts`, `walk/support.ts`, `ui/src/mock/MockPage.tsx` and `ui/src/mock/Frame.tsx`. They were held level only by a regex in `visual/src/walks.test.ts` that read one of them as source text, so a reformat broke the check and a fifth copy would not have tripped it. They are now `WIDTHS` in `shared/src/widths.ts`.

**C2 · Where the one home can be a list the working code appends to, make it one**, so a missed edit is
a red and not a green — the model is the registration in [the patterns to
copy](#the-patterns-to-copy). `[next copy · check]` The one place the shape exists is held by a
test; everywhere else nothing fails.

**C3 · Parameterise a second kind rather than copy its screens: the kind as data down to what differs.** `[next copy · reader]` A per-kind entry holds the boxes, and the add's flow (its id, the code box, the own fields, the save, what follows) is written once.
The customer's and the product's pages were the same page shell written twice, and their add
screens the same again; a third kind would have paid it a third time, and changing how a conflict is
offered was an edit in two files nothing made you find. They are now one page for each job, with
the kind as data: `ui/src/pages/client/RecordPage.tsx`'s `RecordPage` and
`ui/src/pages/client/ListPage.tsx`'s `ListPage` (its add window), each holding one entry per kind in a
record keyed by the list kind, so a kind added to `ui/src/listSheet.ts`'s `LISTS` without an entry
there is a type error and not a screen that silently draws the wrong one. The list pages share
`ui/src/parts/PageShell.tsx`'s `PageShell` and `ui/src/parts/KindRecords.tsx`'s `KindRecords`. **The
kinds have one home:** what the kinds are is declared exactly once, in the list table, and the type
is derived from it. What the record page and the add page hold per kind are different facts about
that one key, never a fact written twice, and the test is that a kind added only to the list table
is a compile error in each of them (and in the dictionary's words for it). The records are not in
the list table because the forms import it and a form held there would be an import cycle. A form
that differs for real stays its own (`ui/src/parts/CustomerForm.tsx`'s `CustomerForm`,
`ui/src/parts/ProductForm.tsx`'s `ProductForm`).
*Why:* the lists already prove the cheaper shape — `bff/src/routes/lists.ts` serves both from one
body registered twice (`bff/src/routes/lists.ts`'s `registerListRoutes`) and
`ui/src/pages/client/ListPage.tsx`'s `ListPage` draws both from one table.

## The winner, named

**Where two patterns do one job, the one below is the one to write; the other is not copied
again.** *Why:* the next piece copies whichever it meets first, so import order is currently making
design decisions. For the first row the human's principle decides it outright: "don't make
user surprise or confuse", and two behaviours in one app is itself the surprise.

Every row is `[next copy · reader]`. Each is the minority shape today, and nothing goes red when the other is
written again.

| The job | The one way | Copy | How much of the code follows it, and what the 2026-11-08 review found |
| --- | --- | --- | --- |
| C4 · a form reports a refusal | per field against the shared schema, the message on the field; one alert above the card only for a whole-form refusal | `ui/src/parts/ProductForm.tsx`'s `ProductForm` | `pnpm counts` (C4: a named list of the forms); the other shapes are a `tried` flag and a guard clause with one alert (`ui/src/pages/client/OwnPasswordPage.tsx`'s `change`) |
| C5 · storage is reached in the back end | a record kind's reads and writes in a module of its own, never in the route closure | `bff/src/records/staff-list.ts`'s `readEmployee` | `pnpm counts` (C5: the calls made in a file that registers routes, against those made in a module) |
| C6 · a screen gets its data | handed down in `PageProps`, never the API client imported into the screen | `ui/src/page.ts`'s `PageProps`, built in `ui/src/ClientApp.tsx`'s `ClientAppBody` | `pnpm counts` (C6) |
| C7 · an error becomes a response | thrown, and the one handler writes the reply | `bff/src/app.ts`'s `buildApp`, in its `setErrorHandler` | the routes that write a reply themselves are the refusal of the last passkey in `bff/src/routes/operator-auth.ts`'s `registerOperatorAuth`, beside the door's hook in `bff/src/server.ts`'s `buildBff` (`pnpm counts` prints them), and the conflict reply has these spellings: `bff/src/errors.ts`'s `conflict`, which holds the current record; a bare `HttpError(409, 'Conflict')` (`bff/src/routes/lists.ts`); the flow's refusal, a `Conflict` that carries `flow:<reason>` and where (`bff/src/records/flow-act.ts`); and that reply written in `registerOperatorAuth`; while `shared/src/wire.ts`'s `conflictReplySchema` declares the schema all of them mean to meet |
| C8 · a command dispatches and fails | one dispatch with one catch, the exit codes stated once | — | `scripts/src/ridge.ts`'s `runRidge` is one chain of `if (command === …)` arms under one catch that turns a new failure into exit 1; `scripts/src/walks.ts`'s `walksCommand` is a chain of arms, some with a catch and a prefix of their own. `scripts/src/cli.ts` is outside this rule: its commands (`runBuild`, `runStack`, `runFake`, `runDemo`) are a lifecycle, not a verb table |

**C9 · A handler's steps run in this order — resolve the caller, authorise, parse the body, then touch
storage** (`bff/src/routes/staff.ts`'s `parse(saveEmployeeRequestSchema, request.body)`). `[holds · check]` for the first two steps, `[holds · reader]` for the third. *Why:* `bff/src/guard.ts`'s `guardRoutes` gives every route the steps its guard names before its body is read, and a route that names no guard makes the app refuse to start, so a route cannot skip resolving the caller or authorising (the one exception is `anyPerson` with `renews`, which reads the body to ask whether the session is made longer, and then asks the person). Nothing holds the third step: a route that touches storage before it parses passes every check in the repo.

**C10 · A route file past about 400 lines takes no new route, and a route in a module of its own is never moved back into a larger file.** `[next copy · reader]` `wc -l` gives a file's size; a new route goes in its own module, as the smaller modules already do. *Why:* `bff/src/routes/staff.ts`'s
`registerStaffRoutes` calls named groups (the largest is `registerStaffChanges`) and
`bff/src/routes/orders.ts`'s `registerOrderRoutes` calls named groups (the largest is `registerOrderBook`), split 2026-11-18 (`wc -l` gives each one's size). Each file is still the length of one read or more, so a new kind of record
still gets its own module.

## The patterns to copy

Naming the model is the rule; these are the shapes a new piece follows rather than inventing a
second one. Each row is `[holds · reader]` — the shape is what the code does today, and nothing goes
red when a new file invents a second one — except the last, which is `[holds · check]`.

| The shape | Where it is |
| --- | --- |
| C11 · one object makes every call to the back end, taking `fetch` as a parameter; storage is reached only through the client declared once and built once | `ui/src/api.ts`, `shared/src/c-storage.ts`'s `createCStorageClient`, `bff/src/server.ts`'s `buildBff` (the one `fetch` in `bff/src` is `bff/src/deadline.ts`'s, which every client sends on, but for the watch's own in `bff/src/lambda.ts`, which asks S3 and serves no call) |
| C12 · a contract declared once and passed down, never resolved by hand per caller | `ui/src/page.ts`'s `PageProps`; authorisation by `bff/src/app.ts`'s `signedIn` and `bff/src/guard.ts`'s `guarded`; loading and failure drawn by `ui/src/frame/Loaded.tsx`'s `Loaded` |
| C13 · entry points hold wiring and no logic | `scripts/src/*-main.ts` (a few lines each, but `local-main.ts`, which holds `git`, signals and a `try`, the third exception after `demo-files-main.ts` and `walks-main.ts`), `services/c-storage/cmd/server/main.go` (the process is in `internal/lifecycle`) |
| C14 · one body serving every kind, the kind as data | `ui/src/listSheet.ts`'s `LISTS`, drawn by `ui/src/pages/client/ListPage.tsx`'s `ListPage`, served by `bff/src/routes/lists.ts` |
| C15 · **a rule held by code rather than by a reviewer**: the function that registers a route also appends its pattern to a list, and a test fails when one is added without an entry | `Server.handle` in `services/c-storage/internal/server/server.go`, held by `TestEveryRegisteredRouteIsListed` in `services/c-storage/internal/server/server_test.go` |

## Where a client's difference lands

The tiers, the ladder and the commercial gate are the human's decision, and they live in
[the memo](../memo/divergence-and-caching.md#1-where-a-clients-difference-lands) with what a yes
commits to. What binds a session writing code is the glance table's row: config, else that client's
own page, never a knob on a shared body.

## Server data and client state

The stance on caching server data, the two homes for client state and the three conditions that allow a cache are
the human's decision, and they live in
[the memo](../memo/divergence-and-caching.md#3-server-data-and-client-state). What binds a session
writing code is the glance table's row: a list the browser keeps a copy of is read through `useCopy`
(`ui/src/copies.ts`); several days of one kept by day (the orders' weeks) through `useCopies`;
every other read goes through `useLoad` and `<Loaded>`; there is no other way, no store, and no
`fetch` in a component. The reads outside the two hooks are the boot's and the door's own (the settings, who is signed in, the sign-in methods and the passkey options, in `ui/src/boot.ts`'s `boot`, which `ClientAppBody` calls, and `ui/src/OperatorApp.tsx`'s `ConsoleBody`), the screens that draw their own, which [that memo's section 3](../memo/divergence-and-caching.md#3-server-data-and-client-state) names (`ServicesPage`'s check, the join page, the QR landing), and an act's own read (`SettingsPage`'s re-read, the history's next page in `ui/src/parts/PersonHistory.tsx`, the imports' re-read after a call with no answer in `ui/src/parts/ExcelImport.tsx`); the act's reads go through `refusal`, the imports' own failure aside. A read the person has no right to is not asked (`enabled`). A window that makes its one value as it opens (the QR code, the invitation) does so through `useLoad` with `fresh`, keyed by the record.

## Before a new screen

**C16 · Work the list of places one screen touches, because at least seven exist and nothing lists
them:** the page, the fake (`ui/src/fake.ts`), its route (a row of `ui/src/nav.ts`'s `TABLE` with its page in `ui/src/ClientApp.tsx`'s `elementsOf`; for the console, a route declared in `ui/src/OperatorApp.tsx`'s `ConsoleBody`), both dictionaries, its
test, its look from the guideline (`ui/src/design-system/guideline.ts`), a walk scene and a base image
before the visual report can show it. `[next copy · reader]`

*Why:* a screen that reaches the walks page without its scene and base is a screen the human cannot
judge. The project is about to add screens faster than it has.

## The shape of a package

**C17 · A package divides by what its files are — a screen, a part, the frame, a route module, a
record's reads and writes — never by their layer, and a directory earns its name only where
"everything in here is a ___" finishes in a word the product itself uses.** `[next copy · reader]`
So there is no `utils/`, no `constants/` and no `helpers/`: **a directory whose name the product does
not use is not a directory**, and the files that would have filled it stay where they are. **The
directory set is each package's own**, read off what that package's files are and **written in that
package's own `CLAUDE.md`; no package copies another's folders because the two are the same kind of
thing** — the two back ends read for this rule share no directory set, and neither one's is a subset
of the other's, so the kind of a package predicts nothing about its folders. **Where no sentence
finishes, the package stays flat, and flat is the answer rather than the absence of one:**
`shared/src` and `visual/src` are flat because every file in them is already named for the thing it
serves. **A test sits beside its subject, and beside the app where the subject is the app.**

**A further level inside a directory is added on a count of this code base, never by imitation of
another layout.** A folder per feature or module under the screens was measured and refused. The
modules it would need cannot be built, for two reasons:

- One list screen and one import screen each serve both kinds of record (`ui/src/pages/client/ListPage.tsx`'s `ListPage` and `ui/src/pages/client/ListImportPage.tsx`'s `ListImportPage`, both taking `kind`).
- Some of the UI's test files have no same-named source at all, covering a flow or a whole app rather than one screen, so several would have no module to sit in.

So meeting that shape in another repository is not a precedent here.

**A package being reorganised writes its directory set into its own `CLAUDE.md` in the same change as
the move, never before.** A guideline naming a folder that does not exist yet is wrong for as long
as the move takes. `ui/CLAUDE.md` and `bff/CLAUDE.md` do this, each written in the change that moved its package.

*Why:* nothing in the gate reads a directory, so a layer folder, a copied folder set and a package
whose `CLAUDE.md` names none of its folders all pass green. The mark is `reader` because the reader
of the diff is the only guard there is. **What would make it a `check` is a per-package tree
generated beside `pnpm counts`** — one line a directory, the package's own sentence for it written by
hand and its file and line counts generated, with the gate regenerating the tree and diffing it so a
stale one goes red. **That is not built**, and until it is a generated tree is the worse answer: a
reader trusts it and it lies with nothing red anywhere.

## Rules minted after the structure review

Each is `next copy` unless marked otherwise: it binds the next file written and fixes none of the existing ones (C18 holds, a lint keeping it).

**C18 · A part asks its width with `useMatches(node, query)`.** `[holds · check]` `useMediaQuery` reads the
page's window, not the frame's, so a part drawn in the gallery's phone frame would see the wrong width. The model is
`ui/src/components/molecules/Pager.tsx`; no part is left on `useMediaQuery`, and a lint (`no-restricted-syntax` in
`eslint.config.js`) goes red on it and on a bare `matchMedia` outside `ui/src/useMatches.ts` and `ui/src/textScale.ts` (the latter asks it for the first draw, before React).

**C19 · A screen's own state machine (address, kept state, paging) goes into a hook or module beside it** once a second
list needs it, or once the screen, a part or an app file passes about 400 lines. `[next copy · reader]` C10 bounds only two BFF files; the
staff list (`ui/src/pages/client/StaffListPage.tsx`) and the person page (`ui/src/pages/client/PersonPage.tsx`) are the
two the review measured, both past the bound, and `wc -l` gives today's size. **A screen, a part or an app file past about 400 lines that a piece grows has its state machine moved into a module beside it in that piece; no piece leaves such a file longer than it found it.** The bound is on a file that holds state; a file of small parts with none is split by what it draws. It reaches the gallery's page samples (`ui/src/design-system/Pages.tsx`), not its two tables (`entries.tsx` and `guideline.ts`). `pnpm counts` is to list the files past this bound, and the route files past C10's, each with its size at the last week's tag; that listing is still to be built.

**C20 · A "Pages" gallery sample is built from the screen's own parts.** `[next copy · reader]` A sample that draws a
screen's markup by hand names that screen, and a test holds the two together, so it cannot drift from the screen with
nothing red. A check is to go red on a dictionary key that `ui/src/design-system/` reads and no other source does; it is still to be built.

**C21 · A behaviour gets an option of its own name; it is never inferred from another.** `[next copy · reader]`
`scripts/src/stack.ts`'s `moreDemoPeople` fills 30 more people by its own name and is never read from `localSignIns`,
so a caller that wants local sign-ins gets no people unasked.

## Rules minted after the simple-code review

Each is `reader`: nothing goes red when one is broken. C25 and C27 hold. The rest are `next copy`: they bind the next file written and fix none of the existing ones, and a rule whose list does not stand yet says so in its own marks.

**C22 · A record changed in place goes through `rewrite` in `bff/src/records/records.ts`; no file writes the read, change and write-again loop again.** `[next copy · reader]` *Why:* the same retry was written by hand in file after file, each with its own failure, and a fix to one reached none of the others. Copy: `bff/src/records/passkeys.ts`, which calls it. Marks: the loops still written by hand stay until a piece touches them for its own reason; the sessions' (`bff/src/calling/sessions.ts`), whose end is not a fault, stay as they are. A piece that changes a hand-written loop's body, or moves it to another file, puts it on `rewrite`. A write of several lists goes through `changeAll`, the one loop for several. Two single records written together, which neither covers, keep a loop of their own only where it is named here: `bff/src/records/delivery-photos.ts`'s `writePhoto`.

**C23 · A function over a company's records takes the company's client alone and reads the id from it.** `[next copy · reader]` *Why:* a store and an id passed side by side can disagree, and then a company's call reads or writes another company's records with nothing red. Copy: `bff/src/records/clients.ts`'s `sweepCompany`, over `bff/src/records/records.ts`'s `TenantStorage`, which carries its `tenantId`.

**C24 · A setting the operator keeps for a company is an entry of `registerClientSetting`, never a route file of its own.** `[next copy · reader]` *Why:* the operator's session, the company's code, the tag, the conflict and the log entry were copied into each setting's route, and a change to one meant an edit in each. Copy: `bff/src/routes/settings-shown.ts`. Marks: the company's own settings document and its pictures are routes of their own in `bff/src/routes/client-settings.ts` and stay so.

**C25 · A time, or a bound, worked out from another is written as that sum or product, never as its result.** `[holds · reader]` *Why:* a result typed as a number goes stale when the bound it came from moves, and nothing says the two were one figure. Copy: `shared/src/calls.ts`'s `CALL_WAIT_MS`, which is the function's limit plus the network's margin; and the flow's ways, which are 420 only as 21 x 20 from the statuses, so the bound is written from them and not typed as `420`.

**C26 · What differs by a kind is a record keyed by the kind, so a new kind does not compile until it is answered.** `[next copy · reader]` *Why:* a test on `kind === 'customers'` sends every other kind down the other branch and draws a product for a third kind. Copy: `ui/src/listSheet.ts`'s `ROWS`, and `ui/src/pages/client/RecordPage.tsx`'s `PAGES`. C3 names the same shape for whole screens.

**C27 · A formatter is made once for a language, never for each row.** `[holds · reader]` *Why:* making an `Intl` formatter costs more than using one, and a list of prices that made one for each row did it again at every letter typed. Copy: `ui/src/number.ts`'s `formatterOf`, and the one in `ui/src/day.ts`, which keeps a formatter by its language and options.

**C28 · An option whose last caller in the app goes, goes with it: the gallery and a test are not callers.** An option that only lets the gallery show a part stays; its line says it is for the gallery, and it holds no behaviour. `[next copy · reader]` *Why:* options that no screen passed were kept alive by a gallery sample and a test, and each was a state to read, draw and test. Nothing to copy: look for the option's callers outside `ui/src/design-system/` and the test files before leaving it behind.

**C29 · Who may do an act on a record, with the act's words and icon, is one list beside the record; a screen picks from it.** `[next copy · reader]` *Why:* the staff list, the quick view and the person's page each decided again which acts a person was offered, so a change to one was an edit in each. Copy: `ui/src/staffActs.ts`'s `actsOf`. Marks: only the rights stand in that one place today; the words and icons of the acts are still drawn by each screen, and the one list that holds them is still to be made.

## Rules the human gave

**C30 · A record's code is words for people: whoever may edit the record may change it at any time, and nothing points at the record by it.** `[holds · check]` *Why:* a code (a person's `EMP-0001`, a customer's `KH-001`, a product's `SP-001`) is what a company writes on its labels and papers, and it changes as they do; whatever hangs on it breaks on the day it changes. So another record, an address, a key, a session, a copy kept by the browser and an entry of the log hold the record's `id`, made once and never shown; a change of code is a save like a change of name, in one write of its list, refused only where another record of that list holds the code (and `ROOT` for a person, the owner's sign-in name); and it signs nobody out, closes no link and asks for nothing to be done again. A code is looked up only where a person typed it: a search, the sign-in's box, a row of an Excel file. A document already written (an order, a delivery, a closed day) keeps the code it was written with, as words beside the id, and shows today's, found by the id and never by the code (`ui/src/codeNow.ts`'s `useCodesNow`, the one helper): the kept one where the person may not see the list (which is then never asked for), where the device does not hold it yet and where the record is deleted, so a page is never held back for it; names, units, prices, amounts and a closed day's sums stay as written. Copy: `shared/src/orders.ts`'s `customerId`, and `bff/src/records/staff-records.ts`'s `readPersonSignIn` for a person's sign-in, kept under their id. Check: `scripts/src/generator.test.ts` walks every record of the demo company and goes red on a key that holds a code, or a code with no id beside it. A person's, a customer's and a product's code is a box of the form, saved with the name, judged in the one write of the list (`bff/src/records/codes.ts`); a deleted person's code may be given to somebody else, and the automatic number never gives it again. A company's own code is not one of these: it is the company's address.

**C31 · A transaction is filed by the day it was made, and its id says where it is.** `[holds · check]` *Why:* a kind of transaction (an order, a delivery request, and the purchases, stock moves, payments, expenses and time sheets to come) grows with every working day, and the date a person cares about (a delivery day) changes while the record stays; the day it was made never changes, so it is the one thing an id may say, and the record is found by its id alone. So the record's id is its kind's letter, the day made as eight digits, then a ulid, made by the page at the first press from its own date and kept over a press again after a lost answer (`newFiledId`, `madeOn`), held by the server against its own date, one day either way (`mustBeToday`), refused where its list holds it for another record; its list is that day's of its kind (`listOf`, `FILED_LISTS`). A payment is not one yet: it stays on its order until one payment covers several orders. A day the page sends as today is judged one day either way from the server's date, and a day the server writes for people to read is Vietnam's (`next copy`, for every date a page sends). Any other date is an ordinary field and may change, bounded so that a list by it is whole (a delivery for a day at most 60 days after it was made and 29 before). A list by another date is a filter over the last 90 days the device reads five at a time, newest first (`useMadeDays`, the one part `MadeDays`), and a page draws no count, no sum and no "there is none" until it says every day is read. A total over many records, which the store cannot write at once, is three steps: stop what is open, each in its own write; count what can no longer change; write the total last, in a record of its own. A new kind adds its letter to `FILED`, its entries to `FILED_LISTS`, `COPIES`, `DAYS_KEPT`, `MAY_CHANGE` and `MADE_WINDOW`, and its noun to `madeDays.noun` in both languages, and nothing else (`Filed`, the record each kind keeps, is derived from `FILED_LISTS` in `bff/src/records/filed.ts`); each of the first four is a record keyed by the kind, so one left out does not compile. Copy: `shared/src/ids.ts`'s `FILED`, `bff/src/records/filed.ts`'s `listOf`, `bff/src/records/deliveries.ts`'s `deliveriesFor` and `ui/src/copies.ts`'s `useMadeDays`. Check: `scripts/src/generator.test.ts` walks every record of the demo company and goes red on a text that reads as a filed id and is not in the list of the day it says, and on a pointer at an order that is not an order's id.

**C32 · Every kind of business is config only: no code reads which kind or which client a company is.** `[holds · reader]` *Why:* the legacy app grew each client's and each trade's own code inside its main code until it could not be kept (the counts in [the memo](../memo/divergence-and-caching.md#1-where-a-clients-difference-lands)), and credo serves many kinds of very small business on one body (the human, 2026-12-21: "from the begining of the project, I mentioned that the legacy code is too messy, too many custom code inside main code, right? / in this project, support multiple kind of SME business via config only, that the intention behind this approach"). So a kind (the demo shops' cloth, flowers and hardware, a real client's trade) is a company's settings and records alone: one entry in `shared/src/demo-kinds.ts`, written into a company by `pnpm seed --kind` as its owner could set it by hand. No source in `ui`, `bff`, `shared` or `services` branches on a kind's key, a company's code or a client's name; only the entries and the seed name a kind. The demo's in-browser fake server (`ui/src/fake.ts`) is the seed's stand-in and counts as the seed: it may name a demo company's code to choose the records and settings it serves, never to act otherwise than the server would (the human, 2026-12-23: "all yes, as recommended", to "The demo's fake server: it branches on a demo company's code. Count it as part of the seed, outside the config-only rule?"; and "yes", to bounding it so, after the long check's review found the fake changing a password a person does not hold). A need the settings cannot say yet becomes a general feature: a setting of the company, off by default, read by the server and the page alike, so a company that turns on nothing sees exactly what it saw before, and the kind's entry turns it on. No code reads a step by its internal name where a company made it or may rename it: what a step is for is a setting that names it (`next copy`: where a carrier's send lands still reads a name, and its setting is still to be built). A kind the human has accepted is held by a test of its entry, and a later piece for another kind runs that test by name and changes none of it. Where config cannot say a need at all, the tier above holds (that client's own page, at the human's call), never a knob on a shared body. Copy: `confirmFirst` in `shared/src/flow-config.ts` (a company's choice, today's behaviour its default) and the entries of `shared/src/demo-kinds.ts`. Check: a reviewer reads every plan and diff for a branch on a kind or a client, and for a change seen by a company that turned on none of the new settings; either is a break.

**C33 · An act that sets a state answers a repeated press with the record as it stands; an act that adds an amount carries the page's own id, or is refused.** `[next copy · reader]` *Why:* a press whose answer was lost is pressed again, and a refusal then tells the person that something which went through did not. A new act follows one of the two. Still to be changed: confirming with no driver and an order's correction answer 409 to a repeat, and a customer's return carries no id of its own.

## History of this file

Decided 2026-11-09, from the whole-code-base structure review of 2026-11-08.

Last amended 2026-12-24, from the week's review's revisions below; before it 2026-12-23, at the human's words (C32, the demo's fake server counts as the seed); before it 2026-12-21, at the human's words (C32, config only); before it 2026-12-17, from the week's review (R16); before it 2026-12-15, at the human's words (C30, C31); before that 2026-12-13, from the simple-code review of that day (C22 to C29); 2026-12-10, from the week's review's revisions below (2026-12-03 and 2026-12-10) and the dev-memo campaign's read of the guidelines against the code; and 2026-11-09, from the directory structure the human approved: C17 minted for how a package decides its own directories.

Revised 2026-12-03, the human's words "all yes" to the week's review: the glance row of server data is `useCopy` and `useLoad` (R20); C18 minted for how a
part asks its width (R21), C19 for a screen's size bound (R23), C20 for a gallery sample (R24) and C21 for an option
named for its behaviour (R30); C1 adds that a comment names the constant, never its value (R25) and what a shell
script does when it needs a list `shared` declares (R29); C13 names `local-main.ts` as its third exception (R26).
OP7's revision (R27) is in `ops/CLAUDE.md`, where OP7 is.

Revised 2026-12-10, the human's words "all yes, as recommended" to the week's review: C11 names the one `fetch` in `bff/src` (R15); C18 is marked `check`, a lint holding it, and three rules carry that mark (R16); no guideline states a count or a size that no check holds (R17); the read rule names `useLoads` beside `useCopy` and `useLoad` (R19); C19 says a piece that grows a screen past the bound moves its state beside it, and leaves it no longer than it found it (R22).

Revised 2026-12-13, the human's words "yes to both, as recommended" to the eight rules at the end of that day's review of whether the code is simple and boring: C22 to C29 minted, for the one rewrite of a record changed in place, a company's client alone, the operator's settings as rows, a time written as its sum, what differs by a kind keyed by the kind, a formatter made once a language, an option that goes with its last caller, and who may do an act; C7's row no longer names the settings' save (it throws now) and counts three spellings of the conflict reply.

Revised 2026-12-15, the human's words "all code (staff, product, employee) is for human readabily, right? / plz check and make suer that / - user can update anytime without any trouble / - make this a rule for the whole app": C30 minted, with its row in the glance table and the three places that do not follow it yet.

Revised 2026-12-15, the human's words "all ID should be kept by creation date, so, in case we need, can get exactly that record by ID" and "yes, get it by batch, let say, 5d each, until we got all": C31 minted, with its row in the glance table.

Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: `pnpm counts` names the pages and parts that call `refusal(` outside `useSave` and the read hooks (R18).

Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: C9 holds as a check for its first two steps, resolve and authorise, since `guardRoutes` refuses a route with no guard (the one exception `anyPerson` with `renews`); parsing before storage stays a reader's (R1).

Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: C7's row names the conflict reply's four spellings with their homes and no number (R2).

Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: C1 names the bound a Go service declares: one TS constant beside the service's client, and a test against the real service that sends that many and one more (R3).

Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: C10 is a bound on any route file: past about 400 lines it takes no new route, and a route in a module of its own is never moved back into a larger file (R5).

Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: C22 puts a hand-written loop on `rewrite` when a piece changes its body or moves it, and a write of several lists through `changeAll` (R6).

Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: C31 says `Filed` is derived from `FILED_LISTS`, so "and nothing else" holds (R7).

Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: the page states no count of its rules or of those marked `check` (R13).

Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: C25 covers a bound worked out from another (`moves = 420`) as well as a time (R12).

Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: C19 reaches a screen, a part or an app file past about 400 lines (R14).

Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: C3 says the kind is data down to what differs: a per-kind entry holds the boxes, and the add's flow is written once (R15).

Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: C1 says a part's description is written once, in its `entries.tsx` row, and its doc comment says `See its gallery entry.` and writes no value (R16).

Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: the read rule says a window that makes its one value as it opens (the QR code, the invitation) does so through `useLoad` with `fresh`, keyed by the record (R22).

Revised 2026-12-24, the human's words "yes to both, as recommended" to the week's review: C1 says no doc comment stands directly above another (R17); C10 and C19's files past the bound are to be listed by `pnpm counts` (R6); C11 names the watch's own `fetch` (R5); the section on server data says a page does not ask a read the person has no right to (R15); C19 says which files the bound reaches (R7); C20 gets a check on a word only the gallery reads (R12); C22 names the one loop for two records (R4); C28 keeps an option made for the gallery alone (R8); C31 says where a payment stays and which day judges a date (R2, R1); C32 reads no step by its name (R9); C33 minted, for a press repeated (R3).
