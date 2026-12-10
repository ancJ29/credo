# audit-backbone
Stack: Go (the floor and the toolchain are in `go.mod`; [the root page](../../CLAUDE.md) says which) · Gate: make check · Ship: `ops/release.sh` to the box beside c-storage, and the deploy job (what runs on ridge: `docs/products.md`)

The activity log: one Go binary, one SQLite file, a keyed writer and a
token-gated reader on two ports: the writer on `LISTEN_ADDR` (loopback unless set), the reader on loopback. Repo-wide rules: [`CLAUDE.md`](../../CLAUDE.md).

## What belongs here, and what does not

Eight internal packages, each one job: `activity` (the audit-log domain: wire shape, store, handlers),
`auth` (the write key and the read token), `config` (the environment, once, at start-up), `httpx`
(reading a JSON body, JSON replies and the error-to-status mapping), `lifecycle` (the process: both
listeners, the sweep, the shutdown order), `reqlog` (one log line a request), `server` (the two
listeners and their gates), `sqlitedb` (opening the database and stamping its schema version).
`cmd/server` is wiring. What an entry means, who the system writing it is, and who reads it are the
callers' and are not decided here; a route or a field belongs only with a caller that needs it.

## The file to copy

- **A package:** `services/audit-backbone/internal/auth/auth.go` and its `auth_test.go`: a package comment
  stating its one job, a constructor that takes the clock (`New`), and tests beside it that drive the
  clock rather than wait.
- **A route:** register it through `func (l *listener) HandleFunc(` in
  `services/audit-backbone/internal/server/server.go`, with a row in `everyRoute` or `everyOpenRoute` in
  `services/audit-backbone/internal/server/server_test.go` and a request in `bruno/`.

## This package's own rules

