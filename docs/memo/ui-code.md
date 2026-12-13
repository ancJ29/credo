# ui code

> **Last amended** 2026-12-10, by the dev-memo campaign's read of the memos against the code and, the same day, the human's words "all yes, as recommended" to the week's review (R19: `useLoads` is named beside `useCopy` and `useLoad`) (and 2026-12-06, by the memo review); written 2026-11-16 from a person's request for a page like the BFF's, to follow the UI's files and folders. What the UI promises a person at a screen is in [the behaviour memo](ui.md); this page is only where the code sits and the road one screen's call takes through it.

## At a glance

**One screen's call goes down one road, and each file on it does one job: the entry builds the pieces, one app is chosen by the address, a route in the app mounts the page, the page asks `useLoad` (a list the browser keeps asks `useCopy`, one query that keeps the list's last answer; a list read a part at a time asks `useLoads`, `useLoad`'s second form), and `createApi` is the only file that talks to the BFF.** The call below is the office's staff list, a person opening the Staff screen.

```mermaid
flowchart TD
  open["a person opens /staff"] --> entry["main.tsx<br/>the entry: builds the API client, the device store,<br/>the passkeys; nothing is decided"]
  entry --> app["App.tsx, App<br/>the address picks the app:<br/>the gallery, /sign-up, /operator or any other"]
  app --> client["ClientApp.tsx, ClientAppBody<br/>reads the company's settings, then who is signed in;<br/>draws Providers, Shell and the routes"]
  client --> route["ClientApp.tsx, ClientRoutes<br/>nav.ts's CLIENT_ROUTES: answers() shows the page or the 403 notice"]
  route --> page["pages/client/StaffListPage.tsx, StaffListPage<br/>given PageProps; asks useCopy for the data"]
  page --> load["copies.ts, useCopy<br/>the last copy at once, a check beside it that sends the version held;<br/>a 401 or 403 is refusal's, once per failed read"]
  load --> api["api.ts, createApi: staffCopy<br/>GET copyRoute('staff'), parsed against a schema"]
  api --> bff["the BFF"]
  page --> draw["parts/PageShell.tsx, PageShell<br/>frame/Loaded.tsx, Loaded<br/>draw the table, the spinner or the retry"]
```

Drawn from [`main.tsx`](../../ui/src/main.tsx), [`App.tsx`](../../ui/src/App.tsx), [`ClientApp.tsx`](../../ui/src/ClientApp.tsx), [`StaffListPage.tsx`](../../ui/src/pages/client/StaffListPage.tsx), [`copies.ts`](../../ui/src/copies.ts), [`page.ts`](../../ui/src/page.ts) and [`api.ts`](../../ui/src/api.ts). The fake build and the walks page start at the same `App` with a different set of pieces; see the road below.

| Where | What lives there | Biggest example |
| --- | --- | --- |
| `ui/src/pages/client/` | A screen the client app mounts at a path, with the tests that walk it | `ui/src/pages/client/ListPage.tsx`'s `ListPage` |
| `ui/src/pages/operator/` | A screen the operator console mounts at a path | `ui/src/pages/operator/ClientsPage.tsx`'s `ClientsPage` |
| `ui/src/pages/`, loose | A screen drawn by both apps or by `App` before either (`MorePage.tsx`, `SignUpPage.tsx`), a door's frame both apps reach (`SignInFrame`) and the doors' wait words (`waitWords.ts`) | `ui/src/pages/MorePage.tsx`'s `MorePage` |
| `ui/src/frame/` | What a screen is drawn inside: the shell and menu, the providers, the boot, the loading state, the crash page | `ui/src/frame/Shell.tsx`'s `Shell` |
| `ui/src/parts/` | A piece a screen is built from that no route mounts: a form, a table, a panel | `ui/src/parts/PageShell.tsx`'s `PageShell` |
| `ui/src/components/` (three levels) | The design system's pieces: `atoms/`, `molecules/`, `organisms/`, each with a gallery entry | `ui/src/components/atoms/StatusBadge.tsx`'s `StatusBadge` |
| `ui/src/design-system/` | The app's theme, its palettes and the tokens, and the gallery page that shows the parts, served at `/48b74d079/gallery` | `ui/src/design-system/Gallery.tsx`'s `Gallery` |
| `ui/src/i18n/` | The words, English first and Vietnamese after | `ui/src/i18n/en.ts`'s `en` |
| `ui/src/mock/` | The standalone harness that draws one screen on fake data | `ui/src/mock/MockPage.tsx`'s `MockPage` |
| `ui/src/` top level | The entries and the route table (`nav.ts`), the API client, the query client, the fake, and modules with no screen in them: a filter, a sheet, a device store | `ui/src/api.ts`'s `createApi` |
| `ui/tests/` | Helpers the tests share: one that opens the whole app on a signed-in person, one that draws it | `ui/tests/open.tsx`'s `openApp` |

