# Start here

> An index, written 2026-11-09. **It holds no fact of its own**: every line points at the file that
> does, and each file and line named below was opened and read before it was written here. It is
> for whoever has to act — the human with a client waiting and no preparation, and a fresh session
> of the machine alike, as [`architecture.md`](architecture.md) is.
>
> **The two sections below are for the two things that have to be answered under pressure: a
> client asking for data to be put back, and a bug report that needs a first read.** The catalogue
> of the documents is after them, and the order to read them is last.

## "An operator changed this wrongly — put it back"

**Read this before promising anything: a save overwrites the record, so what it held before is only where the activity log kept it.** Every
record is one key holding its current value ([`shared/src/records.ts#L9`](../shared/src/records.ts#L9)),
so a save overwrites, and no record carries a revision or a history of its own. What was done is in
[the activity log](activity-log.md): every route that changes a client's data declares an entry
([`bff/src/audit.ts`](../bff/src/audit.ts)'s `declare`) naming the person who did it (an operator's
change reads `system` to the client) and the action, and the route marks the record before the change and
after it, so where the log ran and the entry was not lost, the old value is in the entry's `before`. A
refused change leaves its entry with the outcome `refused` and no `after`; a route that changes no client's data
writes none. Whether the log runs on ridge, and whether the continuous copy has run there, is in
[`products.md`](products.md), and ridge holds only invented companies ([open item 6](open-items.md)).

What **can** be established in the first minutes:

| The question | Where |
| --- | --- |
| Who did what to the record, when, and which fields changed | the record's entry in the activity log, as [`activity-log.md`](activity-log.md) says it is read: a person's page shows the History tab ([`ui/src/parts/PersonHistory.tsx`](../ui/src/parts/PersonHistory.tsx)'s `HistoryView`), and `pnpm local activity <client code> <record id>` prints any one record's entries on the local copy; both print the names of the fields, never a value. The value before is in the entry's `before`, which no command or screen prints yet; no operator command reads a deployed environment's ([the operator's guide](operator-guide.md#who-changed-a-record-and-what-it-held-before)) |
| Which call touched which record, when, and whether it succeeded | the back end's own log, a line per call with its path (the record id on a detail route), status and time ([the logs](#where-the-system-answers-faster-than-any-file)) |
| What the record holds now | the key it sits under, [`shared/src/records.ts#L9`](../shared/src/records.ts#L9) |
| Whether the write was refused rather than applied | the status in that log line; a refused save carries the field that failed, [`bff/src/errors.ts#L35-L41`](../bff/src/errors.ts#L35); the entry's outcome says `refused` |

What cannot be recovered, and is the honest answer to the client: a value no entry holds, which is a change
where the log did not run, a change whose entry was lost (`AlarmLostEntry` rings when one is), and a change a route
writes no entry for. A correction can then only be made forward, from what the client themselves knows it should be.
The copy and its restore are [open item 6](open-items.md).

## A bug is reported and you have fifteen minutes

**Ask what was on the screen and what it said, before opening any file.** The app's own words
already name the cause in two of the cases below, and the door's log answers "did the call even
reach us" faster than reading anything.

| What is reported | What decides it | Open |
| --- | --- | --- |
| A number on a screen is wrong — an order's total | the price is the product's price **now**, the amount is price times quantity, the total their sum | [`shared/src/orders.ts`](../shared/src/orders.ts)'s `priceLines` |
| A number is wrong — a driver's amount to collect | that driver's delivered requests of the day, summed in one place | [`shared/src/reconciliations.ts#L83`](../shared/src/reconciliations.ts#L83) (`driverDay`) |
| An order is under the wrong day | the day is the browser's calendar day, never the server's clock | [`ui/src/day.ts`](../ui/src/day.ts)'s `localToday` |
| "I cannot do X" — a 403 | one check on the server, and the UI's display is never the guard; what the person holds is three layers in order, department, position, their own | [`bff/src/guard.ts`](../bff/src/guard.ts)'s `guarded`, on each route's own line, its rights read against [`bff/tests/guards.ts`](../bff/tests/guards.ts); resolved by [`shared/src/permissions.ts`](../shared/src/permissions.ts)'s `resolvePermissions`, the order by its `layersOf`, the catalogue `PERMISSIONS` |
| "Wrong name or password" and they are sure it is right | **nothing will tell you which part was wrong.** One answer covers an unknown name, a wrong password and a person who has left, deliberately | [`bff/src/routes/sign-in.ts`](../bff/src/routes/sign-in.ts), the sign-in route's `'Wrong name or password'`, under its comment "One answer for an unknown name". The back end's log shows the attempt and its 401, and no file holds the reason |
| A save was refused and the form points at a field | the 400 carries `details`, naming the field and what failed — **the screen has already told you the cause** | [`bff/src/errors.ts#L35-L41`](../bff/src/errors.ts#L35) |
| "The service is unavailable", or one page will not load | the app's own words say which: a failed boot offers a retry, and on the operator's console names the hop that failed; a single page's failed load is a different message | [`ui/src/frame/Boot.tsx`](../ui/src/frame/Boot.tsx)'s `Boot` with its hop words `HOP_WORDS`, decided by [`ui/src/boot.ts`](../ui/src/boot.ts)'s `boot` for a client, and for the console's hop by [`ui/src/OperatorApp.tsx`](../ui/src/OperatorApp.tsx); one page's is [`ui/src/frame/Loaded.tsx`](../ui/src/frame/Loaded.tsx)'s `Loaded` |
| A call answered 503 and said nothing more | on purpose: every c-storage failure becomes one blank `Service unavailable`, because only a 401 may sign anyone out | [`bff/src/errors.ts#L23-L24`](../bff/src/errors.ts#L23). **Which** call it was, with its path and time, is a line of the back end's own log ([the logs](#where-the-system-answers-faster-than-any-file)); every answer from 500 up, the 503 included, also gets the error's own line, `request failed` ([`bff/src/app.ts`](../bff/src/app.ts)'s `app.setErrorHandler`), which names what c-storage did not answer |
| "It was slow", or a call hung then failed | one wait on c-storage is bounded at 5 s and a call's waits at 8 s, past which it is the back end's own 503 with its line; the function itself is cut at 10 s ([the BFF's memo](memo/bff.md#one-call-to-storage-waits-five-seconds-and-is-sent-once)); the door refuses over 25 calls a second, bursts of 100 | [`shared/src/c-storage.ts`](../shared/src/c-storage.ts)'s `DEFAULT_TIMEOUT_MS`, the signal `AbortSignal.timeout(timeoutMs)`; [`shared/src/calls.ts`](../shared/src/calls.ts)'s `BUDGET_MARGIN_MS` and [`bff/src/deadline.ts`](../bff/src/deadline.ts)'s `createDeadline`; [`ops/env.yml`](../ops/env.yml), the BFF's `Timeout` and the stage's `ThrottlingRateLimit` and `ThrottlingBurstLimit` |
| Nothing in the app explains it | the one file that decides each part of the system, by part | [the one file to open, by part](conventions/code.md#the-one-file-to-open-by-part) |

## Where the system answers faster than any file

- **The BFF's own log**, `/aws/lambda/credo-<env>-bff`
  ([`ops/env.yml`](../ops/env.yml), `BffLogs`): the app's logger writes a line when a call arrives and
  one when it is answered, with its method, path, status and response time. Every call is one `POST
  /api/request` on a deployed environment, and the tunnel makes the inner call inside the app
  ([`bff/src/routes/tunnel.ts`](../bff/src/routes/tunnel.ts)'s `registerTunnelRoutes`), so the lines
  name the real method and path, the record id on a detail route, and the inner status. This is where
  a call, its status and its time are read.
- **The door's access log**, `/aws/apigateway/credo-<env>`: one JSON line a call — path, route,
  status, `latencyMs`, the integration error ([`ops/env.yml`](../ops/env.yml), `ApiLogs`, the
  format in the stage's `AccessLogSettings`). On a deployed environment it shows each call as
  `POST /api/request` answered 200 (the inner status is sealed in the body), so it tells whether a
  call reached the door at all and how long the whole call took, and nothing of which call it was. Both
  groups keep 14 days (`RetentionInDays` in `BffLogs` and in `ApiLogs`).
- **An ops script's refusal and its log.** A refusal states its own cause and its remedy
  (`rolled_back_refusal` in [`ops/lib.sh`](../ops/lib.sh) is the shape), and every script's log is in `logs/`
  in the credo root, ending on `== exit <n>` ([`ops/README.md`](../ops/README.md)). The machine
  reads the log; nothing needs pasting.
- **Nothing shows a trend.** CloudFront keeps no access log and neither template configures
  tracing or a dashboard — searched in [`ops/env.yml`](../ops/env.yml) and
  [`ops/network.yml`](../ops/network.yml). One metric filter, `BffLostEntryFilter`, counts the back
  end's lost-entry lines for `AlarmLostEntry`. The template holds six alarms to one topic (the app's
  calls, the front gate's refusals, the back end's errors and refusals, the box, and `AlarmLostEntry` for an activity entry lost; a
  sixth, `AlarmStart`, with the night on) and, given two Slack IDs, a channel for it ([the
  watch](../ops/README.md#the-watch), [open item 1](open-items.md); what runs on ridge is
  [`products.md`](products.md)'s). **The app's-calls alarm, `AlarmCalls`, counts the back end's own "request completed" lines answered at 500 or above** (the filter `BffCallErrorsFilter`), because a deployed environment's calls are sealed in a 200 and the API's own `5xx` never sees a handled 503 or a route's 500; a store that stopped, a full disk or a list that cannot be read now raise it. The front gate's own refusals (a `429`, a call the back end never saw) raise `AlarmGate`, from the access log. Each line of a company's call carries its minted `company` id, never its code, name or a person.

## The documents, and what each answers

| Page | It answers | For |
| --- | --- | --- |
| [`README.md`](../README.md) | what credo is, and where to look next | anyone |
| [`docs/first-time-setup.md`](first-time-setup.md) | what to do once on a new machine: the tools and their versions, the code, its packages, and the first run | the human |
| [`docs/quick-start.md`](quick-start.md) | your own copy of the app on this machine, with one demo company in it, in six pasted blocks | the human |
| [`CLAUDE.md`](../CLAUDE.md) | what a session must know before it touches anything: the gate's seven commands, and the facts the code does not show | the machine |
| each package's `CLAUDE.md`: [`bff`](../bff/CLAUDE.md), [`ui`](../ui/CLAUDE.md), [`shared`](../shared/CLAUDE.md), [`services/c-storage`](../services/c-storage/CLAUDE.md), [`services/audit-backbone`](../services/audit-backbone/CLAUDE.md), [`ops`](../ops/CLAUDE.md), [`scripts`](../scripts/CLAUDE.md), [`walk`](../walk/CLAUDE.md), [`visual`](../visual/CLAUDE.md), [`site`](../site/CLAUDE.md) | what a session must know before it writes code in that package | the machine |
| [`.claude/skills/session/SKILL.md`](../.claude/skills/session/SKILL.md) | the order a session meets the conventions in, from the piece's plan to its end; replaced by the orchestrator's way (the CLAUDE.md on the `orchestrator` branch), kept until the kit carries it; the lean way in a few words is in [section 8 of the first-change page](partners/first-change.md#8-run-the-checks-then-hand-it-in) and the pointers in [QA](conventions/qa.md), and that page is local, not on GitHub | the machine |
| [`docs/architecture.md`](architecture.md) | **how the system is put together** — one sentence, the diagram, one request walked end to end, each part and what it is for, and what is never there. Opened by anyone who has just arrived and wants the whole system | both |
| [`docs/architecture-detail.md`](architecture-detail.md) | the detail behind that page: the codemap of where each thing lives, the data, who may do what, how it reaches a machine, how it is checked. Opened by whoever is about to change the code, the new developer after [how credo is built](architecture.md) | the machine, and the new developer |
| [`docs/activity-log.md`](activity-log.md) | the activity log, **built in the back end and shipped to the box**: what `services/audit-backbone/` is, the path an entry takes, the two prerequisites, what is guaranteed and what cannot be | the machine |
| [`docs/operator-guide.md`](operator-guide.md) | every task of whoever runs credo, by when it is met: the command to paste, or the console's place, or that none exists yet | the operator, the system admin |
| [`docs/products.md`](products.md) | what each part does for whom, and how far each has got | the human |
| [`docs/partners/`](partners/README.md) | **credo for a reader who does not code**: [the docs map](partners/map.md), the one list of pages the docs site publishes, with a branch for each role from the product owner to a tester (the new developer's path is [`developer.md`](partners/developer.md)), and the answers to partners' questions, newest first; each page links to the page that holds a fact | partners, and anyone new who does not code |
| [`docs/client-readiness.md`](client-readiness.md) | can we take a real client: what would happen to their data and access, and what the office cannot do yet | the human |
| [`conventions/code.md`](conventions/code.md) | **where new code goes, what to copy, and the one file to open first for a part of the system** | the machine, then the human |
| [`conventions/collaboration.md`](conventions/collaboration.md) | who decides what, and how a piece is handed over | both |
| [`conventions/documentation.md`](conventions/documentation.md) | what a document may hold, and where each fact lives | the machine |
| [`conventions/qa.md`](conventions/qa.md) | what must be checked, and what a gate is | the machine |
| [`conventions/ui.md`](conventions/ui.md) | **how a screen is built: the three widths, each kind of screen and its parts, the words, what a company's settings change, and when a screen is ready** | the machine, then the human |
| [`docs/memo/`](memo) | **how a part behaves — the promises a caller can be surprised by, one section a claim**: [`bff.md`](memo/bff.md), [`ui.md`](memo/ui.md), [`c-storage.md`](../services/c-storage/docs/memo/c-storage.md); where the BFF's code sits and one call's path through it: [`bff-code.md`](memo/bff-code.md); the same for the UI: [`ui-code.md`](memo/ui-code.md); what `pnpm local up` starts and keeps: [`local-copy.md`](memo/local-copy.md). Beside them, one argument a file: a client's own data in `extra`, the three decisions that are the human's, and one red diagnosed. The code memos, `bff-code.md` and `ui-code.md`, are also read by the new developer, after the codemap | both, and the new developer for the code memos |
| [`docs/open-items.md`](open-items.md) | everything still to do, numbered and never renumbered — read it before calling anything missing | both |
| [`docs/decisions.md`](decisions.md) | **what was decided, and why**: every decision newest first, one line each, what it beat and the page that argues it | both |
| [`docs/plans/`](plans), [`docs/recaps/`](recaps) | a piece's one page before it is built, and its half page with the evidence after | both |
| [`ops/README.md`](../ops/README.md) | the runbook: the order and the commands for the network, a stack, a release, a drill, and [what a push to `main` runs](../ops/README.md#the-deploy-job) | the human, with the machine reading the logs |
| [`services/c-storage/README.md`](../services/c-storage/README.md) | the Go service alone, and its whole check in one command | both |
| [`services/audit-backbone/README.md`](../services/audit-backbone/README.md), [its memos](../services/audit-backbone/docs/README.md) | the activity log's Go service alone; one argument a memo, from its two doors to its retention | both |
| on the orchestrator branch, in its own worktree, never linked from here: worktrees/board.md, worktrees/plans/, worktrees/sessions/, worktrees/commands.md, worktrees/runs-exp.tsv, worktrees/reviews/, worktrees/criteria/, worktrees/research/, worktrees/milestones/, worktrees/decisions/ and worktrees/archive/, and .claude/skills/; worktrees/next-actions.md in the same worktree, outside git | what is being built now (the board); where one piece stands (its plan) and each campaign's log; what the human runs; a run's cost; the dated reviews, criteria and research; what the machine has learned, by kind of task; and what the human has to do now. The order of what comes next is on [the products page](products.md#next-in-order) | the sessions; the human |

## The order to read them

1. [`README.md`](../README.md), and run `pnpm stack` — the whole app on this machine, which is
   faster than reading about it.
2. A new developer: [`developer.md`](partners/developer.md), which puts the setup, this system's
   build, the code rules and the checks in order. A session: the root [`CLAUDE.md`](../CLAUDE.md), then its package's.
3. [`architecture.md`](architecture.md) — how it is put together, every claim naming its file;
   [`architecture-detail.md`](architecture-detail.md) when the piece in hand needs the detail.
4. [`conventions/code.md`](conventions/code.md) — where a new thing goes, and the first file to
   open for each part; [`qa.md`](conventions/qa.md) before running or changing anything; the rest when a
   question asks for it.

**For a tester**, [the tester's page](partners/tester.md) is the path: the product's row, its plan's case table, and the walks page's question for each screen.

## What this page did not read

Every file and line in the tables above was opened at the commit that added this page (the rows of 2026-12-10, on that day). **Four
claims are negatives, established by searching rather than by reading, so a file added later
would not be in them**: that no record carries a revision or a history of its own (searched across
`shared/src`, `bff/src` and `services/c-storage/internal`); that nothing records which part of a
sign-in was wrong; that CloudFront keeps no access log; and that neither template configures tracing or a
dashboard. The catalogue's one-line descriptions come from each page's own opening and headings, not
from a full read of `open-items.md`, `client-readiness.md` or the plans and recaps.
