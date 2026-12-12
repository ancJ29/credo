# bff code

> **Last amended** 2026-12-10, by the dev-memo campaign's read of the memos against the code (and 2026-12-06, by the memo review); written 2026-11-16 from a person's note that the BFF's folders and files were hard to follow. What the BFF promises a caller is in [the behaviour memo](bff.md); this page is only where the code sits and the road one call takes through it.

## At a glance

**One call goes down one road, and each file on it does one job: the entry hands the call to the app, the app finds the company and the person, a route file holds the URL and its permission, a records file reads or writes, and c-storage answers.** The call below is the office's staff list, a person opening the Staff screen, which asks for its copy.

```mermaid
flowchart TD
  call["GET /api/copies/staff<br/>from the Staff screen (copyRoute)"] --> entry["lambda-main.ts, lambda.ts<br/>the entry: an event in, nothing decided"]
  entry --> server["server.ts, buildBff<br/>builds the storage clients;<br/>refuses a call without the front door's key"]
  server --> tenant["app.ts, buildApp: resolveTenant<br/>which company? sets request.storage"]
  tenant --> route["routes/staff-copy.ts, registerStaffCopy<br/>the URL's handler, over copies.ts, registerCopy"]
  route --> who["app.ts: signedIn, then mustCanAny<br/>who is calling, may they;<br/>the version the browser holds answers no change<br/>without listing a record"]
  who --> rec["records/copies.ts, staffPeople, which calls<br/>records/staff-records.ts, readLiveEmployees<br/>lists every person page by page (records.ts's pagesOf),<br/>parses each, writes one stored before the rights' split back marked,<br/>leaves the deleted out"]
  rec --> store["request.storage, tenantStorage<br/>only the company's own keys"]
  store --> cs["c-storage"]
```

Drawn from [`server.ts`](../../bff/src/server.ts), [`app.ts`](../../bff/src/app.ts), [`staff-copy.ts`](../../bff/src/routes/staff-copy.ts), [`copies.ts`](../../bff/src/routes/copies.ts), [`copies.ts`](../../bff/src/records/copies.ts) and [`records.ts`](../../bff/src/records/records.ts). A running process starts at `bff/src/main.ts` instead of the Lambda entry; both then call `buildBff`.

