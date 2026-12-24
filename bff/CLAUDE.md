# bff
Stack: Fastify on Node, one app built for a listener and for Lambda · Gate: `pnpm check` from the root, which runs this package's typecheck, lint and tests at 100 % · Ship: the Lambda bundle, arm64, in the VPC

The one back end of the UI: it resolves the company, who is calling and what they may do, then
reads or writes records in c-storage. It holds no state of its own but the whole lists it read last
(`bff/src/records/whole.ts`), each used only while c-storage still gives its tag.
How it behaves, which a caller can be surprised by: [the memo](../docs/memo/bff.md), one
section per claim.

## What belongs here, and what does not

- **A route, its authorisation and the reads and writes of a record kind** belong here. Whether
  someone may do a thing is decided here, on every call, and the UI's display is never the guard.
- **A name, bound, status meaning or wire shape belongs in `shared/`**, imported, never declared
  here a second time.
- **A client's own difference is not coded here:** data a client owns goes in `extra`; what the BFF
  does and does not read of it is [the memo](../docs/memo/extra.md)'s.
- **Storage is reached only through the client `bff/src/server.ts`'s `buildBff` makes;** the one
  `fetch` in `bff/src` is `bff/src/deadline.ts`'s, which carries a call's budget, but for the watch's own in
  `bff/src/lambda.ts`, which asks S3 and serves no call; a route never builds its own. A company's routes read and write only through `request.storage`, the company's client
  `resolveTenant` makes with `bff/src/records/records.ts`'s `tenantStorage`; which route files hold the whole client is
  [the memo](../docs/memo/bff.md#the-tenant-prefix-is-this-packages-alone-and-the-store-does-not-enforce-it)'s.

## The directories of `bff/src`

For a person: [the code's layout and one call's path](../docs/memo/bff-code.md).

Each finishes "everything in here is a ___", by [`code.md`](../docs/conventions/code.md)'s C17; a
directory not on this list is not a directory, and a file with no sentence stays at the top. There
is no `index.ts` in any of them, and no directory for configuration, connections or middleware: each
was measured and has one file or two.

- **`routes/`**: the routes and the authorisation of them, one kind of record's each or the operator's (which files: [the code's layout](../docs/memo/bff-code.md)), a `register*Routes`
  function `buildApp` registers (`bff/src/routes/staff.ts`'s `registerStaffRoutes`), with the
  test of each beside it.
- **`records/`**: the reads and writes of a record kind, with no route in it
  (`bff/src/records/staff-list.ts`).
- **`calling/`**: how the back end knows who is calling and lets them prove it: the session, the
  challenge, the password, the passkey ceremonies (`bff/src/calling/passkeys.ts`), the constant-time
  compare; the example is `bff/src/calling/sessions.ts`.
- **The top level**: the app, how it is run and how it is shipped, which the package's published entries,
  its coverage exclusions and `knip.json` name by exact path (`bff/src/app.ts`'s `buildApp`,
  `bff/src/main.ts`), and `bff/src/errors.ts` and `bff/src/deadline.ts` (a call's budget over every wait), which belong to no one group, and every file no directory's sentence finishes (`ls bff/src`).

A test sits beside its subject, and beside the app where the subject is the app: the tests of what
`buildApp` decides for every route stay at the top (`bff/src/tenants.route.test.ts`), and the tests of the
routes sit in `routes/` with them; `buildApp` declares no route itself. [The code's layout](../docs/memo/bff-code.md#at-a-glance)
draws the same set for a person, and this list is its home.

## The file to copy

- **A route module:** `bff/src/routes/staff.ts`'s `registerStaffRoutes`, registered from
  `bff/src/app.ts`'s `buildApp` with the same `deps`; the steps, in order, are
  [the code's "Where a new route goes"](../docs/memo/bff-code.md#where-a-new-route-goes).
- **A record kind's reads and writes:** `bff/src/records/staff-list.ts`, one function per read, a record
  that does not parse thrown as a fault.
- **A route's request:** a route added or changed updates its request in `bruno/` in the same commit; `bff/tests/bruno.test.ts` holds a request for every route.
- **A route's test:** `bff/src/routes/employees.route.test.ts`, which starts c-storage with
  `bff/tests/c-storage.ts`'s `startCStorage` and signs in through `bff/tests/staff.ts`'s
  `staffTenant`.
- **An answer the caller reads:** `bff/src/errors.ts`'s `HttpError`, thrown, and `parse` for a body.
- **A route's path parameter:** `bff/src/routes/request.ts`'s `idOf` for an `:id` that must be an
  id (a 404 otherwise), and `paramsOf` for a parameter as the URL carries it. A route reads
  `request.params` only through `idOf` or `paramsOf`, never cast and never parsed by an inline `z.object(…)`; the
  operator's routes read it through the route's `Params` type instead (`bff/src/routes/operator-team.ts`).

## This package's own rules

None minted: [code](../docs/conventions/code.md) governs this package, and a reviewer invokes it
by these headings.

- **The winner, named**: a handler that touches storage inline, writes its own error reply or
  runs its steps out of order, and a new route added to a route file past about 400 lines, or a route moved back into a larger file.
- **One home for one decision**: a bound, a name or a "list under a prefix" written out again.
- **The patterns to copy**: storage reached any way but the one client.
- **Where a client's difference lands**: a route that branches for one company.

## Non-obvious facts

- **Only a 401 signs the UI out, so an outage is never one:** any c-storage failure is 503, what
  no route expected is 500 with nothing of its cause, and a c-storage 400 is this package's own bug
  (`bff/src/errors.ts`'s `replyFor`). ([why](../docs/memo/bff.md#a-c-storage-that-cannot-answer-is-a-503-never-a-401))
- **The company is resolved first, and that authenticates no one:** `buildApp`'s `resolveTenant`
  runs before the body is read and before any session.
  ([why](../docs/memo/bff.md#the-company-is-resolved-first-and-that-authenticates-nobody))
- **A record that does not parse is a 500 naming its kind and never its key,** and a person is
  never skipped (`bff/src/records/staff-list.ts`'s `STAFF_LIST`).
  ([why](../docs/memo/bff.md#a-c-storage-that-cannot-answer-is-a-503-never-a-401))
- **A branch reached only by a race is covered by a test that forces the interleaving,** never by
  a second racing request or a coverage hint, which pass locally and fail on a loaded runner
  ([the memo](../docs/memo/2026-11-07-deploy-gate-red.md#red-a-bff-coverage-at-bffsrcroutesoperator-authtsl326-11-06)).
- **The `*-main.ts` entries and `main.ts` hold wiring only and are outside the coverage count;**
  the logic they call is tested in `server.test.ts`, `lambda.test.ts` and `bundle.test.ts`
  (`bff/vitest.config.ts`). A new entry with logic in it is uncounted and unchecked.
  ([why](../docs/memo/bff-code.md#what-looks-wrong-but-is-not))

## Where the rest is

- The big picture: [`architecture.md`](../docs/architecture.md#at-a-glance).
- The cross-package rules: [`code.md`](../docs/conventions/code.md).
- The sibling to copy: [`ui/CLAUDE.md`](../ui/CLAUDE.md), the other half of the same wire.

Revised 2026-12-03, the human's words "all yes" to the week's review (a route reads `request.params` only through `idOf`, `paramsOf` or the operator route's `Params` type).
Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review (the top level's sentence ends "and every file no directory's sentence finishes", R8).
Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review (a route's request in `bruno/` moves in the same commit, R9).
Revised 2026-12-24, the human's words "yes to both, as recommended" to the week's review (the watch's own `fetch` is named, R5).
