# c-storage

> **Decided** 2026-10-27: the machine's decisions on the service as built, written at the human's
> request for one memo for it, so each section below holds one decision or one hazard in place of
> a memo each. Arguments kept from the old service's memos where they still hold. **Amended**
> 2026-11-18, from the knowledge proposal: the store decision's argument, SQLite over DynamoDB;
> 2026-12-06, from the memo review of the code; 2026-12-13, the tag is a token kept beside the record,
> no longer a hash of it, by the human's word on versions ("hash should be like old code: a timestamp
> plus random letters").

## At a glance

**c-storage keeps the records of the tenants the BFF sends it in one SQLite file, and answers only
the callers that hold the stack's keys, the BFF first.** Which tenants sit on a box is the operator's choice, one
box may hold every tenant of an environment
([what is built](../../../../docs/architecture-detail.md#pooled-on-boxes-in-the-same-one-stack-what-is-built-and-what-is-not)). The routing needs
no change here, since the service reads nothing per tenant
(`services/c-storage/internal/config/config.go`'s `Load`); the pooled shape's one need of it, the
free disk for the operator's choice of box, is read through its status answer (`freeBytes`, beside the system disk's `systemFreeBytes`, in
`services/c-storage/internal/server/handlers.go`'s `func (s *Server) status(`), which its health answer cannot
carry (`services/c-storage/internal/server/server.go`'s `healthBody`, two fields and no more);
its disk used is not read. Every request passes these checks:

```mermaid
flowchart TD
  bff["the BFF"] --> health{"a health check?"}
  health -- "yes" --> ok["OK<br/>the one answer without a key"]
  health -- "no" --> shared{"the shared key,<br/>exactly?"}
  shared -- "yes" --> route{"which route?"}
  route -- "a record, or tags" --> own{"the key of the<br/>record's service?"}
  route -- "the status" --> status["free disk and last write"]
  route -- "add or rekey a service" --> admin{"the admin key?"}
  own -- "yes: a read" --> db[("one SQLite file<br/>its version checked at start")]
  own -- "yes: a save or delete" --> turn["one at a time:<br/>is the record as it was read?"]
  turn -- "yes" --> db
  admin -- "yes" --> db
  shared -- "no: 401, whatever the path" --> refused["refused"]
  route -- "none: 404" --> refused
  own -- "no: 403" --> refused
  admin -- "no: 401" --> refused
  turn -- "no: 412" --> refused
```

Drawn from [`server.go`](../../internal/server/server.go),
[`auth.go`](../../internal/auth/auth.go),
[`store.go`](../../internal/store/store.go) and
[`open.go`](../../internal/sqlitedb/open.go).

| It promises | Protects against | Why |
| --- | --- | --- |
| Every path but the health check needs the shared key | a stranger learning which paths exist | [the gate](#the-internal-key-gates-every-path) |
| No record is public | the shared key alone reading a record | [public](#no-record-is-public) |
| Keys match exactly; a service's key is stored only as a hash | a nearly right key; a copied file giving a key away | [keys](#keys-are-compared-exactly-and-stored-hashed) |
| A save over a record changed since it was read is refused, 412 | one person's save erasing another's | [412](#a-write-on-a-moved-record-is-refused) |
| Every write gives its record a new tag, and answers it; no tag is worked out from the data | a large record read and hashed at each read and each save | [412](#a-write-on-a-moved-record-is-refused) |
| A list answers one prefix, a page of at most 1,000 records or about 4 MiB, says when there are more, and the next page starts after a key | a short list taken for the whole | [the list](#a-list-reads-one-prefix) |
| A list's tag moves with every write one segment under it, and answers `""` before any | a copy kept as whole after its list changed | [the tag](#a-lists-tag-moves-with-every-write-one-segment-under-it) |
| One call reads the tags of up to 64 records and lists, and no record | a call for each copy a device holds, or a list read to learn that nothing changed | [many tags](#many-tags-are-read-in-one-call) |
| A body over 10 MiB is 413, every refusal is `{error, details?}`, a store failure is a generic 500 | a caller reading a cause out of a refusal | [the replies](#every-reply-has-one-shape-and-a-body-has-a-cap) |
| One save at a time | two saves at once losing one | [one writer](#one-writer-at-a-time) |
| The file's version is checked at start | running on a file it cannot read | [the schema](#the-schema-version-is-checked-at-open) |
| It listens on one address: loopback, or the box's private address when told | every interface answering, so a firewall is the only wall | [the listener](#the-listener-binds-one-address) |
| ridge answers no public URL, for now | a stranger or a flood reaching it; it is reached by the BFF on the private address, and through a tunnel from the operator's Mac and the deploy job | [no public URL](#no-public-url-for-now) |

**No test catches** a save that does not name what it read, which still overwrites, or a copy
taken by hand mid-write ([412](#a-write-on-a-moved-record-is-refused),
[the second copy](#a-second-copy-follows-the-file-within-a-second)).

## The store is SQLite, not DynamoDB

The human decided it on 2026-11-11, closing the final architecture's discussion: "Let go with
SQLite, event in the worst case, one box per client still acceptable, while dynamoDB have cost
explosion risk and very hard to rollback". The argument was written only in the orchestrator's day
record, the archive of that day's status on the orchestrator branch; this is its home on
`main`.

- *Rejected:* DynamoDB. *Its price:* billing by the request, so its risk is runaway use, a loop or a
  retry that runs the bill up with no ceiling; at the stated load its base price was low, so the base
  was never the reason. And leaving it is very hard: every record moves out of a store with another
  model, where SQLite's records are one file this service already copies
  ([the second copy](#a-second-copy-follows-the-file-within-a-second)).
- *Price of the choice:* one writer at a time on each file ([below](#one-writer-at-a-time)), so a
  box's write rate is the ceiling, and growth is more boxes rather than a bigger store.
- **"One box per client still acceptable" is the human's worst case, not a chosen shape.** It says
  how far the choice may fall and still stand. The shape is a separate decision of the human's, the
  pooled one ([at a glance](#at-a-glance)).

## The internal key gates every path

`x-internal-access-key` wraps the whole mux, its 404 fallback included, and only `GET /health`
answers before it. Without the key a real path and an unknown one answer alike, 401, and no path
ever answers 405 (`TestUnknownPathsRevealNothingWithoutTheInternalKey`,
`TestThisServiceNeverAnswers405`).

- *Rejected:* a key check on each route, with net/http's own 404 and 405 around them. An unknown
  path then answers 404 beside a real one's 401, and a wrong verb 405: a caller with no key maps
  the surface. *Price of the choice:* a wrong verb on a real route reads as 404 even with every
  key, so a caller's mistaken method looks like a missing route.
- *Rejected:* one internal key per caller. Every caller is ours and holds the stack's own keys (the BFF, the
  operator's terminal and the deploy's release and check, both through the tunnel, and on the local stack its
  scripts), and a key per caller adds a table and a
  rotation for no boundary each service's access key does not already draw. *Trigger to revisit:*
  a caller that must be cut off without rotating the others' key.
- *Hazard no gate catches:* a route put on the mux directly, not through `s.handle`, is missing
  from the list `TestEveryRegisteredRouteIsListed` reads, so every gate test that walks
  `everyRoute` passes without it. It still sits behind the internal key, but nothing checks which
  key it needs past that. *Trigger:* each new route.

## No record is public

Every record route needs `x-access-key`, the key of the service named in its path. A missing key,
a wrong one and an unknown service answer alike, 403, so the gate never says which services exist
(`TestEveryRecordRouteRefusesAMissingOrWrongAccessKeyOrAnUnknownService`).

- *Rejected:* a record readable with the internal key alone. That key is the stack's, held by
  every caller, so a public record is open to all of them and to anyone who learns that one key. A
  public read is a new decision with its own route, never a flag on a record.
- *Price of the choice:* a BFF configured with the wrong service code gets the same 403 as one
  with the wrong key; the answer does not say which to fix.

## Keys are compared exactly and stored hashed

Every key is compared whole, in constant time (`TestRequireAcceptsOnlyTheExactKey`). A service's
access key is stored as its SHA-256 (`TestAccessKeysAreStoredHashed`), so a copy of the file, a
backup included, holds no service key. The internal and super-admin keys are not in the file at all: they sit in the process's environment.

- *Rejected:* comparing a short digest of the key. A digest one byte wide lets one random key in
  256 through, and the internal key is the only gate before every route. The exact compare costs
  nothing: every caller holds the whole key.
- *Rejected:* a slow password hash, such as the scrypt the app frame gives passwords. Every record
  request checks its service's key, so a slow hash would spend the small box's CPU and memory on
  the gate, request after request. A slow hash only slows guessing, and guessing a long random key
  fails at any speed. *Price of the choice:* that holds only while each access key is long and
  random. Registering takes any non-empty key, so no gate refuses a short one, which a copy of the
  file would then give up to guessing. *Trigger to revisit:* the first access key a person
  chooses.
- *The promise:* a lost or leaked service key is replaced, not worked around. `POST
  /api/services/rekey`, behind the super-admin key, replaces a registered service's key hash: the
  old key is refused from the answer on, the records stay, an unknown code answers 404
  (`TestARekeyReplacesTheKeyAndKeepsTheRecords`). Registering a code a second time still answers
  409 and keeps the first key (`TestRegisteringACodeTwiceIsAConflict`), and a caller that reads the
  409 as "registered" learns that the code exists, not that its key is the one stored; a mismatch
  first shows as every record call answering 403, and the way out is the rekey. A key cannot be read
  back, and a rekey is the only way it changes.

## A write on a moved record is refused

A record's tag is a ulid the service makes anew at every write of it and keeps in a column beside the
data (`newTag` in `services/c-storage/internal/store/store.go`); the write answers it, and every read,
list and read of tags gives the same one until the next write
(`TestAPutReturnsTheTagAReadGivesAndEachWriteItsOwn`). A push or a remove may
name it in `If-Match`, or name no record with `If-None-Match: *`; where the record is not as
named, the write answers 412 and changes nothing, checked inside the write's own transaction
(`TestAWriteNamingAMovedRecordIsRefused`, `TestOfWritesNamingOneTagOneLands`). A precondition the service cannot read, or one sent to
register or rekey, which cannot honour it, answers 400 (`TestNoWriteIgnoresAPrecondition`): ignored, it
would run a guarded write unguarded while its caller believes otherwise.

- *Rejected:* the last write wins. Two people save the same record, and the earlier save is gone
  without a word to either.
- *Rejected, and how it was until 2026-12-13:* the SHA-256 of the stored text as the tag. It needed no
  column, and it read and hashed the whole record at every read and, inside the write lock, at every
  conditional write: 2 MB for a list of ten thousand products kept as one record, where a tag in its
  column is 26 characters.
- *Rejected:* a number raised by each write. A file restored from its copy, or copied to another box,
  would give again a number some caller holds; random text cannot. The ulid's time is read by nobody,
  and two ulids of one millisecond are in no order: a tag is compared with another and nothing more.
- *Price of the choice:* the same data written again has a new tag, so a caller who read the record
  before is told it moved, and a copy kept under the old tag is read again. And a tag says nothing
  between two records or two boxes: the same data has another tag in each, so what compares two boxes
  reads the data (`bff/src/records/company-copy.ts`'s `sameData`).
- *Hazard no gate catches:* the column sits before `data` in
  [`schema.sql`](../../internal/store/schema.sql). SQLite lays a large record over a chain of pages and
  walks it to reach a column past the data, so a `tag` after it, as `ALTER TABLE` would add one, reads the whole
  record to give 26 characters. *Trigger:* each column added to `records`.
- *Hazard no gate catches:* the precondition is optional. A write that names none replaces the
  record whatever it holds, so the guard holds only on the BFF's write paths that send the tag.
  This service cannot tell a careless write from a deliberate overwrite; the BFF's tests must
  (piece 1's row 16, a save over a newer one refused, in
  [the app frame](../../../../docs/plans/2026-10-27-app-frame.md#piece-1s-case-table); the root
  [`CLAUDE.md`](../../../../CLAUDE.md)'s rule to recover, never bypass, a concurrency token).
  *Trigger:* each write path the BFF adds.

## A list reads one prefix

`GET /api/records/{serviceCode}?prefix=…` answers `{records: [{key, data, tag}], more}`: the
service's records whose key starts with the prefix, a literal, in key order, each with the tag a
read of that key gives, a page of at most 1,000 (see below). `more` is true when there are more, so a caller never takes
a short list for the whole (`TestAListHoldsAtMostAThousandAndSaysWhenThereAreMore`). No prefix or
an empty one is a 400, since it would read the whole service (`TestAListNeedsOneNonEmptyPrefix`);
the route sits behind the same two key gates as every record route
(`TestEveryRecordRouteRefusesAMissingOrWrongAccessKeyOrAnUnknownService`). The prefix is a range
over the table's primary key, the key from the prefix up to the prefix with its last character
raised, never a `LIKE`, so `%` and `_` are plain and case counts
(`TestAListHoldsTheRecordsUnderThePrefixInKeyOrder`,
`TestAListHoldsExactlyTheKeysThatStartWithThePrefix`); SQLite plans it as a search of that key,
with no sort and no schema change.

- *Rejected:* a list of keys, then a read of each. A list of 50 people would be 51 calls over
  the tunnel for one page.
- *Rejected:* paging past 1,000 by an offset or a caller's `limit`: a save between pages moves every
  later page, and each caller would size its pages by its own records. A page starts after a key
  instead, below.
- *Rejected:* a list of keys, then a read of each (above); a route writing many records at once.

A page starts after a key. `after`, optional, is the last key of the page before; the page holds the
keys under the prefix greater than it, so a save between pages moves nothing and the next page is the
same request with the last key read (`TestAListAfterAKeyHoldsTheKeysPastItInKeyOrder`). An `after`
outside the prefix is a 400, a cursor of another list (`TestAListAfterOutsideThePrefixIsRefused`);
one that is not one text is a 400 as a prefix is. A list with no `after` answers as before.

A page ends at 1,000 records or about 4 MiB of data (`MaxListBytes`), whichever is first, and holds
at least one record however large: a person's photo is a record of up to 50 KB before its
encoding, so a page of 1,000 would be about 70 MB on a box with a little over 270 MiB free
(`TestAListEndsAtAboutFourMebibytesAndHoldsOneRecordHoweverLarge`). `more` says so, and no caller
sizes its own pages.

## A list's tag moves with every write one segment under it

A list has a tag too, read beside the records' ([below](#many-tags-are-read-in-one-call)). A list is a key up to and
with its last dot (`listOf`, in `services/c-storage/internal/store/store.go`): `t.1.employee.` is the list of
`t.1.employee.a`, never of `t.1.employee.a.b`, whose list is `t.1.employee.a.`, and a key with no dot is in no list.
Each write that changes a row renews the tag of that one list, in the write's own transaction, with a token of its own
made as a record's is (`renewTag`), and a read renews nothing (`TestAWriteRenewsItsListsTagAndAReadDoesNot`,
`TestAListTagMovesWithWritesUnderItsList`, `TestOnlyAChangeUnderTheListMovesItsTag`). A write refused 412, and a removal
of a record that is not there, change no row and move nothing. The tag `""` means that no write under that list has
touched it since the table began, never that the list is empty. The BFF builds its copies' versions on it
(`bff/src/records/copies.ts`'s `copyNow`, which reads the tags of every name a copy is made of in one call).

- *Why random:* a counter would repeat a number a caller already holds once a file is restored or copied; fresh
  random text cannot. *Price of the choice:* a row per list, written inside every write.
- *Hazard no gate catches:* a prefix that is not some key's last-dot list (`t.1.` or `t.1.emp`) never has a tag, so
  it answers `""` for ever while records under it change, and a caller that took that for "unchanged" keeps a stale
  copy as whole. A caller asks for the list that is the immediate parent of the keys it holds, with its closing dot.
  *Trigger:* each new key shape a caller keeps a copy of.

## Many tags are read in one call

`GET /api/tags/{serviceCode}?of=…&of=…` answers `{tags}`, one for each `of` in the order they were named, behind the
same two key gates as a record (`TestOneCallAnswersEveryTagItNames`, `TestTagsAreReadInTheOrderAsked`). A name that ends
with a dot is a list, any other a record's key; `""` is no such record, or a list no write has touched. It names 1 to 64
(`MaxTags`), a 400 otherwise (`TestAReadOfTagsNamesOneToSixtyFour`): what one device holds of a company fits under that. No
record's data is read. The BFF reads its copies' versions so.

- *Rejected:* a route for a list's tag beside one for a record's, as the list's was until 2026-12-13
  (`GET /api/list-tags`, now gone). A device's whole ask names both, and one call answers it.
- *Price of the choice:* the tags are read one after another, not at one moment, since a read in a transaction takes the
  write lock ([one writer](#one-writer-at-a-time)). A caller reads the tags before the data, so a write between the two
  is seen at its next ask.
- *Hazard no gate catches:* a record whose own key ends with a dot is written and read like any other, but its tag is
  not given here: the name reads as a list's. No key of the BFF's ends so. *Trigger:* each new key shape.

## Every reply has one shape, and a body has a cap

`MaxBody` (`services/c-storage/internal/httpx/httpx.go`) caps every request body at 10 MiB: past it the answer is 413
`{error: "Request body too large"}`, and `Decode` refuses a body with bytes after its one JSON value, 400
(`TestAMalformedOrOversizedBodyIsRefused`). Every refusal is `{error, details?}` (`ErrorBody`); a store failure is a
generic 500 whose cause is only logged (`TestAStoreFailureIsAGeneric500`). Every request and its reply, the success
bodies included, is in [the Bruno collection](../../bruno/), its `services/c-storage/bruno/02-records/folder.yml` the overview of the records'.

- *Price of the choice:* a caller never reads the cause of a 500 from its body, so a 500 is read in the service's log.

## One writer at a time

Every transaction begins IMMEDIATE (`_txlock=immediate`): it takes SQLite's write lock at BEGIN,
before its first read, and a second writer waits there for up to `busy_timeout`'s 5 s, while WAL
lets plain reads go on. The tag check and the write are one transaction, so of writers that all
read a record as absent, exactly one lands (`TestOfWritesNamingNoRecordOneLands`,
`TestEveryTransactionTakesTheWriteLockAtBegin`).

- *Rejected:* the check and the write as two statements outside a transaction. Two writers both
  pass the check, and the later write lands over the earlier one without a word.
- *Rejected:* SQLite's default, a deferred BEGIN, which takes the write lock only at the first
  write. Two writers both read, then the second fails busy at its write, since what it read is
  already stale and waiting cannot cure that: a 500 for a write that should have waited its turn,
  or answered 412.
- *Price of the choice:* every write in a client waits behind the one before, so the one file is
  the client's ceiling, as [the architecture](../../../../docs/plans/2026-10-27-architecture.md#what-it-costs)
  says, and a write that waits past 5 s answers 500. At under 1,000 writes a working hour, that is
  far off. *Trigger to revisit:* SQLite's busy error as the logged cause of a 500.
- *Hazard no gate catches:* the IMMEDIATE setting is the whole pool's, so a read wrapped in a
  transaction, for one consistent view across two queries, takes the write lock too and queues
  behind every write. No read uses one today. *Trigger:* the first read that needs a transaction.

## The schema version is checked at open

[`schema.sql`](../../internal/store/schema.sql) is the database's whole shape. Opening
applies it, in one transaction, to a file with no table, and stamps `user_version` 4. A file at 4
opens; an older one is carried up first by `store.Steps`, a step a version (1 to 2 the `list_tags`
table, 2 to 3 the records' `tag` column and a new tag for every record and list, 3 to 4 the heartbeat's table: one row the service rewrites at start and every 24 hours, so an idle file still gets its daily full copy), run in one
transaction with the stamp; a newer version, or a file at 0
that already holds a table, stops the process at start-up (`TestOpenRefusesWhatItCannotUse`), so a file this binary did not make fails before
anything answers, never on a caller's request.

- *Rejected:* a chain of numbered migrations from an empty file. A new file is made from the end
  state, so its first start is the same as every later one; a step runs only on a file that
  already holds data in an earlier shape (`TestAnOlderFileOpensWithItsRecordsInTodaysShape` holds that
  the steps and the schema make the same tables, column for column).
- *Hazard no gate catches:* editing `schema.sql` changes no existing database. The file is read
  only for a new one, so an edit with the version left where it is passes every test, each on a fresh
  file, and does nothing to a database that already holds data. A schema change then needs the
  version raised beside it (`Version` in `internal/store`) and a step in `Steps` that carries the
  file from the old version to it, written with that change, as the `tag` column did for version 3 (`Version` is 3 today).
  *Hazard:* a binary from before a step refuses the file once it is stamped higher, so rolling a
  box back needs the step undone first.

## The listener binds one address

*Decided* 2026-10-28, in [the ridge-app plan](../../../../docs/plans/2026-10-28-ridge-app.md#layer-four), step 4.
`LISTEN_ADDR` names the one IP address the listener binds. Unset, it is `127.0.0.1`, so the local
stack and every test stay on loopback. On ridge each release writes it from the stack's
`BoxAddress` into `/etc/c-storage/listen.env`, which the unit reads, so the BFF in Lambda reaches
the port on the private address.

- *Held by:* `TestListenAddrIsLoopbackWhenUnsetAndTheAddressWhenSet`,
  `TestListenAddrRefusesWhatIsNotOneAddress` (an unspecified address, a name, a port, a range, a
  zone or a list stops the start, naming the variable and never its value) and
  `TestRunBindsTheAddressItIsGiven`.
- *Rejected:* every interface (`0.0.0.0`, `::`). The security group would then be the one thing
  between the network and the port. *Rejected:* a name, which resolves to whatever the box's
  resolver says at start.
- *Price:* loopback stops being a second wall. The box's group, which admits c-storage's port from
  the BFF's group alone (`ops/env.yml`'s `BoxFromBff`), and c-storage's keys remain.
- *Hazard no gate catches:* a box whose `listen.env` was never written fails to start, since the
  unit names the file. `ops/release.sh` writes it before the restart; a box set up any other way
  needs it by hand.

## No public URL, for now

*Decided* 2026-10-28 by the human: "we'll go back later, when really necessary". ridge's c-storage has no public
address. It is reached by the BFF in Lambda on the box's private address (`ops/env.yml`'s `BoxFromBff`), and through
the Instance Connect tunnel by the human's own Mac (`ops/tunnel.sh`, the operator's terminal) and by GitHub's deploy job,
whose release and check open the same tunnel (`.github/workflows/deploy.yml`'s `deploy` job; `ops/lib.sh`'s `box_open`),
each holding the stack's keys. No partner, and no caller with no AWS role of ours, reaches it. The plan stays as the
record: [ridge's public URL](../../../../docs/plans/2026-10-28-ridge-url.md), parked ([open item 13](../../../../docs/open-items.md)).

- *Chosen, if a URL is needed:* shape H, an HTTP API whose one route invokes a small relay function
  in ridge's subnet, which calls the box's private address. *Price:* about $0.02 a month at ridge's
  traffic; throttled to 10 requests a second with bursts of 50, so a flood costs under $40 a month.
- *Rejected:* a CloudFront origin access control to a function URL (A). Function URLs may not be
  offered in Malaysia ([ridge-app's call 2](../../../../docs/plans/2026-10-28-ridge-app.md#the-humans-calls)), and every write would need the body's
  SHA-256 in a header.
- *Rejected:* an HTTP API with a VPC link to the box (B): VPC links are not offered in
  `ap-southeast-5`.
- *Rejected:* a CloudFront VPC origin on the box (C): it needs an internet gateway on the one network
  under every environment's stack, against [decision 4](../../../../docs/plans/2026-10-27-architecture.md#decisions--the-machines).
- *Rejected:* a Lambda Web Function behind CloudFront (D): its connector needs two zones and ridge
  has one.
- *Rejected:* a public function URL with no CloudFront (E): whoever finds it runs the function, on
  our bill; not offered here either.
- *Trigger to revisit:* a caller with no AWS role of ours needs to reach ridge's c-storage: a partner
  sending requests itself, or a tool outside our own CI.

## A second copy follows the file within a second

The database file (`DB_PATH`) holds the records. Litestream, which the unit starts with this service as
its child, copies each committed change to the environment's own bucket about once a second, so a lost disk
costs about a second of saves where it once cost everything since the last backup. The copy is not this
service's: it is `ops/c-storage.service`'s and `ops/litestream.yml`'s, and its check and restore are
[the runbook's](../../../../ops/README.md#restoring-the-records). Whether it has run on ridge is in
[`docs/products.md`](../../../../docs/products.md); this section states what the scripts do, not what a drill has read back.

- **The service reports two readings the copy's check needs**, behind the internal key: the free bytes of
  the disk under the file and the time of the last committed write, empty until the first since the process
  started (`GET /api/status`). *Hazard no gate catches:* the time is kept by the process, so a restart
  empties it, and a check run just after one has no write time to compare and reads no lag at all.
- **Every commit is synced to disk before it is answered** (`synchronous(FULL)`, set in
  `services/c-storage/internal/sqlitedb/open.go`'s `Open` on every connection). A save answered
  201 survives a power cut or a crash of the box, not only of the process; the file stays whole.
  *Price of the choice:* an fsync on every commit, held under the write lock, small at this write
  rate. *Rejected:* `NORMAL`, a sync only at the WAL's checkpoints, which can undo the last
  answered writes of a box that loses power.
- *Hazard no gate catches:* while the service runs, recent commits live in the `-wal` file beside
  the database, so a plain copy of the files taken mid-write, a tarball included, can miss
  them or hold a torn database. *Trigger:* any copy taken by hand, which is not Litestream's: it
  copies through SQLite's own backup (`VACUUM INTO`, or the `sqlite3` shell's `.backup`), or with
  the service stopped, when the database is one file.