| Where | What lives there | Biggest example |
| --- | --- | --- |
| `bff/src/routes/` | A URL, its schema and who may call it. Most files are one kind of record's routes; eleven are the operator's (below) | `bff/src/routes/staff.ts`'s `registerStaffRoutes` |
| `bff/src/records/` | Reads and writes of records, never a URL; the steps of a save that two routes share (`bff/src/records/staff-setup.ts`'s `saveSetup`, `bff/src/records/pictures.ts`'s `savePicture`); the guard that keeps a call to its own company's keys | `bff/src/records/records.ts`'s `tenantStorage` |
| `bff/src/calling/` | How a caller proves who they are (session, challenge, password, passkey ceremonies in `passkeys.ts`, constant-time compare), and the call's budget over every wait (`deadline.ts`) | `bff/src/calling/sessions.ts`'s `createSessions` |
| `bff/src/app.ts` | The app: the company, the person and the permission checks, and the routes that belong to no one kind (sign-in, config, "me", the operator's lists) | `buildApp` |
| `bff/src/server.ts`, `main.ts`, `lambda.ts`, `lambda-main.ts` | How the app is run: from a storage setting to an app (`buildBff`), then a listener or a Lambda handler | `bff/src/server.ts`'s `startBff` |
| `bff/src/bundle.ts`, `bundle-main.ts`, `build.ts` | How it is shipped: one file for Lambda, stamped with its commit | `bff/src/bundle.ts`'s `bundleBff` |
| `bff/src/env.ts`, `errors.ts`, `audit.ts`, `photo-store.ts` | One concern each: the settings read at start, the answer a caller gets for a fault, the audit entry a change declares, the signed photo address | `bff/src/errors.ts`'s `replyFor` |
| `bff/tests/` | Helpers the tests share: a c-storage to start, a signed-in person; also checks over the whole app | `bff/tests/c-storage.ts`'s `startCStorage` |

A test sits beside what it tests, so `routes/` holds its test files beside its sources, and the top level holds the tests of the routes `app.ts` declares itself, and some tests of routes in `routes/` that sit at the top for now ([`bff/CLAUDE.md`](../../bff/CLAUDE.md#the-directories-of-bffsrc) names them). The folders are the same set as [the package's directories](../../bff/CLAUDE.md#the-directories-of-bffsrc), which is their home. File counts are not kept here: list the folder.

## Where a call goes, in order

1. **The entry** (`bff/src/lambda-main.ts`, or `bff/src/main.ts` for a plain process) only binds the environment. Nothing is decided there.
2. **`bff/src/server.ts`'s `buildBff`** makes the storage clients, then the app, and last adds its hook, the first after the call's budget opens: a call without the front door's key is a 403 before any company is looked up.
3. **`bff/src/app.ts`'s `buildApp`** is one long function that sets up every check and then registers every route. The company is found by `resolveTenant` (it runs for a route that says `...forClient`), and that authenticates nobody. The person is found by `signedIn`, and `mustCan` or `mustBeRoot` answers whether they may.
4. **A route file** is handed the checks it needs (`forClient`, `signedIn`, `mustCan`, `mustCanAny` for a route several rights open, `mustBeRoot`, or for the operator `operatorSignedIn`) and whatever else of `buildApp` it needs, each named in its own `Deps` (`now`, `build`, `readConfig`, `storeOfLine`, `activity` and the like), and calls the checks in that order inside each handler.
5. **The reading and writing** goes through `request.storage`, the company's own client: from a records file or `recordTools`, or, in the older route files, from the handler itself; a new write goes in `records/` ([`code.md`](../conventions/code.md)'s rule). A key outside the company is refused by the client, before anything is sent.
6. **`bff/src/errors.ts`'s `replyFor`** turns any fault along the road into the answer the caller sees; a route throws `HttpError` and writes no reply itself, bar two that write their own 409 (`pnpm counts` prints them).

## Where a new route goes

This section is the one home of a new route's steps, in order; [the package's page](../../bff/CLAUDE.md#the-file-to-copy) names the file to copy and points here. Copy `bff/src/routes/staff.ts`'s `registerStaffRoutes`, for a kind of record that has none yet.

1. The URL goes in `shared/src/wire.ts`'s `ROUTES`, never typed here ([the package's rules](../../bff/CLAUDE.md)).
2. A new file `bff/src/routes/<kind>.ts` with one `register<Kind>Routes(app, deps)`. A new route is not added to `staff.ts` or `orders.ts`.
3. The reads and writes of the kind go in `bff/src/records/<kind>-records.ts`, one function a read.
4. Register it from `buildApp`, beside `registerStaffRoutes`, with the same `deps`.
5. A route that changes something carries an `audit` name in its config and calls `declare`, or says why not with `exempt`; `bff/tests/route-list.test.ts` fails otherwise.
6. Its test sits beside it; copy `bff/src/routes/employees.route.test.ts`.

An operator's route takes no company: it is registered without `forClient` and checks `operatorSignedIn`, which `registerOperatorAuth` hands back.

## What looks wrong but is not

- **Operator files in `routes/`.** Most files are one kind of record's routes, but the operator's eleven (`operator-auth.ts`, `operator-team.ts`, `root-password.ts`, `clients-delete.ts`, `client-move.ts`, `client-settings.ts`, `client-staff-setup.ts`, `settings-shown.ts`, `sign-in-methods.ts`, `staff-switches.ts` and `sign-up.ts`; those that act on one client's settings find it by its code through `bff/src/records/clients.ts`'s `clientOfCode`) sit there too, because they register URLs; each is registered without `forClient`.
- **Routes in `app.ts`.** Sign-in, the QR sign-in, the sign-in methods, config, "me", one's own password, the sign-out, the operator's client list and create and the operator's services and boxes status are declared inside `buildApp` because they use its inner functions (`signedIn`, `viewOf`, `endKept`); a route file is handed the checks and whatever else it needs of them, named in its own `Deps`.
- **No `index.ts`, no `middleware/` or `config/` folder.** Each was measured and held one file or two ([the package's directories](../../bff/CLAUDE.md)).
- **Tiny entry files outside the coverage count.** `main.ts`, `lambda-main.ts` and `bundle-main.ts` hold wiring only; their logic is tested through `server.ts`, `lambda.ts` and `bundle.ts`.
- **The front door's key is checked in `server.ts`, not `app.ts`.** A test that builds the app alone is never refused for the key.

## What this page did not read

The 2026-12-10 read of the memos against the code covered `bff/src/server.ts`, `main.ts`, `lambda.ts`, `lambda-main.ts`, `bff/src/calling/deadline.ts`, `bff/src/calling/sessions.ts`, `bff/src/records/records.ts`, `bff/src/records/staff-records.ts`, `bff/src/records/copies.ts`, `bff/src/records/sign-in-wait.ts`, `bff/src/app.ts` and the routes this page names. Not read: the rest of `bff/src/routes/` beyond the line a claim names, `audit.ts`, `photo-store.ts`, `env.ts` beyond their exports, and the tests. A tour of the inside of `app.ts` is a later section, written only when asked.