Marks: [How to read a rule](../../docs/conventions/code.md#how-to-read-a-rule). Four rules, each
sourced from the code as it stands; the first copy of this package carried no ids, so these are
minted here, once, and never renumbered. AB3 (every write through one writer goroutine) was retired
on 2026-11-18 with that writer, and its id stays unused.

- **AB1 · holds · check:** format, vet, race tests at 100 % of statements outside `cmd/server`, and the
  box's cross-compile are the gate (`services/audit-backbone/Makefile`, `services/audit-backbone/scripts/cover.sh`).
- **AB2 · holds · check:** a route is registered through `func (l *listener) HandleFunc(`
  (`services/audit-backbone/internal/server/server.go`), held by `TestEveryRegisteredRouteIsListed`.
- **AB4 · holds · reader:** the database driver is imported only by `sqlitedb`
  (`Open` in `services/audit-backbone/internal/sqlitedb/open.go`), the environment is read only by `config`
  (`Load` in `services/audit-backbone/internal/config/config.go`), and `cmd/server` adds only logging,
  signals and exit codes.
- **AB5 · holds · reader:** an error the caller can act on gets a message and everything else a
  generic one, because a SQLite error text names files on disk (`Internal` in
  `services/audit-backbone/internal/httpx/httpx.go`).

## Non-obvious facts

- **`make check` is the whole gate; `pnpm check` never reaches this
  directory.** It has no `package.json`. The cross-compile for the box is in the gate, because a dependency that
  quietly needs cgo would otherwise show up only at ship time.
- **The gate holds 100 % of statements outside `cmd/server`**
  (`scripts/cover.sh`), and names each line no test runs. `main.go` keeps
  only wiring, and `scripts/smoke.sh` reads back each path it keeps. A
  package needs no test file of its own, since every test binary measures every
  package; each binary's own percentage is therefore meaningless, and the merge
  is the verdict.
- **Go 1.25 is `modernc.org/sqlite`'s floor**, and that pure-Go driver is what
  lets the binary build static with `CGO_ENABLED=0`.
- **In the agent's sandbox:** set `GOCACHE` under `$TMPDIR`, because
  `~/Library/Caches/go-build` is not writable there. `/usr/bin/make` prints
  `couldn't create cache file … xcrun_db` and runs anyway.
- **The security boundary is which mux a route is registered on**
  ([the-listener-is-the-boundary](docs/memo/the-listener-is-the-boundary.md)).
  Register through the `listener`'s `HandleFunc` and never on `l.mux` directly.
  `TestEveryRegisteredRouteIsListed` reads the recorded patterns, so a route
  added without an entry in `everyRoute` or `everyOpenRoute` fails the gate.
  The keyed listener also serves two reads, the feeds by subject and by actor for a tenant the path names
  (`RegisterKeyedReader`), since its holder already mints a token for any tenant.
- **One gate covers each whole mux, unknown paths included:** the key on the
  keyed, the read token on the open. Only `GET /health`, and on the open
  listener a preflight, answer before it. A 404 for an unknown path beside a
  401 for a real one would be a route oracle.
- **No read token can be revoked alone.** A new `ACTIVITY_WRITE_KEY` ends
  every token, and the client's writes until its system holds the new key
  ([the-reader-takes-a-token](docs/memo/the-reader-takes-a-token.md)).
- **This service answers no 405, and that is load-bearing.** The catch-all
  fallback suppresses net/http's own 405 (`TestThisServiceNeverAnswers405`).
- **`activity.Reader` and `Writer` are separate interfaces over one store.**
  Do not collapse them into `Store` (`services/audit-backbone/internal/activity/store.go`) in `Domains`
  (`services/audit-backbone/internal/server/server.go`): that split is what the compiler checks about the
  boundary.
- **`Store.Append` returns only after its commit.** Never answer before it:
  the 201 names committed ids
  ([a-201-means-committed](docs/memo/a-201-means-committed.md)).
- **Writes are plain transactions on one connection.** `Open` in
  `services/audit-backbone/internal/sqlitedb/open.go` returns a pool of one connection, so concurrent
  writes queue in Go's pool rather than race for the lock past `busy_timeout`, which a hundred at once
  outlasted; each transaction still begins `IMMEDIATE` (`TestAppendsAtOnceAllLand`). The feeds read on
  a pool of their own, `OpenReads`, beside a write in progress (`TestAFeedReadsWhileAWriteIsHeld`).
- **The schema's version sits beside the schema:** `SchemaVersion` in
  `services/audit-backbone/internal/activity/store.go`, raised in the same commit as any change to
  `Schema`. A file at `user_version` 0 is taken and stamped, never refused as c-storage refuses one,
  because the binaries before the stamp made theirs at 0
  (`TestAFileMadeBeforeTheStampOpensKeepsItsRowsAndIsStamped`).
- **The retention sweep IS retention.** A sweep that stops is a store that
  grows forever with every test green
  ([retention-is-a-predicate](docs/memo/retention-is-a-predicate.md)).
- **The log's file is copied by its own Litestream, not by this service:** `ops/litestream-log.yml`
  copies it to the box's `<box>/activity` path in the records' bucket, and `ops/restore.sh <env> --log`
  restores it (`ops/README.md`, "Restoring the records"). Nothing in this package copies or restores it.
- **The `#` rule in `validateID` stays, and its reason is historical.** It came in with the service,
  from a store that has no counterpart in this repository. The back end now calls this service with
  minted ids, which pass it, and the rule stays until a caller needs an id it refuses.
- **The ULID is minted from insert time, and retention runs from
  `createdAt`.** Both are deliberate, and both are pinned by
  `TestBackdatedEntryKeepsInsertOrderButExpiresEarlier`.
- **`bruno/environments/local.yml` and `scripts/dev-up.sh` share a
  development key**, so `bru run --env local` works on a fresh clone. Change
  one and change the other. This package carries only that local
  environment; an environment for anything deployed is not in this repository, on purpose, and
  the folder's `.gitignore` keeps any other environment file out.
- **`scripts/smoke.sh` and `dev-up.sh` build through `make dist` for the host.**
  That way the flags that ship are the flags tested. They run a built binary
  rather than `go run`, because `go run`'s child keeps the port after a kill.
  `dev-down.sh` also clears 3190 and 3191 of whatever else holds them.
- **Tests bind loopback ports:** `TestListenBindsTheAddressItIsGiven`, and
  `internal/lifecycle`'s, which run the process on real sockets because the
  shutdown order is only visible there.
- **The keyed listener binds one address:** `LISTEN_ADDR`, a single IP and never an unspecified one,
  loopback when unset; on ridge the box's private address. The open listener stays on loopback
  whatever is set
  ([why](docs/memo/the-listener-is-the-boundary.md)).

## Where the rest is

**The back end calls this package** ([how, and where it runs](../../docs/activity-log.md)). One hook in `bff/src/app.ts` sends an
entry for every change a person makes to the keyed write, under a 600 ms bound, and a failure is
logged and never refuses the change; `pnpm local` starts the service beside c-storage and prints an
entry's record with `pnpm local activity`. `ops/release.sh` ships it to the box as its own unit after c-storage's
half, and the CI workflow gates it in an `audit` job (`make check`), which the deploy waits on; whether ridge runs it is
in `docs/products.md`.
`pnpm check` does not run this package: the root `.prettierignore` and `knip.json` leave it out, as
they do `services/c-storage/`. The decisions are [the activity log](../../docs/activity-log.md).

[The big picture](../../docs/architecture.md#at-a-glance), [the cross-package rules](../../docs/conventions/code.md),
and [documentation](../../docs/conventions/documentation.md), read before editing docs, comments or
this file. The package's own index is [`docs/README.md`](docs/README.md). Sibling to copy: `c-storage`,
the other Go service.
