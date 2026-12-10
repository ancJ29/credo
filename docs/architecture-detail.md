# How credo is built: the detail

> **This page is for a session, or an engineer, already inside the code and about to change
> something.** What the system is and how one request travels it is
> [`architecture.md`](architecture.md), which is read first and on its own.

Every section here answers a question a session has while changing something, and **carries the
file behind each claim**, so any sentence can be followed to the code. The root
[`CLAUDE.md`](../CLAUDE.md) asks a session for [`architecture.md`](architecture.md) and the one
section of this page that its piece touches; this page whole only when a piece crosses a layer.

## The codemap

Ten parts, and this is where to look for the thing that does X. **One line each on purpose: each
part's own internals — what belongs in it, the file to copy, its own rules — are in that part's own
`CLAUDE.md`, and are not restated here.** (The code rules' list, [the one file to open, by part](conventions/code.md#the-one-file-to-open-by-part), is where each part's file is named.) The last column is the point of the list: a part is only
understood once you know what stops without it. What each part is *for*, which is what a reader
needs before touching any of it, is on
[`architecture.md`](architecture.md#what-each-part-is-for).

| Part | The thing it does | Gone, this breaks |
| --- | --- | --- |
| `ui/` | every screen a person sees: the client app, the operator console, the public sign-up page and the design gallery, one bundle split by path | everything anyone sees, and the walks and the visual report with it |
| `bff/` | one Fastify app behind two entries, holding every rule: who is calling, what they may do, what a record's key is | every rule. c-storage enforces none of them |
| `shared/` | what the two halves agree on: the wire contract, the record layout, the permission catalogue, the bounds | the halves drift apart in silence |
| `services/c-storage/` | eight HTTP routes over one SQLite file, in Go, with no framework and no router library | all data. Its file is copied to a bucket within a second, what runs on ridge is in [`products.md`](products.md) |
| `services/audit-backbone/` | a second Go service, in this repository, written by the back end for every change a person makes and read by it for a person's history, and installed on every box by the release, the back end being handed the home box's | the history of every change ([the activity log](activity-log.md); whether it runs on ridge is [`products.md`](products.md)) |
| `scripts/` | the local lanes — `pnpm stack`, `pnpm fake`, `pnpm demo` — and the steps the ops scripts hand to the product's own code | any way to run or seed anything locally, and the browser walks |
| `visual/` | the walks page: the app's own screens drawn without a browser | the one artefact a non-coder judges a screen from |
| `site/` | the docs site: the repository's own Markdown shown in place for readers who do not code, by Docusaurus (its config, the docs map it reads, its sidebar and its link rewrite; [`docs.yml`](../.github/workflows/docs.yml) builds it on every push that changes a page it shows and publishes it from `main`) | the documents a partner reads without opening the repository, and the red for a page that no longer renders |
| `walk/` | the browser walks: one spec a walk, every screen counted pixel by pixel | the end-to-end check |
| `ops/` | three hand-written CloudFormation templates and the shell scripts; every AWS call in the repository is made here | every way to a machine |

Seven of the ten are in the pnpm workspace ([`pnpm-workspace.yaml`](../pnpm-workspace.yaml));
`services/c-storage/`, `services/audit-backbone/` and `ops/` are deliberately outside it. Two shapes are easy to miss:
the BFF is **one app with two entries**, not two back ends (`bff/src/server.ts`'s `buildBff` is
shared and only the listener differs), and the UI is **one bundle**: the client app, the operator console, the public sign-up page and the design
gallery (a chunk of its own), chosen by path (`ui/src/App.tsx`'s `App`, with `isOperatorPath`, `isSignUpPath` and
`isGalleryPath`); the console is not a separate deployment.

## The data

**Where it lives.** One c-storage SQLite file per box, and a box holds the tenants put on it (the back end reaches
more than one box, one per group of tenants, and the local stack runs two:
[how a call finds its tenant's box](#how-a-call-finds-its-tenants-box)), at the path the box's systemd unit names
(`ops/c-storage.service`'s `DB_PATH`), served by a unit that restarts the process whenever it stops
(`ops/c-storage.service`'s `Restart=always`), opened in WAL with
`_txlock=immediate` (`services/c-storage/internal/sqlitedb/open.go`'s `Open`).
The whole schema is three `STRICT` tables — `services(code, hashed_access_key)`,
`records(service_code, key, data)` and `list_tags(service_code, prefix, tag)` — in
[`services/c-storage/internal/store/schema.sql`](../services/c-storage/internal/store/schema.sql), read through
`services/c-storage/internal/store/store.go`'s `Schema`. There are no
timestamps, no indexes beyond the primary keys: the schema is applied to a file with no tables, stamped
`user_version = 2`, and a file at version 1 is carried up by the one step in `store.Steps` (adding
`list_tags`); a file at a newer version stops the process at start-up
(`services/c-storage/internal/sqlitedb/open.go`'s `apply`).

**A second SQLite file sits on every box, the activity log's** (`ops/audit-backbone.service`'s `DB_PATH`; the back end is handed the home box's alone): the
history of every change. `ops/litestream-log.yml` copies it to the box's own `<box>/activity` path in the records' bucket, beside
the records' (`ops/litestream.yml`), on the same rules: about a second of the log is lost with a lost disk
([the activity log](activity-log.md), its home).

**The browser keeps copies too.** A signed-in browser keeps the company's staff, customers and products between visits
in IndexedDB (sealed on a deployed page) and refreshes a list when its tag moves: the list tag is c-storage's
per-prefix mark, renewed by every write of a record one segment under the prefix (`services/c-storage/internal/store/store.go`'s `listOf`; `list_tags`; the BFF reads it for the copies in
`bff/src/records/copies.ts`). [The UI's memo](memo/ui.md#every-deployed-page-sends-its-calls-through-the-tunnel-and-the-copies-are-kept-sealed)
is the copies' home.

**What a tenant is — and where it is not.** A client is a tenant, its records sit under its minted
id, the key layout has one home, and **c-storage has no concept of a tenant at all**, so separation
is a string prefix the BFF builds and the store does not enforce. Those are promises a caller meets,
and they live in
[the BFF's memo](memo/bff.md#the-tenant-prefix-is-this-packages-alone-and-the-store-does-not-enforce-it),
with what is tested, what is held by review alone, and which routes resolve a code themselves.

What a session reads here instead is where key design does real work — a person's photo and a delivery's photo
record deliberately sit outside their list's prefix so a list read never drags them in
(`deliveryPhoto` and `employeePhoto` in [`shared/src/records.ts`](../shared/src/records.ts)), and so does each of a company's pictures, a record of its own beside the settings (`picture` in the same file), and
orders and deliveries are keyed by day so a day's list stays one page, a page being at most 1,000
records or about 4 MiB ([`order` in `shared/src/records.ts`](../shared/src/records.ts),
[`MaxList` in `services/c-storage/internal/store/store.go`](../services/c-storage/internal/store/store.go)).

**How a record is written safely.** The version token is a `tag`: the hex SHA-256 of the record's
stored text, computed fresh on every read and stored nowhere
([the store](../services/c-storage/internal/store/store.go), its tag function). A writer sends it back as `If-Match`
(or `If-None-Match: *` to claim a key that must not exist); c-storage compares inside the write's
own transaction and answers **412** if the record moved
([`Store.write` in `services/c-storage/internal/store/store.go`](../services/c-storage/internal/store/store.go),
[the `store.ErrMoved` case in `services/c-storage/internal/server/handlers.go`](../services/c-storage/internal/server/handlers.go)). A precondition
it cannot parse is a 400, never ignored — but a request sending *no* precondition overwrites
whatever is there, so the guard holds only where the BFF sends the tag.

What the BFF then **does** with a 412 is its own, and is a promise: the bound it retries under, the
re-read that lets a write whose answer was lost count as saved, the condition that compare rests on,
and the four write paths that each recover differently with no shared helper. All of it is
[the BFF's memo](memo/bff.md#a-write-over-a-moved-record-is-tried-three-times) — read it, and then
the route you are changing, rather than assume `lists.ts`.

## Who may do what

**Two doors, two session kinds, one store** — and what each of them promises is
[the BFF's memo](memo/bff.md): how long [a session](memo/bff.md#a-session-lasts-a-week-and-an-operators-an-hour-unused)
lasts on each side, what [a 401 means against a 403](memo/bff.md#a-401-ends-the-session-a-403-ends-only-the-act),
that [the permission layers](memo/bff.md#the-permission-layers-are-read-on-every-call) are read on
every call, and that [the operator's door](memo/bff.md#the-operators-door-resolves-no-company-and-reads-no-permission)
resolves no company and reads no permission at all. The menu's side of the same question — that a
page the person may not open is never drawn and makes no call, and that the menu is only as fresh as
the last time the app read who the person is — is
[the UI's memo](memo/ui.md#a-screen-never-guards-so-a-page-the-person-may-not-open-is-never-drawn).

The parts of this that a session reads while changing the code, and that are not a promise, follow.

**What was measured about the actor, which the memo's claim rests on.** That no record says who
changed it is [the BFF's memo](memo/bff.md#no-customer-product-person-order-or-settings-record-says-who-changed-it); the measurement behind it
is here. There is no `request.user` anywhere in `bff/src/` (zero hits, against a control that hits:
`request.tenantId`). The record itself carries no actor; the actor of every change is in its activity entry, which a
route declares (`bff/src/audit.ts`'s `declare` and `personOf`) and the `onSend` hook in `bff/src/app.ts`'s `buildApp`
posts to the log, held by `bff/tests/customer-audit.route.test.ts` and `bff/tests/every-change-audit.route.test.ts`.

**Keys, and who holds which.** c-storage has three: `x-internal-access-key`, which gates every
route but `/health` including the 404 fallback, so an unknown path answers 401 exactly like a real
one; a per-service `x-access-key`, stored only as a SHA-256 and compared in constant time; and
`x-super-admin-key`, whose powers are creating a service and replacing a service's key (`func Build(` in
`services/c-storage/internal/server/server.go` puts `POST /api/services/register` and `/rekey` behind it;
`services/c-storage/internal/server/handlers.go`'s `func (s *Server) rekeyService(` keeps the records and refuses the old
key; the header names are `services/c-storage/internal/auth/auth.go`'s `InternalHeader` and `SuperAdminHeader`,
[`Server.Handler` in `services/c-storage/internal/server/server.go`](../services/c-storage/internal/server/server.go),
[`Store.Admits` in `services/c-storage/internal/store/store.go`](../services/c-storage/internal/store/store.go)). **The BFF never holds
the super-admin key** — registering and re-keying are the stack's own steps, run by a script
([`readEnv` in `bff/src/env.ts`](../bff/src/env.ts),
[`Connection` in `scripts/src/register.ts`](../scripts/src/register.ts)). The rule, in `env.ts`'s own
words, is that the variables the BFF reads are "the only ones it is given": as a listener that is
eight — `PORT`, `HOST`, the four for c-storage, `APP_ORIGIN` and `FRONT_DOOR_KEYS`, all supplied by the local stack
([`envSchema` in `bff/src/env.ts`](../bff/src/env.ts),
[the environment `scripts/src/stack.ts` hands the back end](../scripts/src/stack.ts)), and it may take `BODY_ENCODING`
(default `off`) and `SIGN_UP_FIXED_TIME` — and as a Lambda seven, the same set without the listener's two and with
`BODY_ENCODING`, which has no default there so that a deploy cannot go plain by omission, since API Gateway is the
listener; a Lambda refuses `SIGN_UP_FIXED_TIME` by name
([`readLambdaEnv` in `bff/src/env.ts`](../bff/src/env.ts)). Both may take `STORAGE_BOXES`, the optional audit pair and
the photo store's three. The whole list is `bff/src/env.ts`'s `BFF_ENV_KEYS`.

## How a call finds its tenant's box

> **Built today** is cited by file and symbol. The pooled shape the human gave on 2026-11-10 and
> 2026-11-11, priced in two research pages kept outside this repository, is built in the back end,
> the operator's form and pages, the terminal and the local stack, the move of a company between
> boxes included, and a box added to an environment by command; what has run on ridge is in
> [`products.md`](products.md).

### Built today: one stack an environment, a home box and the boxes added to it

- **The stacks.** Three templates make three kinds of stack, and only `ops/stack.sh` makes them
  (`network | github | env <name>`): the network under every environment (`ops/stack.sh`'s
  `NETWORK_STACK`), the account's one GitHub provider (`ops/stack.sh`'s `GITHUB_STACK`), and one
  stack per environment from `ops/env.yml`. That last holds, in groups: the home box with its records disk, copy bucket,
  role and door, and the back end's door and its rules into the box (`ops/env.yml`'s `BoxFromBff` and
  `BoxFromBffActivity`, the second the activity log's writing port); the BFF with its function, role, groups and two log
  groups; the HTTP API with its integration, route, stage and permission; the bucket of screens with its access and
  policy, the page-path rewrite and the distribution; the deploy role; the night stop, under the template's `HasNight`; the
  watch (the alarms and their channel to one topic); and the loop that makes each added box (`MoreBox<name>`: instance, role,
  profile, records disk and attachment, start schedule).
- **The box.** The home box (`ops/env.yml`'s `Box`), whose type, disk size and image are template
  parameters the added boxes read too, kept by the stack on replacement and on deletion
  (`UpdateReplacePolicy: Retain`, `DeletionPolicy: RetainExceptOnCreate`), its address an output
  (`ops/env.yml`'s `BoxAddress`).
- **The back end knows the home box, and the others it is handed.** Its environment holds one
  storage address and its keys (`bff/src/env.ts`'s `storageShape`), set at each deploy from the keys
  file read off the box (`ops/lib.sh`'s `read_keys`, run by `ops/app.sh`), and one more setting,
  `STORAGE_BOXES`, the other boxes by name with their address and keys. Absent, there is the home
  box alone, which is all ridge has; the local stack hands a second box, `b2`
  (`scripts/src/stack.ts`'s `STACK_BOXES`). A malformed value is refused at start, naming the variable.
- **The routing table is the tenant index.** One record a tenant, `client.<code>` to `{id, name,
  madeAt, box, move}` (`shared/src/records.ts`'s `recordKeys` and `storedClientSchema`; `move` is the
  mark of a company on its way between boxes, described under the pooled shape below), written last, on
  the home box, by `bff/src/records/clients.ts`'s `createClient` from the operator's form, which
  sends a code, a name and, when it is not the home box, the box
  (`shared/src/wire.ts`'s `createClientRequestSchema`). A line with no box is on the home box, so
  every company made before reads as it did. The operator's own records sit in the home box, under
  `operator.` keys in the same `recordKeys`.
- **Every client call reads it, uncached.** `bff/src/app.ts`'s `resolveTenant` reads the code from
  the header `shared/src/wire.ts`'s `CLIENT_HEADER` names, then the index record, on every call.
  Nothing in `bff/src` caches it: a search of its non-test files for `cache` and `new Map` finds `cache-control` replies and `Map`s local to a handler or
  a client (`bff/src/app.ts`'s `boxStorage`, `bff/src/records/copies.ts`, `bff/src/records/clients.ts` and
  `bff/src/routes/orders.ts`), none holding the index, against a control that hits: `getRecord`, called in `bff/src/app.ts`.
  The line then picks the company's client: `resolveTenant` hands it to `storeOfLine` (both in
  `bff/src/app.ts`), which answers the store of the box the line names, or a refusal by the line's
  mark (the table in [the BFF's memo](memo/bff.md#the-company-is-resolved-first-and-that-authenticates-nobody)),
  and a line naming a box the back end was not handed is a 503, the log naming the box and no key.
  No memory is kept: the read costs a call under two cents a company a month, and without one the
  move's mark is seen by the very next call.
- **The screens send the code; the back end never reads the address.** On a company's own address
  (`shared/src/wire.ts`'s `companyOfAddress`, handed to the app by `ui/src/main.tsx`) the screens take
  the code from the address's first part, ahead of the link and the device; elsewhere
  `ui/src/ClientApp.tsx`'s `linkedCode` reads the link's `?client-code=` (made by `shared/src/wire.ts`'s
  `clientLinkPath`) and `boot` falls back to the code the device keeps. The distribution forwards
  every viewer header to the back end but `Host` (the `/api/*` behaviour's `OriginRequestPolicyId` in `ops/env.yml` is AWS's
  managed all-viewer-except-Host policy; its name is in [`ops/README.md`](../ops/README.md#the-templates-long-notes), "The template's long notes"),
  so the back end could not read the address if it tried. With the stack's `Domain` and
  `CertificateArn` empty it serves CloudFront's own name and certificate (`ops/env.yml`'s
  `CloudFrontDefaultCertificate`); set, it answers `*.<Domain>` under that certificate.
- **What a screen reads of its tenant** is the tenant's settings record (`shared/src/config.ts`'s
  `TenantConfig`), through the back end, before sign-in (`boot`). No config file exists for a screen
  to read.
- **The operator sees each box.** One route answers every box the back end holds, the home box
  first, with the companies counted from the lines and the free disk from c-storage's status call
  (`shared/src/wire.ts`'s `boxesReplySchema`, `shared/src/c-storage.ts`'s `CStorageClient`); a box
  that does not answer is shown so and the others still, and the add-company form lists them when
  there is more than one. No number of companies a box is written anywhere.
- **The box reads nothing per tenant.** c-storage starts on five values
  (`services/c-storage/internal/config/config.go`'s `Load`), and its Go code has no word for a
  tenant: zero lines say `tenant`, one says `client` and names a caller that hung up, against many
  that say `service`. It knows its callers as services, each with a key.
- **The audit store has one write key** (`services/audit-backbone/internal/config/config.go`'s
  `Load` reads `ACTIVITY_WRITE_KEY`), and the tenant is named in each entry's body, so the one key
  writes as any tenant.
- **The first bound a shared back end meets is a setting:** the HTTP API's stage, at 10 calls a
  second with bursts of 50 (`ops/env.yml`'s `ApiStage`).

### Pooled on boxes in the same one stack: what is built, and what is not

**Whether the pooled shape is built, stated once, here.** It is built in the code and the template: the
back end's reach to a second box, the operator's choice of box and the move of a company between
boxes, the terminal and the local stack with two boxes, and a box added to an environment by command
(a loop in `ops/env.yml`), with the list of boxes read from the stack's outputs at each deploy. Whether a second box has run on ridge is in
[`products.md`](products.md). **Not built:** production's own stack and the audit store's own box. Every other page
points here for this and does not word it again.

- **The groups.** The operator puts each tenant on a box when adding it, seeing each box's free disk
  and companies, and the code holds no grouping rule and no number. The disk is the first limit, at
  about 300 MB a year a tenant at the human's figures (under 10,000 calls and 500 records a
  day each): that figure leaves out the delivery photos, which are not on the box: the record
  (`shared/src/records.ts`'s `deliveryPhoto`) holds only the name of an object
  (`deliveryPhotoObject`, built from the company's minted id, the day and the request), and the picture
  is in Cloudflare R2, written by the phone at an address the back end signs for five minutes after its
  own checks (`bff/src/photo-store.ts`'s `photoAddress`). Nothing deletes a company's pictures yet
  (open item 266). A premium tenant is a group of one. The operator's own records, the tenant list
  among them, stay on the first box, the home box: a box of their own would be a fixed charge that
  buys nothing yet, since every call still reads the list first.
- **The record.** Built: `storedClientSchema` gains the tenant's box, and never a key, and the move's
  mark (`storedMoveSchema`, with `isMoving` beside it, in `shared/src/records.ts`), which answers
  every call of the company 503 while its copy runs. **Not built:** the audit store's own box,
  which the move does not need: there is one log, each entry under the company's minted id, which a
  move keeps. The box's check that it holds the company is an absence, not a read:
  sessions, people and the root exist only on the company's own box, so a wrong line meets a refusal;
  only a delete would harm, so the delete route (`bff/src/routes/clients-delete.ts`) first reads the
  company's settings on the named box, and answers 409, removing nothing, when there are none (a
  sign-in try leaves a wait record there, so any record would not do). `deleteClient` itself,
  handed no box (the terminal's callers), refuses a line or a deletion record naming another, and,
  whatever store it is handed, a line that `isMoving`.
- **Moving a company between boxes.** Built; whether it has run on ridge is in [`products.md`](products.md). The
  operator starts it from the company's page (`ui/src/pages/operator/CompanyPage.tsx`, its storage card), the page is
  `ui/src/pages/operator/MoveClientPage.tsx`, and the route is one `POST` on the company's path
  plus `/move` (`shared/src/wire.ts`'s `moveClientRoute`, served by `registerMoveClientRoutes` in
  `bff/src/routes/client-move.ts`). The body is `{ to, confirm }` to begin, with a fresh touch
  under the act `move-client` (`shared/src/wire.ts`'s `ConfirmAct`), `{}` to go on and
  `{ stop: true }` to stop (`moveClientRequestSchema`); each answers `moveClientReplySchema`'s
  phase and the seconds or the records left. A press is one bounded part, the page presses on
  (`bff/src/records/company-move.ts`'s `pressMove`):
  1. *The mark.* `beginMove` writes the line over its own tag with `move: { form: 'copying', to,
     markedAt }`, the line's `box` still the old box. From that write every call of the company is
     a 503, and the route refuses a box not held or the company's own (400), a line already
     marked (409) and a target whose status call does not answer (503), before the touch.
  2. *The first wait.* A press before `markedAt` plus `MOVE_WAIT_MS` (15 seconds: the function's 10
     and the store client's 5) copies nothing and says the seconds left.
  3. *The copy.* Each press is one `copyCompany` (`bff/src/records/company-copy.ts`) from the key
     the line holds, the key written back over the line's tag; the key stays on the line and is
     never sent to a page, since it may hold a sign-in name. At `done` a `compareCompany`: at 0
     differ the switch is written, otherwise the key is cleared and the next press walks from the
     start, so a write that landed on the old box in the wait shows there.
  4. *The switch.* The line names the new box (the home box as no `box`) and carries
     `{ form: 'sweeping', box: the old box, sweepAt, closed: true }`, `sweepAt` being 15 seconds
     on. The company answers 503 until `sweepAt`, then from the new box, and a press finding the line
     sweeping touches no box before `sweepAt` (`pressMove`).
  5. *The sweep.* From `sweepAt` a press is one `sweepCompany` (`bff/src/records/clients.ts`, also
     the delete's half) of the box named, 200 records a press, and when a list comes back empty
     the line loses `move`.
  6. *A stop*, before the switch only (`stopMove`; after it the route answers 409, and a move back
     is another move): the line carries `{ form: 'sweeping', box: the box copied to, closed: false }`
     and the company opens on its old box at once, which was only read; the part copy goes from
     `sweepAt`.
  While the line carries any mark, the operator's delete and a root password get 409 and the
  terminal's `untenant` (through `deleteClient`), `copy-company`, `drill-record` and
  `root-password` refuse the company, writing nothing (the refusals sit in `scripts/src/ridge.ts` and `scripts/src/root-password.ts`, each reading
  `shared/src/records.ts`'s `isMoving`). The mark, the switch and a stop each enter the activity
  `client.move` (`shared/src/activity.ts`'s `ACTIONS`), naming the company and both boxes; every
  other press enters none. The clients list names each company's box and, while it moves, the
  box it goes to or the box being swept (`bff/src/records/clients.ts`'s `listClients`), so a page
  opened mid-move offers to go on or to stop.
- **The boxes and their keys.** Built: the keys stay in the back end's environment
  (`STORAGE_BOXES`), and the operator's list is the boxes that environment holds. At each deploy `ops/lib.sh`'s
  `other_boxes_read`, run by `ops/app.sh`, reads the added boxes from the stack's outputs (`ops/lib.sh`'s `stack_boxes`,
  the `MoreBox<name>Id` outputs), opens each, reads its keys, makes sure of the back end's service on it and writes
  `STORAGE_BOXES`. By an estimate the keys of about twenty boxes fit under the function's 4 KB
  limit; past that the keys go to a secret store, and the record
  still holds none.
- **One stack per environment, every box in it.** Built in the template; the stack of production is
  not. The network and the GitHub provider
  stay apart, since one is under every environment and the other is one per account. A
  loop in `ops/env.yml` over a list of added boxes, each the home box's block under its own names,
  lets a change set name each box it would restart. Adding a tenant is the operator's form and no
  stack update; adding a box is one `ops/stack.sh env <name> --more-boxes <list>`. *What flips it to a small stack
  a box:* real tenants' data is live and reading a change set is no longer assurance enough that a
  back-end change cannot restart a pooled box, or someone other than the human must be able to
  change some boxes and not others.
- **The address.** Built in the code and the template; whether it runs on ridge is [`products.md`](products.md).
  `<tenant-code>.<credo-domain>` on the one distribution, through one free ACM certificate for
  `*.<credo-domain>` in `us-east-1` (made by hand, since CloudFront takes no other Region's) and one
  wildcard DNS name, given to the template as `Domain` and `CertificateArn` (`ops/env.yml`); the screens read the code from the address instead of the link, and
  `CLIENT_HEADER` still carries it to the back end. The operator keeps one name of its own,
  `operator.<credo-domain>`, because every operator's passkey is checked against it (`bff/src/env.ts`'s
  `originShape`), and `operator` and `www` are kept back from tenants (`shared/src/records.ts`'s
  `KEPT_CODES`). The domain is the stack's `Domain` setting, never in git.
- **A tenant whose contract needs its keys or its code apart** takes a stack of its own from
  `ops/env.yml` as it is, and the rest stay pooled.
- **The audit store is one log for every box.** `bff/src/env.ts`'s `auditShape` takes one `AUDIT_URL`, and the release
  installs a log on every box, but the back end is handed the home box's alone (`ops/lib.sh`'s `audit_read`, run by `ops/app.sh`); nothing reads a
  company's line to pick a log. **Not built:** one store a group, the fit being the group's own box beside storage, which
  is still the nano's unmeasured memory
  ([the activity log](activity-log.md#where-it-runs-the-box-beside-c-storage-its-fit-unmeasured)).
- **Rejected:** a cache service for the lookup, which would be a hop of the same kind as the read
  it saves, from about $6 a month; a Caddy server for the addresses, about $8 a month fixed, with a
  public address, a network that has no way out, and either a key to the DNS zone on the box or a
  certificate per name; a config file in the bucket, which anyone can read, or in the build, which
  is public.
- **The price, which is the human's call and comes with the shape:** the one back end holds every
  box's key, which guards narrow and only a tenant's own stack removes; on a shared box the back end's check is
  the only wall between its tenants, one box down stops them all, and a restore rolls them all
  back. Pooling saves about $3.70 a tenant a month at the human's early guess of twenty a box, a figure nothing in the code holds.

## How it reaches a machine

| Lane | How | What it is for |
| --- | --- | --- |
| Local | `pnpm stack` builds c-storage and the activity log with `go build` and the UI with Vite, then runs c-storage on two boxes, the activity log, the BFF, a photo store stand-in and the UI behind the local front (`scripts/src/running/front.ts`'s `createFront`); `pnpm stack -- <command>` is one invocation, up-command-down, because the sandbox cannot signal a process an earlier command started ([`scripts/src/stack.ts`](../scripts/src/stack.ts), [`CLAUDE.md`](../CLAUDE.md)) | the real stack, data gone on Ctrl-C |
| Local, no server | `pnpm fake` — the UI alone over invented data, the one build that holds `?fake` and the fake `Api`; the bundle that deploys contains none of it (`ui/src/main.tsx`'s `fake`) | a screen's look before its back end exists |
| ridge | the shared pre-production environment, and the only deployed one; its box sleeps from 22:00 to 9:00 +07 and every call then answers 503 ([the runbook](../ops/README.md#ridge-asleep-at-night)) | others check a piece without the code |
| production | **not built.** Intended as one more stack from `ops/env.yml`, every group's box in it ([how a call finds its tenant's box](#how-a-call-finds-its-tenants-box)), with a stack of a tenant's own only where a contract needs its keys apart. `ops/env.yml` is parameterised by `Env` and ridge is one instance of it; several scripts hard-refuse any environment but ridge (`ops/tunnel.sh`'s `holds ridge alone`) | — |

**Stack shape is the human's; code is CI's.** Only [`ops/stack.sh`](../ops/stack.sh) makes and changes stacks, and
only through change sets (`create-change-set`, print every change, then `execute-change-set`), run by a human from a
terminal, never by CI (its header's "Never by CI"). `ops/destroy.sh` deletes ridge's stack outright, ridge alone and
after the human types the environment's name (`ops/remake.sh` brings it back); that too is the human's, never CI's.
A change set that removes or replaces anything is **refused by default** and needs the human to name the logical id,
because a replacement leaves the old box, kept, with the only records and brings up a new one with an empty database,
which the next deploy points the app at: a push that deploys before the records are put back points the app at an empty store
(`ops/unsafe-changes.jq`, whose `select(.Action == "Remove"` line is the test, and the `unsafe=$(jq` line of
[`ops/stack.sh`](../ops/stack.sh)). Templates are read from `origin/main`, not the working copy
(`ops/stack.sh`'s `origin/main:ops/`). There is no CDK, SAM or Terraform anywhere.

**What CI does.** [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) holds fifteen jobs: five
gate jobs that run on a push or pull request changing c-storage, the activity log, ops, the app's packages but `site/`, the root's configs or `ci.yml` itself (`on.push.paths`: a docs-only push runs
none, and a change to `site/` alone runs [`docs.yml`](../.github/workflows/docs.yml)'s build and none of these) — `check` (`make check` in c-storage), `audit` (the activity log's `make check`),
`e2e` (c-storage's Bruno collection against its built binary), `app` (waits on seven package jobs, `app-bff` to `app-walk`, each one package's `pnpm check`; the scripts package's job waits on its test shards (`scripts-shard`) and on `scripts-stages`, which runs its typecheck, eslint, prettier and knip) and
`ops` (ShellCheck at a pinned SHA-256 plus cfn-lint over the three templates, then the guards, `ops/test.sh`, and three
tests of the scripts' own, `ops/logged-test.sh`, `ops/lock-test.sh` and `ops/check-queue-test.sh`) — and then,
on a push to `main` or a press of `ci` on `main` only, `deploy` in the `ridge` GitHub environment. That job ships **code, never stack
shape** (`ci.yml`'s comment "Releases only: a template change stays the human's change set"): it starts a sleeping box, then ships to each box c-storage's arm64 binary under Litestream, the activity log's
binary and the night-stop units over an Instance Connect tunnel
([`ops/release.sh`](../ops/release.sh)), the BFF bundle to the one Lambda and the UI files to the one
bucket ([`ops/app.sh`](../ops/app.sh)), then [`ops/check.sh`](../ops/check.sh) verifies it. All
third-party code builds *before* the AWS role is assumed (`ci.yml`'s comment "The app's builds and installs run third-party code"), and the role names the one function
(`Bff.Arn`) and reaches the environment's boxes by their `Env` tag, so a box added needs no change, and may start them and never stop
(`ops/env.yml`'s `DeployRole`). Three other workflows:
[`walk.yml`](../.github/workflows/walk.yml) runs the day's final walk on GitHub's runners, on a push of `exp-walk` alone,
and deploys nothing,
[`walks.yml`](../.github/workflows/walks.yml) deploys the walks page to Cloudflare Pages, behind a password box the page
itself draws, and [`docs.yml`](../.github/workflows/docs.yml) builds the docs site and, from `main`, deploys it
to its own Pages project — the only deploy targets that are not AWS.

One hazard the split creates: a change set that updates the `Bff` resource can restore its inline
503 stub and empty environment, so the human re-runs the latest deploy afterwards
(`ops/env.yml`'s `Bff`, [`ops/README.md`](../ops/README.md)).

## How it is checked

Four things, and a newcomer meeting the third without warning will not know what it is. The rules
behind them are [QA](conventions/qa.md) and the whole list of gate commands is
[`CLAUDE.md`](../CLAUDE.md#the-gate); this is only what each *is*.

1. **The gate.** `pnpm check` is one command with five steps — typecheck, ESLint, Prettier,
   the tests of every package that has them at 100 % coverage, and knip for unused code
   (`package.json`'s `scripts.check` runs [`ops/gate.sh`](../ops/gate.sh), which names the five). A gate reported without naming its five steps has not been
   reported ([QA rule 6](conventions/qa.md)). **Each Go service has a gate of its own: `make check`,
   run from inside the package** — c-storage's (`services/c-storage/CLAUDE.md`'s `Gate: make check`),
   cross-compiling for the box's `arm64` so a dependency quietly needing cgo fails here rather than
   at ship time ([`services/c-storage/Makefile`](../services/c-storage/Makefile)); audit-backbone's is the same shape,
   and the detail of it is [the activity log](activity-log.md)'s.
   **`pnpm check` reaches neither**: neither package has a
   `package.json`, and the root's two ignore lists name both, so the root formatter and the
   unused-code step do not claim files a Go gate owns ([`.prettierignore`](../.prettierignore),
   [`knip.json`](../knip.json)). Those two lines are all the root knows about either package, and
   nothing makes a newcomer add them for the next one: that is
   [open item 200](open-items.md). Note that `pnpm check` needs Go and
   loopback ports: the BFF's route tests build the real c-storage and run it per test file, so the
   product's own client meets the real server ([`bff/tests/`](../bff/tests)).
2. **The walks.** Twelve Playwright specs take every screen in Vietnamese and English at three widths,
   first on the fake UI, then on a real stack, then on fresh stacks again, and count **every moved
   pixel raw against base images** committed beside each spec. The walk's own commands, flags and bases are [`walk/CLAUDE.md`](../walk/CLAUDE.md)'s. Between two passes one tolerance holds: a picture with at
   most 1,000 pixels differing reads the same (`scripts/src/walks.ts`'s `PASS_TOLERANCE_PIXELS`); against the bases
   nothing is tolerated. The verdict runs on GitHub's runners: [`walk.yml`](../.github/workflows/walk.yml) starts on a
   push of `exp-walk` alone, against Linux bases (the `-linux` names) written only by a green run there
   (`walk/run.sh`'s header names `--gh-build`, `--gh-shard` and `--gh-join --write`). On a Mac the verdict, `--write`
   and `--steady` refuse; the small loops stay (`--fake-look`, `--only`, `--checks`, `--bytes`), comparing a run's own
   passes. A walk needs a real browser, so it never runs in the agent's sandbox, where Chromium cannot start;
   `pnpm check` only typechecks and lints it. [`ops/full-run.sh`](../ops/full-run.sh) is retired for the walk, as its
   header says.
3. **The visual report.** `pnpm report` builds the walks page without a browser at all, drawing the
   app's own components on jsdom ([`visual/run.mjs`](../visual/run.mjs)). It is the artefact a
   non-coder judges: each screen asked yes or no, a no becoming a case. The deployed copy, like the docs site, opens on a password box the page itself draws (`visual/site/gate.ts`'s
   `GATE_PREFIX`, against the public hash in `ops/site-password.sha256` that `ops/site-password.sh` writes), a courtesy
   against a curious outsider and not a lock ([the runbook](../ops/README.md#the-sites-password)).
4. **ridge.** The last stage: others check a piece in the shared environment without reading code.

A note for anyone reporting a check on this page: [`.prettierignore`](../.prettierignore) excludes
`*.md`, so Prettier inspects nothing here and a green from it means nothing.

## What the day-one plan now gets wrong

[`plans/2026-10-27-architecture.md`](plans/2026-10-27-architecture.md) is still worth reading for
its costs and its rejected alternatives. These parts of it are no longer true, and will mislead:

- **"CloudFront → the BFF's function URL, signed by origin access control", and the API client
  hashing each write into `x-amz-content-sha256`** (its table's "CloudFront → BFF" row, its decision 2, and the body hash in that decision).
  CloudFront reaches an API
  Gateway HTTP API ([`ops/env.yml`](../ops/env.yml), `Distribution`); function URLs are not offered in the
  Region. The body hash is gone from the codebase. The plan carries an amendment note under that decision
  but its own table still says otherwise.
- **"Only CloudFront calls the back end"** (its "At a glance"). The HTTP API's own address answered anyone,
  and a request throttle, not a signature, bounded the cost (`ops/env.yml`'s `ApiStage`); it was the one
  property of the day-one design given up without anyone deciding to — it followed from the Region's limit
  when function URLs turned out not to be offered there. It is regained since 2026-11-13: CloudFront sends a
  secret key as `x-front-door-key` on every call it passes on, and the back end's first hook
  (`bff/src/server.ts`'s `buildBff`) refuses any call without it, so the address answers a 403 to everyone
  but the front door. The front door's key closes what open item 121 recorded, and
  [`ops/keys.sh`](../ops/keys.sh) replaces the key with no call refused. Two logs record a call, and they are not
  the same age. The function has written a line per request to its own group all along: nothing in
  `bff/src/lambda-main.ts`'s `handler` turns the logger off, so the `logger = true` default of `bff/src/server.ts`'s `buildBff` stands, and the function's `LoggingConfig` names that group
  (`ops/env.yml`'s `Bff`). The stage's own access log, `ApiLogs` and `ApiStage`'s `AccessLogSettings`
  (both in `ops/env.yml`), is in the template
  and runs on a stack only once the change set for it has been applied. Neither names the client
  whose records were read ([open item 152](open-items.md)).
- **"A name under our domain per client, in Cloudflare, with an ACM certificate in `us-east-1`"**.
  There is still no Route53 in the repository and the certificate is made by hand; the template takes a `Domain` and its
  `CertificateArn` and serves `*.<Domain>` when both are set, and CloudFront's own certificate and name when not
  (`ops/env.yml`'s `CloudFrontDefaultCertificate`). The
  pooled shape keeps a name a tenant but puts every one under one wildcard
  certificate on the one distribution (built in the code and the template), rather than a certificate and a stack a client
  ([how a call finds its tenant's box](#how-a-call-finds-its-tenants-box)).
- **"One stack per client"**, the human's answer of 2026-10-27, recorded in the plan, to its
  question "One stack per client, or one shared". The human's own pooled shape of 2026-11-10 and
  2026-11-11 replaces it:
  one stack per environment, its tenants pooled on boxes, and a tenant's own stack kept for a
  contract that needs its keys apart ([what is built](#pooled-on-boxes-in-the-same-one-stack-what-is-built-and-what-is-not)).
- **"Left behind from the old app, until something calls it: … audit-backbone"**
  (`docs/plans/2026-10-27-architecture.md`'s `Left behind from the old app`, its decision 7). Half of
  that went wrong on 2026-11-09: the service is in this repository, with its own gate
  ([its recap](recaps/2026-11-09-audit-backbone-move.md)). The other half has gone too: the back end
  calls it for every change a person makes, wherever it is handed the log's address ([the activity log](activity-log.md)), and the rest of that decision's list (credo-sso, the upload, Caddy, the
  `x-origin-key`) is unchanged.
- **"Nothing is built before a client signs"** and **"no code holds it yet"**.
  ridge is built and deploys on every push to `main` that changes what `ci.yml` gates. What is still unbuilt is production: in the
  pooled shape one more environment's stack holding many tenants, not a stack for each client.

**Not in that list: the nightly backup, which became a continuous copy.** The first plan's diagram showed a
nightly copy to S3 under a put-only role on the box, none of it built, deferred to a signed client
([open item 6](open-items.md)). The continuous-copy piece replaced it: Litestream copies each save to the
environment's own bucket through an S3 gateway door, the box's role may put, get and list under its own
path and holds no delete, and the records sit on a disk of their own (`ops/env.yml`'s `CopyBucket`,
`BoxRole` and `RecordsVolume`). **What ran on ridge is in [`products.md`](products.md).** The restore runs on the box under its own role, which is why the role
reads; the first plan's "may only put" was dropped for that reason.

## Where these pages' facts came from

**Written** 2026-11-07, **rearranged 2026-11-09** so that a person can read the first screen and a
session can read on for the detail it needs, and **split in two on 2026-11-10**: the system on
[`architecture.md`](architecture.md), the detail and the page-about-page material here.
**Amended 2026-11-11** with where a tenant's records live and
[how a call finds its tenant's box](#how-a-call-finds-its-tenants-box): what is built today, cited,
and the pooled shape the human gave, marked on both pages with what is built and what is not.
**Amended 2026-12-06** from the memo review of the code: each hop of one request, what is built, where the data lives and the deploy, read
against the code. **Amended 2026-12-10** from the developer memo's review: each hop, each part's line and each row of the codemap read again against the code, and this section's reads dated.

**Nothing was shortened when this page was rearranged**: the detail
moved to the page beside the code it describes — each part's own `CLAUDE.md` for that part's
internals, and [`docs/activity-log.md`](activity-log.md) for the activity log. The first-day plan,
[`plans/2026-10-27-architecture.md`](plans/2026-10-27-architecture.md), keeps the cost reasoning and
the rejected alternatives and is stale on several facts — see
[what the day-one plan gets wrong](#what-the-day-one-plan-now-gets-wrong). What was not read for
this page is named at [the end](#what-this-page-did-not-read).

**The diagram on [`architecture.md`](architecture.md) is drawn from**
[`ops/env.yml`](../ops/env.yml) (`ops/env.yml`'s `Distribution`, `Api`, `Bff` and `Box`),
`bff/src/lambda.ts`, `shared/src/c-storage.ts`'s `createCStorageClient` and
`services/c-storage/internal/server/server.go`'s `func Build(`. The activity log's box is drawn from
`ops/release.sh`'s activity-log half, `ops/audit-backbone.service` and `ops/env.yml`'s `BoxFromBffActivity`, and the further
boxes from `ops/env.yml`'s loop and `bff/src/app.ts`'s `storeOfLine`: both are built, and what runs on ridge is
[`products.md`](products.md).

## What this page did not read

Stated plainly, for both pages, so the next reader knows which parts to trust. **Each bullet says what was read at the date it names (the first draft's 2026-11-07, the rearrangement's 2026-11-09, the amendments' 2026-11-11 and 11-14), not what the code holds now;** where the code has since moved, the bullet says so.

- **Read closely and first-hand:** `pnpm-workspace.yaml`, the root and per-package `package.json`
  files, `CLAUDE.md`, `bff/src/app.ts` (the first ~220 lines), `bff/src/env.ts`, `server.ts`,
  `lambda.ts`, `main.ts`, `bff/src/routes/lists.ts`, `shared/src/records.ts`, `permissions.ts`,
  `c-storage.ts`, `index.ts`, `wire.ts` (the routes and headers), `signins.ts` (the first ~70
  lines), `ui/src/main.tsx`, `App.tsx`, `visual/run.mjs`, `walk/run.sh`'s header and walk table,
  `scripts/src/stack.ts` (the first ~90 lines), `front.ts`'s header, `docs/products.md`,
  `docs/conventions/documentation.md`, `docs/conventions/qa.md`'s headings, the day-one plan whole,
  `docs/open-items.md`'s item 6, and the parts of `ops/env.yml` and `ops/network.yml` cited above.
  The rest of `docs/open-items.md` — over 1,300 lines — was searched, not read.
- **Read on this page's behalf by two other agents, not line by line by its author:** all of
  `services/c-storage/` and all of `ops/` and `.github/workflows/`. Every claim this page makes about those
  files was then checked directly against the file — the resource types in both templates, the
  CloudFront behaviours, the Lambda's stub and runtime, the change-set calls and their guard, the "never by CI" line, the two CI comments,
  the systemd unit's `DB_PATH`, and `services/c-storage/CLAUDE.md`'s gate line. **What
  was not checked a second time is everything this page does not cite:** in particular all of
  `services/c-storage/`'s Go sources beyond the lines quoted here, [`ops/test.sh`](../ops/test.sh),
  `ops/lib.sh` whole, and the bodies of `check.sh`, `drill.sh`, `release.sh` and
  `pages-preview.sh`. The c-storage section in particular rests on one agent's reading of the Go
  code plus the cited lines, not on a full reading of it by this page's author.
- `scripts/src/ridge.ts` and `scripts/src/register.ts` were read only at the lines cited.
- **Barely opened or not at all:** most of `ui/src/` beyond the two entry files — about 80
  components, their routing and their data flow are summarised here from `products.md` and file
  names, not from reading them. `bff/src/app.ts` past line 220 and the other route modules
  (`orders.ts`, `staff.ts`, `operator-auth.ts`, `operator-team.ts`, `reconciliations.ts`, `clients-delete.ts`) were not
  read beyond the write paths cited above; `lists.ts` was read whole. **No test file in any
  language was read**, so any sentence here about what is or is not tested comes from a reviewer's
  reading, not this page's — the first draft claimed cross-tenant key building was untested, and a
  reviewer disproved it from three route tests now cited above. `shared/src/demo.ts`,
  `scripts/src/demo/` and the seeding path were read only through `CLAUDE.md` and `products.md`.
- **The one negative re-checked directly** for the actor is `request.user`: zero hits in `bff/src/`, against a control that hits.
- **For the 2026-11-09 rearrangement** (the one sentence, the diagram, the walk, the codemap and the
  absences) the walk was traced first-hand through the files it names, in order:
  `ui/src/pages/client/RecordPage.tsx`'s save, `ui/src/api.ts`'s `send` and `saveCustomer`, `bff/src/app.ts`'s
  `resolveTenant` and `mustCan`, `bff/src/routes/lists.ts`'s customer `PUT` whole, `shared/src/records.ts`'s
  key layout, `shared/src/c-storage.ts`'s `putRecord`, and
  `services/c-storage/internal/store/store.go`'s `func (s *Store) Put(` and `Tag`. **Step 5 of
  [the request walk](architecture.md#one-request-end-to-end) is the one step not re-read for the
  walk:** it is restated from this page's own
  [who may do what](#who-may-do-what), where it was written first-hand. **Every absence in
  [what is never there](architecture.md#what-is-never-there) was established by search with a
  control that hits**,
  so a file added later would not be in it: `fetch` in `bff/src` (at that read none, and now the one in `bff/src/calling/deadline.ts`), `node:` in `shared`, `request.user`
  in `bff/src`, a layer-named directory in any tracked path, and a NAT or internet gateway in
  `ops/network.yml`. **The evidence those rows used to carry, taken off that page on 2026-11-10 to
  keep it at one altitude, is this:** no non-test file in `bff/src` held the word `fetch` (the one now is `bff/src/calling/deadline.ts`'s, the call's budget); one test
  file in `shared/` names `node:` and no other file does; the layer-named directory search ran over
  every tracked path; and the coverage thresholds are declared per package (`ui/vitest.config.ts`'s
  `thresholds`, and the same line in the other five). The parts' one-line descriptions were read off each part's own `CLAUDE.md`,
  and nothing of their internals was re-derived here.
- **For the 2026-11-11 amendment** ([how a call finds its tenant's box](#how-a-call-finds-its-tenants-box)
  and its pair, [where a tenant's records live](architecture.md#where-a-tenants-records-live)), read
  first-hand at the trunk's `c52658ba`: `ops/env.yml`'s header, parameters, `Box`, `ApiStage`,
  `Distribution` and outputs, its 21 resources counted by name; `ops/stack.sh`'s header and stack
  names; `ops/lib.sh`'s `read_keys` and the key step of `ops/app.sh`; `bff/src/env.ts` whole;
  `bff/src/app.ts`'s `resolveTenant` and the operator's add route; `shared/src/records.ts`'s key
  layout and index schema; `shared/src/wire.ts`'s header, link and add request;
  `ui/src/ClientApp.tsx`'s `linkedCode` and `boot`; both services' `config.go`. **Established by
  search with a control that hits**, so a file added later is not in them: no cache in `bff/src`'s
  non-test files, and no word for a tenant in c-storage's Go. **The pooled-shape rewrite of
  2026-11-14** was written from the built code (`bff/src/app.ts`'s `resolveTenant`,
  `bff/src/env.ts`'s `storageShape`, `bff/src/routes/clients-delete.ts`, `shared/src/records.ts`'s
  `storedClientSchema`, `scripts/src/stack.ts`), not from the plan alone. **Not read for it:**
  `ops/network.yml` and `ops/github.yml`, whose resources are not counted here; the rest of
  `ops/app.sh` and `ops/lib.sh`. **The intended part rests on two research pages kept outside this
  repository**, whose AWS quotations and prices (the $6, $8 and $3.70 a month, the 4 KB
  environment, the twenty boxes) are taken from them and were not re-read against AWS for this
  page; the twenty boxes are their own estimate.
- **A caution from this page's own review**, worth knowing when you rely on it: of 52 citations
  checked, 50 held — and every claim that was wrong was a *count or a summary with no line
  attached* ("ten specs", "five variables", a script characterised without being opened), never a
  cited line. Trust a sentence here in proportion to the specificity of what follows it. **And a
  line citation's line is never checked at all** ([open item 203](open-items.md)): five of this
  page's own, in the diagram's sources, named unrelated lines and were replaced by named resources
  in the 2026-11-09 rearrangement.
- **Not checked at all:** anything live. Nothing was run for this page beyond this repository's own
  citation check and `pnpm counts`, both of which read committed files and nothing live (for the
  2026-11-11 amendment, the citation check inside the `scripts` package's gate), and no
  AWS or Cloudflare state was queried — so what *actually* exists in the account today is outside
  what this page can say.
