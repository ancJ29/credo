# bff

> **Decided** 2026-11-10: the promises the BFF makes to whoever calls it, gathered into one memo
> because they were spread over the detail page and the code. Each section below is one claim a
> caller can be surprised by, read from the code rather than from the design. The back-end claims
> that stood under `architecture-detail.md`'s *Who may do what* and *The data* were **moved** here,
> not copied.

## At a glance

**The BFF is the one part that decides anything, and it decides in a fixed order: which company,
then who is calling, then whether they may, then the record.** A call that fails at one step never
reaches the next, so the status it gets back says how far it travelled.

```mermaid
flowchart TD
  call["a call from the app"] --> door{"which door?"}
  door -- "a client's" --> code{"the client header<br/>names a company?"}
  code -- "no header" --> b400["400, naming the header"]
  code -- "no such code" --> b404["404, unknown client"]
  code -- "yes" --> sess{"the handle names<br/>a live session?"}
  sess -- "no" --> r401["401<br/>the app signs out"]
  sess -- "yes" --> may{"may this person<br/>do this one thing?"}
  may -- "no" --> r403["403<br/>the act alone is refused"]
  may -- "yes" --> body{"the body reads<br/>under its schema?"}
  body -- "no" --> r400["400, naming the field"]
  body -- "yes" --> rec["the record, under the key<br/>`shared/` builds"]
  rec --> store{"c-storage answered?"}
  store -- "no answer" --> r503["503<br/>never a 401"]
  store -- "it moved" --> retry["read again,<br/>three tries at most"]
  store -- "yes" --> ok["the record, with its version"]
  door -- "the operator's" --> op{"an operator's<br/>handle?"}
  op -- "no" --> r401
  op -- "yes" --> rec
```

Drawn from [`app.ts`](../../bff/src/app.ts), [`errors.ts`](../../bff/src/errors.ts),
[`sessions.ts`](../../bff/src/calling/sessions.ts) and
[`c-storage.ts`](../../shared/src/c-storage.ts).