A test sits beside what it tests, so `ui/src/pages/client/` holds its test files beside its screens, and the top level holds the tests of the app, the API client and the modules. No file count is kept here: a count of a folder rots with the next file, and a listing gives it. [The package's own page](../../ui/CLAUDE.md#the-directories-of-uisrc) is the home of this set and holds the rule for a directory of one's own making: there is none.

## Where a call goes, in order

1. **The entry** (`ui/src/main.tsx`) builds the three things every page rests on: `createApi` (the only door to the BFF), the device store (what this browser remembers) and the passkeys. In the fake build it takes the fake's versions instead, and `?fake` in the address chooses them. It then draws `App` and decides nothing more.
2. **`ui/src/App.tsx`'s `App`** reads the address. `/48b74d079/gallery` and what is below it goes to the gallery, drawn lazily, for a computer (`ui/src/computer.ts`'s `isComputer`; a phone or a tablet gets the `UnknownClient` not-found screen there); `/sign-up` (`isSignUpPath`, at any company's address) draws `ui/src/pages/SignUpPage.tsx`'s `SignUpPage` in credo's look with no company boot and no sign-in; `/operator` and what is below it goes to `OperatorApp`, which sends `shared`'s `JOIN_PATH` to the join page outside the console's sign-in; every other address goes to `ClientApp`. The operator's door is drawn outside the client's boot, which asks a company's settings first.
3. **`ui/src/ClientApp.tsx`'s `ClientAppBody`** is one long function, like the BFF's `buildApp` (`ClientApp` above it only makes the query client and draws it). It reads the company's settings, then who is signed in, and draws `Providers` and `Shell` around the routes of `ClientRoutes`, which draws `ui/src/nav.ts`'s `CLIENT_ROUTES` (built from its `TABLE` and `KIND_ROWS`; each row has an id, a path and a guard) with `useRoutes`: a page is drawn only where `ui/src/nav.ts`'s `answers` says yes for that person, and the 403 notice otherwise. Each route id is bound to its page in `ClientAppBody`'s `elementsOf`, a record keyed by `RouteId`, so a route without a page does not compile. The console declares its routes inline in `ConsoleBody`. A page is given `pageFor(user)`, a `PageProps` (`ui/src/page.ts`: the api that marks stale what each write changes, the person, `onSignedOut`, `onForbidden`, `staffSetupShown`, `today`, `shrink` and what the device keeps).
4. **A page file** reads through one of a few hooks, named here. `ui/src/pages/client/StaffListPage.tsx`'s `StaffListPage` calls `ui/src/copies.ts`'s `useCopy` for the staff and draws through `PageShell`; a page whose data is a list the browser keeps does the same (the lists, a person's or a record's page, the order page's products, the customers and products of the order form in `ui/src/parts/OrderForm.tsx`, and the staff settings in `ui/src/parts/StaffSettings.tsx`). The orders' list reads its weeks, a copy a day, through `ui/src/orders.ts`'s `useOrders`, and every other page calls `useLoad` with a function that reads through `api`.
5. **`useCopy` and `useLoad`** read through the one query client under the caller's key (`ui/src/queries.ts`'s `makeQueryClient`; [the kept reads](ui.md#a-pages-read-is-kept-for-the-session-and-a-write-marks-what-it-changed)). `useCopy` draws the copy at once, sends the version it holds in a check beside it and keeps the copy when the BFF says nothing changed; `useLoad` is the same rule for a plain read, keeping it as `loading`, `failed` or `ready`. Both hand a 401 or a 403 to `refusal`, which signs the person out or has the app read who they are again. The page never answers a refusal itself ([what the UI promises](ui.md)).
6. **`ui/src/api.ts`'s `createApi`** sends the call with the device, company and session headers, and checks the answer against the shared schema; anything it cannot read is an `ApiError`. The URL is `copyRoute('staff')` from `shared/src/wire.ts`, never typed here.
7. **`ui/src/frame/Loaded.tsx`'s `Loaded`** draws the state: a spinner, the dictionary's `common.loadFailed` with a retry, or the page's own table. A failed re-read over data already held is not the failed state: the data stays drawn and `useLoad` sets `checkFailed`, which a page may show ([a failed load](ui.md#a-failed-load-offers-another-try-and-a-failed-re-read-keeps-the-data-held)).

## Where a save goes, in order

One click that writes goes down its own road beside the read's. [The behaviour memo](ui.md#a-pages-read-is-kept-for-the-session-and-a-write-marks-what-it-changed) holds what the marks do; this is the order.

1. **The screen saves through `ui/src/useSave.ts`'s `useSave`** (a record's page through `ui/src/useRecordEdit.ts`'s `useRecordEdit`, which sits on it): `run` takes the call, keeps the screen busy through it and sets the outcome (`forbidden`, `refused`, `failed` or `conflict`); a throw goes through `refusal`.
2. **The call goes through the api that `ui/src/queries.ts`'s `withStaleMarks` wraps**: when it ends, each read the call's row in `STALE_AFTER` names is marked stale, and `DROPS_COPY` empties a kept copy outright after the staff setup and the imports.
3. **A doc the write answers is put into the cache** by the screen: `useLoad`'s `put`, `ui/src/copies.ts`'s `putDoc` and `dropDoc`; `reload` is for a read whose answer the write does not give.
4. **`ui/src/components/organisms/SaveMessage.tsx`'s `SaveMessage`** says the outcome in the screen's own words.

## Where a new screen goes

The one home of a screen's steps, in order. Copy `ui/src/pages/client/ListPage.tsx`'s `ListPage`, for a screen the client app mounts. [The package's rules](../../ui/CLAUDE.md) name the other cases (a second kind of record, a form); [`code.md`](../conventions/code.md)'s C16 is the rule for what a screen carries (the fake, the dictionaries, the walk).

1. The file goes in `ui/src/pages/client/<Name>Page.tsx`; it takes `PageProps` and reads through `useCopy` for a list the browser keeps, `useCopies` for several days of a list kept by day, otherwise `useLoad`. A console screen goes in `ui/src/pages/operator/`, takes `ui/src/page.ts`'s `OperatorPageProps` (the api, `onSignedOut` and the column widths), and, where it is one client's page (`/operator/clients/:code/…`), draws its form inside `ui/src/parts/ClientPage.tsx`'s `ClientPage`, which finds the client by the address's code and reads its record.
2. A call it needs is a method on `createApi` in `ui/src/api.ts`, with its twin in `ui/src/fake.ts`'s `createFakeApi`; the two answer the same shape. It is also a row of `ui/src/queries.ts`'s `STALE_AFTER`, naming the reads the call makes stale or `NOTHING`; `tsc` asks for it.
3. Its route is one row in `ui/src/nav.ts`'s `TABLE`, with its guard (and, where it is in the menu, its label, icon and `allowed`, which make it one of `PAGES`), and its page goes in `ui/src/ClientApp.tsx`'s `elementsOf`. A console screen's route is declared in `ui/src/OperatorApp.tsx`'s `ConsoleBody` (a client's page is one of `COMPANY_GROUPS`, drawn through `groupPages`).
4. Its words go in `ui/src/i18n/en.ts` first, then `vi.ts`.
5. A piece that knows a record, a server call or a screen's own words, and that no route mounts, goes in `ui/src/parts/`; a piece that only draws a look goes into `ui/src/components/` with its gallery entry, first, even at its first use (a level is what it contains: an atom holds no part of ours, a molecule at least one atom, an organism is a block of a page); a module with no screen goes to the top level.
6. Its test sits beside it and opens the whole app with `ui/tests/open.tsx`'s `openApp`; copy `ui/src/pages/client/ListPage.test.tsx`.
7. Its look comes from the guideline, `ui/src/design-system/guideline.ts`'s `GUIDELINE`: a colour by its role, text by its style, a choice the guideline does not make asked.

## What looks wrong but is not

- **The routes are not in each page's folder.** The client's route table is `ui/src/nav.ts`'s `CLIENT_ROUTES`, drawn by `ui/src/ClientApp.tsx`'s `ClientRoutes`; the console's routes are inline in `ui/src/OperatorApp.tsx`'s `ConsoleBody`.
- **`pages/` and `parts/` look alike.** A page is mounted by a route at a path; a part never is, only a page draws it.
- **Two files named `main.tsx`.** `ui/src/main.tsx` is the app's entry and `ui/src/mock/main.tsx` the mock's. Both hold wiring only and are outside the 100 % coverage, held by tests elsewhere ([the package's facts](../../ui/CLAUDE.md)).
- **`useLoad` is named by its key, and the caller names the arguments.** It reads again when the key changes, at every mount and at `reload`; an argument missing from the key makes two pages share one cached answer, so one draws another record's data, and fails nothing.
- **The fake sits in the source but not in the build.** `ui/src/main.tsx` imports `ui/src/fake.ts` only in the fake build; the real bundle drops it ([the behaviour memo](ui.md)).
- **The menu is a view, not a guard.** A screen never guards; the BFF asks again on every call.
- **`ui/src/frame/` is not where a screen's own frame goes.** The sign-in's frame, `ui/src/pages/SignIn.tsx`'s `SignInFrame`, sits beside it in `pages/` because only the sign-in doors use it (`SignIn`, `ui/src/pages/client/QrLanding.tsx`, `ui/src/pages/client/QrScanPage.tsx`, `ui/src/pages/operator/OperatorSignIn.tsx`, `ui/src/pages/operator/JoinPage.tsx`); the other doors (`SignUpPage`, `UnknownClient`, `WaitingClient`) use `ui/src/components/organisms/DoorPage.tsx`'s `DoorPage`.

## What this page did not read

Read whole: `ui/CLAUDE.md`, `ui/src/main.tsx`, `ui/src/App.tsx`, `ui/src/page.ts` and `ui/src/frame/Loaded.tsx`. Read in part: `ui/src/ClientApp.tsx` (the boot, the routes' head and the `/staff` route), `ui/src/pages/client/StaffListPage.tsx` (its read and its first lines), `ui/src/api.ts` (`createApi`'s `send` and `read`, `staffCopy`), `ui/src/nav.ts` (the start of `PAGES`), `ui/src/parts/PageShell.tsx`. The memo review of the code then read `ui/src/nav.ts`, `ui/src/queries.ts`, `ui/src/page.ts` and `ui/src/ClientApp.tsx`'s routes against this page. Not read: `ui/src/OperatorApp.tsx` beyond its address, `ui/src/frame/Shell.tsx`, `ui/src/frame/Providers.tsx`, `ui/src/frame/Boot.tsx`, `ui/src/fake.ts`, `ui/src/scene.ts`, `ui/src/mock/MockPage.tsx`, every other page and part, and every test. This page keeps no file counts. A tour of the inside of `ClientApp.tsx` is a later section, written only when asked.