| It promises | Protects against | Why |
| --- | --- | --- |
| A call without the front door's key is a 403 before anything is read, and a key can be replaced with two held | an address reached around CloudFront | [the front door](#a-call-without-the-front-doors-key-is-refused-before-anything-is-read) |
| On every deployed environment, fjord included, every call is one sealed `POST /api/request`, and a plain call is a 406 | a body read in devtools, a proxy or a log | [the tunnel](#on-every-deployed-environment-every-call-is-one-sealed-post-and-a-plain-call-is-refused) |
| The company is read first, and reading it authenticates nobody | a caller taking a resolved company for a signed-in person | [the company](#the-company-is-resolved-first-and-that-authenticates-nobody) |
| A session lasts a week; an operator's ends an hour unused, twelve from issue | a console left open all day | [the session](#a-session-lasts-a-week-and-an-operators-an-hour-unused) |
| A 401 means the session is over; a 403 means only this act is refused | an outage signing everyone out | [401 against 403](#a-401-ends-the-session-a-403-ends-only-the-act) |
| Six wrong passwords make a name wait, and a right one is refused during the wait | a password guessed by trying | [the wait](#six-wrong-passwords-make-a-name-wait-and-a-right-one-is-refused-during-the-wait) |
| Permissions are resolved on **every** call, in three layers | a right taken away still working | [the layers](#the-permission-layers-are-read-on-every-call) |
| A refusal carries a status, a short message, and nothing of its cause | a caller learning why from an error body | [the wire](#a-refusal-says-its-status-and-nothing-of-its-cause) |
| A c-storage that cannot answer is 503, never 401 | an outage read as a lapsed session | [503](#a-c-storage-that-cannot-answer-is-a-503-never-a-401) |
| One call to storage waits five seconds and is sent once, and a call's own budget, 8 seconds, ends one that meets two slow reads as a 503 | a request hanging on a silent store | [five seconds](#one-call-to-storage-waits-five-seconds-and-is-sent-once) |
| A write over a record that moved is tried three times, then 503 (a sign-in claim, 409) | a save lost to another writer | [three tries](#a-write-over-a-moved-record-is-tried-three-times) |
| An add that sends an id is the page's own nonce: pressed again it is one record | a record, an order or a person made twice | [the id](#an-add-that-sends-an-id-is-the-pages-own-nonce) |
| A record already holding what was asked counts as our own write | a conflict reported for a write that landed | [the identity compare](#a-record-that-already-holds-what-was-asked-counts-as-our-own-write) |
| Every client's records sit under a prefix this package builds | nothing. The store does not enforce it | [the prefix](#the-tenant-prefix-is-this-packages-alone-and-the-store-does-not-enforce-it) |
| A person's delete keeps the record and hides it: every call on them is a 404 | a deleted person still reachable, or their code taken again | [the delete](#a-persons-delete-keeps-the-record-and-hides-it-and-every-call-on-them-is-a-404) |
| A department's colour slot is set by the server at the save, and a slot a caller sends is ignored | two departments drawn in one colour, or a colour that changes when a department is renamed | [the colour slot](#a-departments-colour-slot-is-the-servers-set-at-the-save) |
| A copy of a list answers "no change" for the version the browser holds, and a deploy sends every copy whole once | a list read whole on every visit | [the copies](#a-copy-answers-no-change-for-the-version-held-and-a-deploy-sends-every-copy-whole-once) |

**No test catches** a key built outside `shared/`, nor the two cases below that depend on a record's
shape rather than on a branch: the identity compare once a record gains a second mutable field, and
a write path copied without its re-read
([the identity compare](#a-record-that-already-holds-what-was-asked-counts-as-our-own-write),
[each write path](#each-write-path-recovers-in-its-own-way-and-there-is-no-shared-helper)).
**And no customer, product, person, order or settings record says who changed it** ([the actor](#no-customer-product-person-order-or-settings-record-says-who-changed-it)).

## A call without the front door's key is refused before anything is read

CloudFront adds a secret key to every call it passes on, as `x-front-door-key`. The hook
[`buildBff`](../../bff/src/server.ts) adds, the first after the call's budget opens, which runs on every route and on the not-found handler, compares the
digest of what was sent with the digest of each key it holds (`FRONT_DOOR_KEYS`, one key or two with a comma
between them) and answers `403 Forbidden` to a call that matches none, before a company is looked up. The hook
logs nothing of the call; Fastify's own request lines (method, path, remote address) are still logged for it. Every key is compared, so the time does not tell which one matched. Two keys are held only while the
key is replaced by `ops/keys.sh <env> front-door`, so no call is refused meanwhile. *Price of the choice:* the
key sits in the function's environment as a plain variable, like the other keys there.

## The company is resolved first, and that authenticates nobody

`bff/src/app.ts`'s `resolveTenant` runs as an `onRequest` hook on every client-facing route, before
the body is read and before any session: it reads the client's code from the header
`shared/src/wire.ts`'s `CLIENT_HEADER` names (`x-client-code`), reads the one index record that maps
that code to the company's minted id, and puts the id on the request. A header that is missing or
malformed is a **400** naming the header; a code no index record matches is a **404**, `Unknown
client`, carrying `details: 'waiting'` (`shared/src/signups.ts`'s `SIGN_UP_WAITING`) where a sign-up
request waits under that code, which the UI reads to show a waiting company. Nothing about the caller
has been established at that point.

- *The surprise for a caller:* a 404 here is about the **address**, not about the record asked for.
  The UI reads a 404 during its boot as "we do not know this address" and shows an unknown-company
  screen ([the UI's memo](ui.md)), so a 404 from any call made while booting reads that way.
- *Rejected:* resolving the company inside each route. It is the one step every client route needs
  first, and a route that forgot it would read another company's records under a key built from an
  empty id. *Price of the choice:* a route whose guard asks no company (`open`, `operatorOnly`) skips
  the step by saying so on its own line
  ([the operator's door](#the-operators-door-resolves-no-company-and-reads-no-permission)).
- *Held by:* `bff/src/guard.ts`'s `guardRoutes`: every route's own line names its guard, and the app
  does not start while one does not, so a route cannot forget the step by forgetting a spread.
- *Hazard no gate catches:* `resolveTenant` covers the routes whose guard asks a company, and the public picture and manifest routes reach a company through
  `bff/src/app.ts`'s `tenantOfCode`. The operator's routes that act on one client resolve a code to an
  id themselves: most through `bff/src/records/clients.ts`'s `clientOfCode`, and
  `bff/src/routes/root-password.ts`, `bff/src/routes/clients-delete.ts`,
  `bff/src/routes/client-move.ts` and `bff/src/records/clients.ts` each in their own way, so "one
  home" holds for the key *layout* and not for resolving a company. *Trigger:* each operator route
  that names a client.
- *Decided and built (the pooled shape,
  [the detail page](../architecture-detail.md#how-a-call-finds-its-tenants-box)):* the same index
  record also names the company's box (none means the home box), and `resolveTenant` reads it on
  every call with no memory and makes the company's client over that box. *Why no memory:* the read
  costs under two cents a company a month, and without one a move's mark would be seen by the very
  next call. *Flips it:* a measured lookup that is the slow part of a call. A line naming a box
  this back end was not handed answers **503**, as a store that does not answer does, so the screens
  offer a retry; the log names the box and never a key. The box's own check that it holds the
  company is held by an absence, not a read: sessions, people and the root exist only on the
  company's own box, so on a wrong line a signed-in call is refused and a sign-in finds nobody.
- *Decided and built (the move between boxes,
  [the detail page](../architecture-detail.md#pooled-on-boxes-in-the-same-one-stack-what-is-built-and-what-is-not)):*
  the line may carry a mark, `move` (`shared/src/records.ts`'s `storedMoveSchema`), and
  `resolveTenant` does not choose the store itself: `storeOfLine` in `bff/src/app.ts` answers it,
  or refuses, by the line and by who asks. Every operator act on one company asks it with `'act'`
  (the delete, the root password, the staff switches, the sign-in methods, the groups shown, the
  company's settings and staff setup, most through `clientOfCode`), the company's own calls and its
  public picture and manifest ask it with `'company'`, and they share one answer; only the move's
  route (`bff/src/routes/client-move.ts`) reads past a mark.

  | The line | The company's own calls | The operator's acts on one company |
  | --- | --- | --- |
  | box A, no `move` | served from A | served from A |
  | `copying` to B, in its wait or in the copy | **503** | **409**, "The client is moving" |
  | `sweeping` B, `closed: false` (after a stop) | served from A at once | 409 |
  | box B, `sweeping` A, `closed: true`, before `sweepAt` (after the switch) | **503** | 409 |
  | box B, `sweeping` A, `closed: true`, from `sweepAt` | served from B | 409, until the sweep ends and the line loses `move` |
  | any line naming a box this back end was not handed | **503**, the log naming the box | 503, the same |

  *The surprise for a caller:* a company's own call is a 503 for the whole copy and for 15 seconds
  after the switch (`bff/src/records/company-move.ts`'s `MOVE_WAIT_MS`), so the screens' offer of a
  retry is what its people see; the terminal's scripts take no part in this table, they refuse a
  company that `isMoving` by name (`shared/src/records.ts`'s `isMoving`). *Price of the choice:* the
  mark is read from the home box on every call with no memory, which is what makes the very next
  call see it.

## A session lasts a week, and an operator's an hour unused

A handle is `<session id>.<secret>`, minted by `bff/src/calling/sessions.ts`'s `createSessions`: the
id locates the record and the 32 random bytes of the secret are the proof, of which only a SHA-256
is stored. Beside it sit the device the handle was issued to and the sign-in record's `generation`
at issue, so giving a person a password ends every session issued before it. A client's session
lasts **seven days** and is renewed on use only in its **last three** — the four-day gap is what
keeps every request from writing. An operator's session, under that file's `OPERATOR_SESSION`, ends
**an hour** after its last use, renews at most once in **five minutes**, and never runs past
**twelve hours** from issue.

- *Rejected:* renewing on every use. At the full lifetime every request would write a record, and
  every write queues behind the one before it in c-storage.
- *The device is checked:* `createSessions`'s `resolve` compares the device the call names with the
  one the session was issued to; a session used from another device, or from none, is removed and
  answered as none, even when it was due to be renewed at that moment, so a handle copied off its
  device works nowhere and ends the original too.
- *Price of the choice:* a client's handle that was used six days ago is still valid and will be
  renewed; there is no "signed in elsewhere" list and no way to end one session alone. All of a
  person's sessions end together with a new password, an archive, a delete, the root's removal of
  their passkeys, or their own removal of one passkey.
- *Hazard for a caller:* the expiry is the store's, not the app's. Nothing in the UI holds a clock
  ([the UI's memo](ui.md#the-handle-lives-in-the-browsers-storage-where-remember-me-says-with-no-clock-of-its-own)),
  so a device learns its session has lapsed only from the 401 on its next call.
- *Hazard no gate catches:* a session record that no longer parses stops resolving and is left
  where it is. Nothing sweeps expired sessions, so a company's session records grow with every
  sign-in. *Trigger:* the box's free disk, or a company's session records passing a number nobody has
  named: a session is read by its key alone, and the company's copy, move and delete walk every record
  of the company, sessions included (`bff/src/records/company-copy.ts`'s `walkBoth`, `bff/src/records/clients.ts`'s
  `sweepCompany`), and none fails at c-storage's bound, so the growth is read from the disk or a count, and
  a company's stale sessions lengthen its move and its delete.

## A 401 ends the session; a 403 ends only the act

`bff/src/app.ts`'s `signedIn` throws **401** for a handle that names no live session, a sign-in
record that is gone, one whose generation has moved since the session was issued, or a person who
has left or been archived. A route's guard (`bff/src/guard.ts`'s `right` and `rootOnly`) throws **403** when the person is there and
may not do this one thing. The two mean different things to the app: a 401 signs the device out, a
403 does not.

- *The surprise for a caller:* **some 403s do not mean "this person may not".** Changing one's own
  password, or asking for the options of one's own passkey, answers 403 when the *current* password is wrong; the operator's new-passkey link and the
  removal of an operator answer 403 for oneself; a passkey add by a person who holds no password, on a session issued more than ten
  minutes ago (`bff/src/routes/own-passkeys.ts`'s `ADD_FRESH_MS`), and an operator act without its
  fresh passkey touch (`bff/src/routes/operator-auth.ts`'s `confirmed`) answer 403 too. And a switch
  or group credo has off for the company is a 403 whatever the person holds: the staff setup save
  while the Staff group is hidden, the email and QR sign-in routes while those are off, the photo
  routes while photos are off, a picture save while Branding is hidden, a settings save that changes
  a hidden group. A caller that treats every 403 as "you may not" will tell the person the wrong
  thing, which is why the UI keeps one reading of a page's own 403 (`ui/src/page.ts`'s `refusal`,
  which returns `forbidden` for a 403) and the calls that mean something else hand it no `onForbidden`, so a 403 never makes the app read who
  the person is again: the callers of `newOperatorLink` and `ownPasskeyAdd` (`ui/src/api.ts`) pass the error through
  `refusal` that way (`ui/src/parts/OperatorLinkDialog.tsx`'s `give`,
  `ui/src/pages/client/OwnPasskeyPage.tsx`'s `add`, which reads `forbidden` as too old a sign-in), and
  `changePassword` and `ownPasskeyOptions` (to a password sent) read their own 403 themselves, as `{ kind: 'wrong' }`.
- *Rejected:* one status for every refusal. The app must tell "sign in again" from "ask the person
  who runs the staff list", and only the status carries that.
- *Price of the choice:* a sign-in answers one 401 for an unknown name, a wrong password and a
  person who has left alike — which part was wrong is never said. The same holds for every refusal
  of a QR code: a wrong secret, one already spent, one past its time, a company with QR sign-in
  off, and a person who left are one answer.
- *Held by:* `bff/src/guard.ts`: a route's guard is asked in its own `onRequest` steps, before the
  body is read, and the app does not start while a route names none (`bff/tests/route-list.test.ts`
  reads each route's guard against `bff/tests/guards.ts`, and `bff/tests/rights.route.test.ts` calls
  each route as each kind of caller). A route that parses first can no longer leak which fields a
  record has to someone who may not read it.
- *Hazard no gate catches:* a route that names the wrong right starts. The table in
  `bff/tests/guards.ts` is where a reviewer reads it, one line a route.

## The permission layers are read on every call

The named permissions are catalogued once, in `shared/src/permissions.ts`'s `PERMISSIONS`. A
person's set is resolved by `shared/src/permissions.ts`'s `resolvePermissions` from three **sparse**
layers in a fixed order — the department's, then the position's, then the person's own — each
winning where it names a permission and the base allowing nothing (the order itself is
`shared/src/permissions.ts`'s `layersOf`). The root holds no layer and may do everything. The layers
are read inside `bff/src/app.ts`'s `viewOf` on **every** call, so a change the root makes holds at
the person's next step without anyone signing out.

Each of the four records (customers, products, orders, delivery requests) has its own see, and
customers and products their own add, change and delete for good; an order is added, saved and
cancelled under its own rights, and a delivery request is closed and cancelled under its own. A person
without a right meets a 403 on that act. A layer, a person or a setup stored
before the split carries no `catalogue` mark and is read through `shared/src/permissions.ts`'s
`upgradedLayer` (the old see and edit given to each new see, add, change and cancel; the two deletes
for good given to nobody but the root), and is written back marked at its first read, so nobody loses
a right and nobody gains one. A save made from a view read before the split is a 409 that shows the
newer record, never a silent change of rights.

- *Price of the choice:* a staff call reads six records and one tag in five sequential steps before its
  route's own work: the code's index line, the session, the sign-in record, the person (in the staff's
  list, read again only where its tag moved), then the staff setup,
  the operator's staff switches and the sign-in methods together (`bff/src/records/staff-records.ts`'s
  `readSetup`). The person's record and the setup are read once and handed on so a route does not
  read them again.
- *Rejected:* a resolved set stored on the session. It would be a second copy of the answer, stale
  from the moment the root edits a position.
- *Hazard for a caller:* a set that cannot be read is a **503**, never a partial set —
  `bff/src/records/staff-records.ts`'s `readSetup` throws and the error handler maps it. A caller
  must not read 503 as "no permissions". A setup that does not parse is a plain error, so a 500, not
  the 503.
- *Hazard no gate catches:* a unit that is not in the setup, or has been removed from it,
  contributes an empty layer rather than failing. So a person whose department was deleted keeps
  exactly their own layer, silently. *Trigger:* the first report of a person losing rights after a
  setup edit.

## A refusal says its status and nothing of its cause

Every refusal goes through one error handler, `bff/src/errors.ts`'s `replyFor`. The body is `{
error: <a short message> }`, with named extras only where the caller needs them: a 400 carries
`details` naming the field or header that failed, a 404 carries `details` where the caller reads the
cause (`waiting` for a code a sign-up waits under, `deleted` for a person already deleted), a 409
carries `current`, the record as it now stands, where a record moved (a taken code and a moving
company carry none), and a 429 carries `waitSeconds`. Nothing of an exception's own text, stack or cause reaches the caller; a 500 is logged with
its error and answers `Internal error`.

- *Rejected:* a route writing its own error reply. One home means one shape, and
  `docs/conventions/code.md`'s C7 counts the breaches: `pnpm counts` prints the registrations that
  still write their own error reply (two routes today, the settings save and the last-operator
  refusal, beside the door's hook in `bff/src/server.ts`'s `buildBff`).
- *Price of the choice:* a caller cannot tell two 500s apart, and a 400's `details` is the only
  machine-readable part of any refusal.
- *Hazard for a caller:* a **409 is not an error** in this repository's own client. The UI turns it
  into a result a screen shows — a conflict, a taken code, a day that moved — so a caller that
  treats "the call threw" as the only failure will miss every conflict
  ([the UI's memo](ui.md)).

## A c-storage that cannot answer is a 503, never a 401

The rule, in `bff/src/errors.ts`'s `replyFor`'s own words: *only a 401 signs the UI out, so an
outage must never read as one.* Any `shared/src/c-storage.ts`'s `CStorageError` other than a 400
becomes **503**, `Service unavailable`. A c-storage **400** is treated as this package's own bug — a
request it should have refused or formed better — so it becomes a **500** and is logged. A
framework-raised 4xx answers that status with `Bad request` and nothing of its cause, and anything
else is 500.

- *Held by:* `bff/src/errors.test.ts`, whose four cases are the status a route chose, 503 for a
  c-storage that did not answer or refused, 500 for a c-storage 400, and the framework's own.
- *The surprise for a caller:* a record that does not **parse** is not a 503. It is a 500 naming
  the record's kind and never its key, which may be a sign-in name and would land in a log.
- *An import is one write.* The root's imports of people (`bff/src/records/staff-adds.ts`'s `addPeople`),
  customers and products (`bff/src/routes/lists.ts`'s `registerListRoutes`) judge each row and write the
  rows that hold at once, with a result for each; a person's row whose name may be a running add's is
  `busy`, to be sent again. A call the store could not answer added none of its rows.

## One call to storage waits five seconds and is sent once

`shared/src/c-storage.ts`'s `createCStorageClient` bounds every call with `AbortSignal.timeout`, at
that file's `DEFAULT_TIMEOUT_MS`'s **5,000 ms** unless the caller names its own; the services status
reads `/health` under its `HEALTH_TIMEOUT_MS`'s **3,000 ms**, which is the one route that sends no
key. A call that times out, is refused or returns an answer in no known shape throws a
`CStorageError` whose status is `null`, and **nothing re-sends it**.

- *The surprise, and it is the one worth reading this section for:* **the retry bound and the
  timeout are unrelated.** `ATTEMPTS` is not a transport retry: a store that does not answer is
  given exactly one chance per call.
- *Price of the choice:* on Lambda a slow store is a failure, not a long wait. The function stops
  at 10 seconds (`ops/env.yml`'s `Bff`, `Timeout`), and a staff call makes five sequential waits of
  up to five seconds before its route's own reads (see
  [the layers](#the-permission-layers-are-read-on-every-call)). So each call also has a budget:
  `bff/src/deadline.ts`'s `createDeadline` hands every wait on the store and every read of
  the activity log a `fetch` that ends at the call's budget, what the host says is left less
  `shared/src/calls.ts`'s `BUDGET_MARGIN_MS` (2 seconds), or the function's limit less it where no
  host says (a listener). A call that meets two slow reads ends as the BFF's own 503 with its line,
  before the host stops the function; a wait that begins after the budget is spent fails at once,
  without sending. The activity entry's write of a change already saved stays outside the budget,
  and a call sealed inside another keeps the outer's. On a listener the budget is the same, so a
  laptop or a walk gives the same 503 where the store hangs.
- *Hazard no gate catches:* a write whose **answer** was lost is indistinguishable from a write
  that never landed. Only a route that re-reads can tell, and that is per route
  ([the identity compare](#a-record-that-already-holds-what-was-asked-counts-as-our-own-write)).

## Six wrong passwords make a name wait, and a right one is refused during the wait

`bff/src/records/sign-in-wait.ts`'s `countTry` counts every try at a password before the password is
checked, and `shared/src/signins.ts`'s `waitAfter` says what the count costs: wrong tries one to
five wait nothing, the sixth starts **30 seconds**, each next doubles it, and from the eleventh it is
**15 minutes** (`WAIT_MAX_SECONDS`). Both routes that check a password, the sign-in in `bff/src/routes/sign-in.ts`
(by a code or an email, `accountOf` turning the email into the code) and one's own password in the
same file, count under the one name the sign-in record is kept under, so neither is the way round
the other. The count is one record a name, `tenant.<id>.signin-wait.<HMAC-SHA-256 of the name>`
(`recordKeys.tenant(id).signInWait`), holding the wrong tries and when the wait ends; it survives a
restart and every copy of the function sees it. The key holds a keyed hash because a name nobody
holds is often a password typed into the wrong box: the hash is keyed under a key the BFF derives
from its service key with a purpose of its own (`waitKeyFrom`), and c-storage keeps that service key
only as a SHA-256, so a copy of the store's data cannot be run against a dictionary to give the
mistyped passwords back. Whoever also holds the service key (the box's root-only environment file)
can, so the keyed hash protects a copy of the store, not the box itself. A right password removes the record (`clearWait`).

- *The surprise for a caller:* **a right password is refused while the name waits.** The try is
  answered **429** `{ error: 'Wait', waitSeconds }` before the password is read, so the person who
  typed it right sees what a guesser sees. A try during a wait is no wrong try and does not
  lengthen it. The wait ends by itself only if nobody tries again: a guesser who sends one wrong try
  as each wait ends starts it again, and nothing but a right password clears it (see the price
  line). The sixth wrong try itself is also a 429, the first five
  wrong stay a 401 at the sign-in and a 403 on one's own password. A new password given by the root
  or the operator does not clear a wait.
- *Rejected:* a count per company, which lets one guesser shut a whole company out; a count per
  address, which the back end cannot read (Fastify is built with no `trustProxy`) and which one
  office often shares; a count in memory, which a restart and a second copy of the function would
  not share.
- *Price of the choice:* anyone who knows a name can make that person wait by typing six wrong
  passwords, and no password of the person's own gets past it. Each wait lasts up to 15 minutes, but
  a guesser who sends one wrong try as each wait ends starts the next, four requests an hour, and
  holds the name out for as long as they keep going; the person's window to get in first is a few
  milliseconds. Nothing clears it: a new password given by the root or the operator does not, and
  only the company's delete does. The root's name is `root` in every company, and staff codes are
  numbered under a prefix, so one guesser who knows the pattern can hold out every name in a company
  (the harm a count per company was rejected for). Someone signed in already keeps their session
  but cannot change their password during a wait. The remedy is the human's open choice (open item
  319). A name
  nobody holds is counted and waits like a real one, so the wait says nothing about who exists, and
  the sign-in's one answer for every refusal (the section above) stays true. There is no decay with
  time: only a right password clears a count.
- *Hazard no gate catches:* **a guess over many invented names leaves one small record a name**,
  which nothing but the company's delete sweeps, at most as many a second as the door's throttle
  lets through (open item 256). *Trigger:* the watch reading a box's free disk, or a company's wait
  records passing ten thousand.
- *How the count is written:* a try writes before it checks, over the record's tag, and reads again
  on a moved one, `ATTEMPTS` times, then a 503 with no password checked, as `rewriteSignIn` does.

## A write over a moved record is tried three times

`shared/src/c-storage.ts`'s `ATTEMPTS` is **3**: the one bound every retry loop in
this package reads. The loop is always the same shape — read the record for its tag, write over
that version, and on `moved` read again — and after three tries the save fails, mostly as a **503**
(an email's claim too, `bff/src/records/sign-ins.ts`'s `claimEmail`); a session's renewal in `bff/src/calling/sessions.ts`'s `createSessions` gives up
silently and answers the session as it was. The loops are found by `attempt < ATTEMPTS` across
`bff/src`; one loop has a bound of its own, `bff/src/records/config.ts`'s `readConfig`, which reads the settings
`MOVE_READS` (3) times.

- *Rejected:* a bound per call site. `pnpm counts` tracks this as a counted decision, but watches
  four named files only (`records/staff-records`, `records/operators`, `routes/orders`,
  `calling/sessions`, in `scripts/src/counts.ts`'s `RULES`) and finds only a local `const ATTEMPTS`,
  never a bound under another name.
- *Price of the choice:* three is enough for two writers and not for a burst. A numbered staff code
  under contention fails 503 rather than waiting, because the number must be raised in its own
  record before it is claimed: a number lost to a refused claim is never given again, so the codes
  have gaps.
- *Hazard for a caller:* a 503 from a write means "try again", not "the store is down". The two are
  the same status.

## An add that sends an id is the page's own nonce

A new customer, product, person or order may carry an `id` the page made as its form opened (the add's
request schemas). The id is looked for in that company's own list of that kind, after the right to add
was asked: found, nothing is written, drawn or entered in the activity log, and the answer is the record
as it stands where it holds every value this press sent, else a 409 that carries it (`audit.ts`'s
`pressedAgain`; the compared values are `customerAddedAs`, `productAddedAs`, `personAddedAs` and
`orderAddedAs` in `shared`). A code another record holds stays a 409 with no record. An order's number and
day are kept with its id in the numbering record (`given`, the last 100, written in the same write that
draws the number), so a press repeated on another day finds its order, and one whose first press drew a
number and died takes that number and that day. A person's sign-in claimed under this very id is the add's
own earlier press and is shared; the password is answered only by the press that made the sign-in and
wrote the person. With no id the server makes it, as before.

- *Price:* an id looked for in a list the add already reads costs nothing more; the order's start check reads
  the numbering record once.
- *Not covered:* an order pressed again on another day after 100 other orders.

## A record that already holds what was asked counts as our own write

The fullest recovery is the customer and product save in `bff/src/routes/lists.ts`: read the record
for its version, write over it, and on either a lost answer or a `moved` outcome **re-read once** —
a record that already holds exactly what was asked is our own write having landed, and counts as
saved; anything else is a genuine conflict, answered **409** with the record as it now stands. The
version is never skipped, which is this repository's standing rule: recover, never bypass, a
concurrency token.

- *The condition the whole compare rests on, and it is written in the code beside it:* it holds only
  while a record has no mutable field other than the ones being written. The saved value spreads
  the record read now — perhaps after another writer — and overwrites every other field with the
  body's, so only the id and the code come from the read. **The day a `changeCode`, an `archived`
  flag or an order's status joins a record saved this way, another writer's record could pass as our
  own save.** Read that comment before copying the pattern.
- *Hazard no gate catches:* this is a property of a record's shape, not of a branch. Every branch of
  the compare is covered at 100 %, and adding a field to the record breaks the claim without
  touching a line of this route. *Trigger:* each field added to a record saved this way.

## Each write path recovers in its own way, and there is no shared helper

Each write path keeps the token and recovers its own way; these are the shapes to read before copying
one. The list save re-reads once and answers 409 with the record as it is. The order save
(`bff/src/routes/orders.ts`, the draft's save) re-reads on a lost answer and counts it as saved only
if the record stored is deep-equal to the whole one it built, state included, which is the safe form
of the identity compare and carries none of the list save's shape hazard; it answers 409 at once on a
`moved`, as do the list's delete for good and the order's confirm and cancel.
`bff/src/routes/reconciliations.ts` claims the key with `If-None-Match` and, if the write throws,
re-reads to tell its own landed write from another close already there; the staff setup's save
answers 409 at once on a `moved`; and the lists kept whole (the staff, the customers, the products:
`bff/src/records/whole.ts`'s `change`), the sign-in wait and the sessions retry `ATTEMPTS` times, then fail 503. **Read the route you are changing rather than assume the
list save's shape.**

- *Rejected:* one shared recovery helper. The paths differ in what a conflict *means* to the person
  looking at the screen, not in mechanism, and a helper would have to take the meaning as a
  parameter.
- *Hazard no gate catches:* a new write path written without any recovery passes every test, since
  a `moved` outcome needs two writers to produce. *Trigger:* each new write path.

## The tenant prefix is this package's alone, and the store does not enforce it

A company is a tenant. Its records sit under its minted id and its human-readable code reaches that
id through one index record; the layout has one home, `shared/src/records.ts`'s `recordKeys`, so no
other file builds a key. **c-storage has no concept of a tenant at all** — its one isolation unit is
the *service*, and this BFF is a single service holding every company. Tenant separation is a
string prefix built here, and c-storage would serve one company's key to another company's request
if this package built the wrong key. **This package now checks that prefix itself, once, before a key
leaves it.**

- *This is the design, not a slip* ([what is never there](../architecture.md#what-is-never-there)).
- *What stops a breach:* `bff/src/records/records.ts`'s `tenantStorage` makes one company's client
  over the storage client. Each of its record calls (five: get, list, tags, put, remove) first
  checks that its key, each name it asks a tag of, or its list's prefix, starts with the company's own prefix (`recordKeys.tenant(id).all`, the trailing dot
  included, so an id that begins another's cannot pass); a key that does not is a fault of this
  package, thrown before anything is sent and answered 500 with no key in the message.
  `resolveTenant` in `bff/src/app.ts` makes that client once a call, from the company the code's
  index names, and puts it on the request as `request.storage`. The company's route modules (`lists`,
  `orders`, `reconciliations`, `staff` and the rest) are handed no whole
  client, the sessions and the helpers take a `RecordStore`, and the client's `tenantId` field is its brand: handing the whole client where a
  company's is typed is a type error. The guard has its own test (`bff/src/records/records.test.ts`),
  and isolation is still tested at the route level (`bff/src/tenants.route.test.ts`,
  `bff/src/routes/cross-tenant.route.test.ts`, and "reaches one client only" in
  `bff/src/routes/clients-delete.route.test.ts` and
  `bff/src/routes/operator-root-password.route.test.ts`).
- *What still does not stop one:* `buildApp` in `bff/src/app.ts` holds the whole client, and for the
  move every box's, and hands the whole client to the operator's eleven route files
  (`registerOperatorAuth`, `registerRootPasswordRoutes`, `registerStaffSwitchesRoutes`,
  `registerSignInMethodsRoutes`, `registerSettingsShownRoutes`, `registerClientSettingsRoutes`,
  `registerClientStaffSetupRoutes`, `registerDeleteClientRoutes`, `registerMoveClientRoutes`,
  `registerOperatorTeamRoutes` and `registerSignUpRoutes`); it also uses it itself for the code's
  index and the boxes' status reads. A handler written in any of them could reach another company's
  keys, and nothing but review would say so. A client made for the wrong company
  passes every key of that company: the guard checks a key against the company its client was made
  for, never that this is the company the caller's code names, and only `resolveTenant` in
  `bff/src/app.ts` decides that, held by the route tests above. The terminal scripts reach a company's records through
  `tenantStorage` over the home box, and refuse a company whose line names another box (open item 246, closed;
  the seed's side, item 271).
- *Price of the choice:* one SQLite file holds every company's records, so one company's write rate
  is every company's ceiling ([c-storage's memo](../../services/c-storage/docs/memo/c-storage.md#one-writer-at-a-time)). In the pooled
  shape, built in the back end, that narrows to the companies on the same box.

## No customer, product, person, order or settings record says who changed it

The identity is resolved and then consumed: the guard's steps find who is calling and hand it to the
handler (`bff/src/guard.ts`'s `whoOf`), and the shared `can` asks one boolean of it. There is no `request.user` anywhere in
`bff/src`. So **no customer, product, person, order or settings record carries an actor** — not
the customer and product records, which are the highest-value history there is. The records that do
keep one are few and each names its own: a closed day's `closedBy`
(`shared/src/reconciliations.ts`'s `reconciliationSchema`), and the operator's records, a deletion's
`by`, a roster operator's `addedBy` and a link's `madeBy` (`shared/src/records.ts`). The actor of
every change goes to the activity log's entry, which each declaring route names itself
(`bff/src/audit.ts`'s `declare`).

- *The record carries no history; the activity log does.* Every route that changes a client's data
  declares an entry the back end sends to the audit service before it replies, with the actor and the
  record before and after ([the activity log](../activity-log.md)); a failed entry is logged (`bff/src/audit.ts`'s `LOST_ENTRY_MESSAGES`, "audit
  entry lost", also when no answer comes within `shared/src/activity.ts`'s `AUDIT_TIMEOUT_MS`) and never
  refuses the change. The back end does not retry or queue it, so a lost entry is a gap in the log, and the back end's own log is the one place that says so.
  Whether they are written on fjord is in [`products.md`](../products.md).
- *Price of the choice:* a record restored from a backup cannot be told from one a person saved, and
  a wrong value in a record has no history to read it out of.

## The operator's door resolves no company and reads no permission

The operator's routes are guarded by `operatorOnly`, which resolves no company: the
operator's own records sit under their own keys rather than under any tenant's.
`bff/src/calling/operator-sessions.ts`'s `operatorSignedIn`, asked by the guard before the body is read, is the only check, and there is **no
permission model on that side at all** — whoever holds an operator handle may do everything the
console offers. Sensitive acts ask for a fresh passkey touch rather than trusting the session, which
is the one gradation there is.

- *Held by:* `bff/src/routes/operator.route.test.ts` and `bff/src/routes/operator-team.route.test.ts`.
- *Rejected:* permissions for operators. There are a handful of them and they are the people who run
  credo; a catalogue for them would be a second permission system with no second set of roles to
  justify it. *Trigger to revisit:* the first operator who should not be able to delete a client.
- *Hazard for a caller:* the services status is the one route that answers from c-storage's
  `/health` rather than from a record, under a three-second bound, with `cache-control: no-store`.
  A 503 from it is the store, not the console.

## A company's person signs in by a passkey of their own, checked at the company's own address

A person's passkeys are one record under their id (the company's own id for the root), kept in
the company's box beside the sign-in record and never on it, since each write of the sign-in
record ends the person's other sessions while each passkey sign-in moves a counter.
`bff/src/routes/own-passkeys.ts` holds the routes: the sign-in's options and answer, the add's options and answer, one's own list, the rename of one (which ends no session) and the removal of one, and `bff/src/routes/staff.ts` the root's count and removal of all of a person's. The ceremony is checked against the company's
own address, made from `APP_ORIGIN` and the code the call names (`clientAddress`), never from the
request's host: a browser refuses a ceremony for another name, and on fjord the operators' address
is `operator.<Domain>` while a company's is `<code>.<Domain>`. The sign-in answers one 401 for every
refusal (passkeys off, a spent or foreign challenge, a person who left, a passkey not held, an
answer the library refuses). The counter, the last use and the challenge's spend go in one write
over the record's tag; a moved tag reads again, so the same answer sent twice signs in once. The
add's options take the current password of who holds one, whatever opened the session, and the token they mint is the add's proof; who holds none needs a session issued in the last ten minutes at both, else a 403, and a session that replaces one by its holder's own act keeps its first issue time. A removal, one's own or the root's, writes the passkeys first and then ends the person's other sessions, since a session does not know which passkey made it; the removing device keeps the session that replaces its own, and the root's stands.

- *Held by:* `bff/src/routes/passkey-sign-in.route.test.ts` and `bff/src/routes/passkeys-kept.route.test.ts`.
- *Rejected:* one relying party for every company. Item 291's fix needs the same address.

## A company's picture is the one public reply that is not JSON

`GET /api/pictures/<code>/<kind>` answers a stored upload's bytes, so it is the one reply of this package
that is neither JSON nor behind a sign-in: the card shows the logo before anyone signs in, and an `img`
sends no header, so the address names the company and nothing else. It still passes the front door's key and
reads only the company that code names; a code or kind that is no code or kind is a 404, as an unknown one
is. Since an SVG opened at the app's own address would run its scripts there, the reply carries
`X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; style-src
'unsafe-inline'; sandbox`, and its cache is `public, max-age=31536000, immutable` only where `?v=` is the
record's tag (CloudFront caches no `/api/*`, so the browser does), else `no-cache`. On Lambda the adapter
sends a body as text unless its type is listed binary, which would break every picture on fjord and in no
local check: `createLambdaHandler` passes `enforceBase64` for `image/…`, and `lambda.test.ts` reads the
adapter's own rule. *Price of the choice:* a save of a picture for a company with no settings stores it, then
answers 404.

## A read of the settings may write once

A company made before the pictures stored its logo inside its settings. `bff/src/records/config.ts`'s `readConfig`, under the boot, the
save and the conflict, moves it: the logo is written as the company's `logo` picture create-only (one already
there, a newer upload or a move beside it, is kept), then the settings are rewritten without the field on the tag
read, and a moved tag is read again, three times at most before a 503. An interruption between the two writes
leaves the inline logo and the next read finishes it; no activity entry is written, as no one changed
anything. *Price of the choice:* a GET that writes, once a company, in return for no script to run on fjord.

## A company's phone-app description is public, and its icon is drawn in code

`GET /api/manifest/<code>` answers the company's name, colour, description and default language to
anyone naming the code, with no sign-in and no company header, as the settings' GET already does
(`bff/src/routes/manifest.ts`, built by `manifestOf` in `shared/src/icons.ts`). A company with no
tab or phone-app icon stored gets one drawn as pixels by `shared`'s letter table and PNG writer
(`drawIcon`, `pngOf`), since an iPhone takes a PNG and not an SVG; the BFF passes zlib's deflate, the
fake a stored one, so both draw the same pixels. Each icon is a picture record with the other pictures:
the phone-app icon holds its 512 and its 192 (`small`) in one record, and the settings' reply names
the drawn icon at the settings' version with the picture version `''`.

- _The surprise:_ **a drawn icon's address changes with the settings, not with a record**, so a new
  colour or name is a new address. A save over a drawn icon sends version null, never the `''`.
- _Held by:_ `bff/src/routes/manifest.route.test.ts`, `bff/src/routes/pictures.route.test.ts`,
  `shared/src/icons.test.ts`.
- _Rejected:_ an SVG stand-in, which an iPhone does not take; an image library in the BFF.

## A company signs itself up through one public route, and waits as one bounded record

`POST /api/sign-up` takes no session and no company header, so anyone can call it. It makes no
company: it writes one record under the requested code, beside the client index
(`bff/src/records/sign-ups.ts`), holding the company's name, the contact's name and phone and the time
it was sent: the requester chooses no password and the route writes no secret. Its limits: at most
`SIGN_UPS_WAITING_MAX` (20) requests wait, past which a 503 writes nothing; every field is bounded by its
schema; a code kept, taken, being deleted or already waiting is a 409. The route is exempt from the
audit, since it names no company, and logs one fixed line with nothing of the request. The operator's three
routes list the waiting requests, approve one (`createClientFromSignUp` makes the company and its root with a
first password made by the app's rule, answers it once beside the company's link, stores only its hash, and
then removes the request) and refuse one. The bound is a
hard ceiling, not a throttle: a flood fills 20 requests and is then refused until an operator
refuses them, and the stage's throttle bounds the rate.

- *Held by:* `bff/src/routes/sign-up.route.test.ts` and `bff/src/routes/sign-up-approval.route.test.ts`.
- *Hazard for a caller:* the count and the write are not one step, so a burst may pass 20 by the
  requests in flight.
- *Rejected:* a mail to the requester, since the new app sends none.

## On every deployed environment every call is one sealed `POST`, and a plain call is refused

`BODY_ENCODING` is `on` or `off`. A listener (a laptop, a test, a walk) reads it from its environment and
defaults to `off` (`bff/src/env.ts`'s `encodingShape`); the Lambda refuses to start without it named
(`readLambdaEnv`), so a deploy cannot go plain by omission. `ops/` writes it from `ops/lib.sh`'s
`body_encoding_of`: `on` for every deployed environment, fjord included, unless `BODY_ENCODING=on|off` is
named in the deploy's own environment, which wins (one deploy may name `off` to read calls in devtools). `POST /api/request`
([`bff/src/routes/tunnel.ts`](../../bff/src/routes/tunnel.ts)) takes a body sealed by
[`shared/src/tunnel.ts`](../../shared/src/tunnel.ts): 16 random bytes, then the call (its method, a path under
`/api/`, the three call headers, the page's forms header if it has one, and its JSON) and a check, XORed with the SHA-256 of a seed and those bytes. It
checks the envelope (a nested tunnel, an absolute address, an unknown method or a header beyond those four is a 400, as is a
body that does not open), makes the call inside the same app with `app.inject()` (so the door, the tenant and the
audit all run, and the log names the real method and path) and answers 200 with the call's own status, type and
text sealed. It answers whatever the setting. When `on`, any other `/api/` call is a 406 from the plain-call gate (`bff/src/routes/tunnel.ts`'s `makeTunnel`),
the second of each route's guard steps after the company and before the person, so the
door's 403 still comes first; the tunnel's own inner call carries a mark minted per process, and the company's
pictures and the phone-app manifest (`PLAIN_ROUTES`: an `img` tag and the browser cannot seal) stay plain.

- *The surprise:* **the scramble keeps a body out of devtools, a proxy's log and a glance, and nothing from
  anyone who reads the bundle: its seed ships in the page.** It is a deterrent, not secrecy.
- *Held by:* `bff/src/routes/tunnel.route.test.ts`, `bff/src/server.test.ts` (the setting, the door before the 406),
  `bff/src/lambda.test.ts` (the sealed answer leaves as base64), `shared/src/tunnel.test.ts`.
- *Not covered:* a tab left open across the deploy that turns it on meets the 406 until it is reloaded;
  the largest answer once base64'd against the Lambda's 6 MB.

## A person's delete keeps the record and hides it, and every call on them is a 404

A person's delete (`bff/src/routes/staff.ts`'s `registerStaffChanges`) is the root's alone. The body (a version) is
read first, then one write over that version sets the person off and `extra.isDeleted`
(`bff/src/records/staff-list.ts`'s `deletePerson`; the key is `shared/src/fields.ts`'s
`DELETED_KEY`, the one key of a person's `extra` the BFF owns, see [extra](extra.md#the-rules)), the
person's sessions end, and the answer says how the write moved the staff's list. The record, its history, its code and its email stay,
so a new person with the same code or email is a 409. `shared/src/staff.ts`'s `isDeleted` then
hides the person: `bff/src/records/staff-list.ts`'s `staffPeople` leaves them out of the
copy, and every act on them answers 404.

- *The surprise for a caller:* a delete's or a save's 404 carries `details: 'deleted'`
  (`shared/src/wire.ts`'s `RECORD_DELETED`), for a person deleted before and for an id never there
  alike, and the app reads a delete's as the end it wanted.
- *Price of the choice:* nothing is erased, so a deleted person's code and email are never free
  again, and the record stays in the store.

## A copy answers "no change" for the version held, and a deploy sends every copy whole once

`bff/src/routes/copies.ts`'s `registerCopy` serves `GET /api/copies/<kind>` (`shared/src/wire.ts`'s
`copyRoute`) for `staff`, `customers` and `products`: the call is signed in, a version that is no
version is a 400, and a version equal to the one the records stand at now is answered
`{ changed: false }` without the data being read. No right is asked: each list is one record
(`bff/src/records/whole.ts`), and every person of the company is sent the same records; the app draws what
each may see (`ui/src/sees.ts`), and what a right keeps from a person is taken off on the way out
(`bff/src/app.ts`): prices, and the colleagues' personal items (`shared/src/personal.ts`), each under a
version that says so. The customers' and the products' are sent as they are stored, and their
version is the record's tag (`versionOfList`). The staff's is put together, from their list, the sign-ins
(who can sign in) and the setup's three records, so its version is those five tags side by side, the
list's first, then the BFF's build (`bff/src/records/copies.ts`'s `copyNow`). The UI's side is in
[the caching memo](divergence-and-caching.md#3-server-data-and-client-state).

- *The surprise for a caller:* the build is in the staff's version, so **every deploy sends the staff's
  copy whole once**, and a permission is in the setup or in the person, so a change of one sends that copy
  again to everybody.
- *Hazard no gate catches:* the tags are read before the records, so a write that lands during the read
  is sent at the next check, never lost; reading them after would hide it.

## A department's colour slot is the server's, set at the save

`bff/src/records/staff-setup.ts`'s `saveSetup` gives each department one of nine colour slots
(`shared/src/staff.ts`'s `COLOUR_SLOTS`) through `shared/src/staff.ts`'s `savedColourSlots`: a
department the save names by its id keeps the slot it has stored, a new one takes the slot its name
hashes to (`colourSlotOfName`), stepped to the next free one, and a slot in the request is ignored. A
position holds none and the save drops one sent. The UI draws the slot as the company's `--credo-dept-<slot>`
colour and never works one out: `shared/src/staff.ts`'s `departmentSchema` says a department always has
its slot.

- *The surprise for a caller:* **a department's colour does not follow its name or its place in the
  list.** A rename keeps it, and a removal frees its slot for the next new department. Two departments
  share a slot only where a company has more than nine.
- *Held by:* `bff/src/routes/staff-setup.route.test.ts` (the save, the rename, the slot sent, the position).

## Where the rest is

- What belongs in this package and the file to copy: [`bff/CLAUDE.md`](../../bff/CLAUDE.md).
- What the package is **for**, in one paragraph:
  [`architecture.md`](../architecture.md#what-each-part-is-for).
- The other half of the same wire: [the UI's memo](ui.md).
- The store's own promises: [c-storage's memo](../../services/c-storage/docs/memo/c-storage.md).

## What this memo did not read

The 2026-12-10 read of this memo against the code opened `bff/src/app.ts`, `server.ts`, `errors.ts`,
`bff/src/calling/sessions.ts`, `bff/src/deadline.ts`, `bff/src/records/records.ts`, `bff/src/records/staff-records.ts`,
`bff/src/records/copies.ts`, `bff/src/records/sign-in-wait.ts`, `bff/src/routes/staff.ts`, `bff/src/routes/lists.ts`, `bff/src/routes/orders.ts`
(the save) and `shared/src/c-storage.ts`, `permissions.ts` and `records.ts`. Not read beyond the line a
claim names: the other routes of `orders.ts`, `operator-auth.ts`, `reconciliations.ts`, `client-move.ts`,
`clients-delete.ts`, `client-settings.ts`, `delivery-photo.ts`, `bff/src/records/operators.ts`, `passkeys.ts`,
`company-copy.ts` and `clients.ts`, and every test file beyond its `describe` lines; the 403 list was
not traced route by route again.
