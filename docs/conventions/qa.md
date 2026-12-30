# QA

This page is for a new developer or a tester, and for every session that plans a feature, writes a test, runs a check or lands work. After it you know what is checked and when, which points are the owner's to look at, and what counts as done.

**These rules bind** every feature's plan, every test, every check run here and every landing on [pre-merge](../partners/words.md#pre-merge), the branch where finished work waits. Where they say "the human", they mean the project's owner.

**In short.** Each feature starts with a case table, one behaviour a line. A test counts only if it has been seen failing once when its behaviour breaks. A finished piece lands on pre-merge after a quick check, and a landing that touches one package moves [main](../partners/words.md#main), the branch that holds only checked code, on that package's own gates. The [whole check](../partners/words.md#whole-check), the [gate](../partners/words.md#gate) of the TypeScript packages together, runs only where a change can break more than its package, and once before the day's push. One review by another model runs only where a user, money, a client's data or what runs on the shared environment is touched, at most once a push. The owner has up to five points in a feature, each a look: its [walk](../partners/words.md#walk), a page or a diagram, answered yes or no. A look is not a gate. The work goes on past it, and a no reopens the piece.

> **The way of working in force is the orchestrator's: its page is the CLAUDE.md on the `orchestrator` branch (its "Commands and coders" and "The batch").** Where that page replaces the quick check, a landing's own gates, the whole check's timing, the move of `main` or the review's timing, what this page says about them does not apply; the text is kept until the kit carries the lean way. What it changes is in short in [section 8 of the first-change page](../partners/first-change.md#8-run-the-checks-then-hand-it-in).

## At a glance

**The human has up to five points in a feature, each a look:** its walk, a page or a diagram,
answered yes or no. **A look is not a gate**
([confirmation points](collaboration.md#confirmation-points)): the work goes on past it; a no
reopens the piece.

```mermaid
flowchart LR
  table["case table<br/>machine"] --> cheap["cheap build<br/>machine, fake first"]
  cheap --> look["fake walk<br/>human"] --> red["red<br/>machine, each case once"]
  red --> green["green · 100 %<br/>machine"]
  green --> merge["land on pre-merge<br/>machine, quick check"]
  merge --> on["work goes on<br/>machine"]
  merge -. only where more than one package can break, and once before the push .-> whole["whole check<br/>machine, on pre-merge"]
  merge --> main["main<br/>machine"]
  whole -. only where it is worth it .-> review["one review<br/>machine, another model"]
  green --> walks["walks<br/>human, yes or no"]
  walks -- yes --> act["the act<br/>human, deploy · partner"]
  review -. a block .-> merge
  review --> main
  walks -. a no .-> table
```

The word under each box says who acts: the machine, or the human.

The nine rules, [below](#the-rules):

1. Each feature starts with a case table, one behaviour a line.
2. A test counts only if it fails when its behaviour breaks. Each is seen red once. A route
   only a test calls is dead.
3. Each case is tested as near its code as it can be.
4. Each test is named after its case, the case's sentence alone or after its plan's slug and row; no second list.
5. One review, where it is worth it, of what `pre-merge` holds and `main` lacks, by another
   model, at most once a push. One fix pass. Each finding is fixed, rejected or deferred, with
   its reason.
6. A flaky red is a bug, never rerun. Only the gate that can change a conclusion is run, and a
   package's gate is one command. The whole check runs only where a change can break more than its package ([below](#the-whole-check-on-pre-merge)).
7. The screens are the end-to-end check: each person's day on their device, yes or no a screen
   until its look changes. Pixels are counted raw against the bases; two passes of one picture at most 1,000 px apart read the same.
8. Every line is tested, or says why not.
9. A test reads a count or a position of the live app's data from the code, never a literal of it.

## The shapes, from an invented feature

The case table, before any code, the machine's alone; the test's name is the sentence.

| # | The case: one behaviour, one sentence | Held by |
| --- | --- | --- |
| 1 | A name already in the list is refused, and the list stays as it was | BFF route, `items.route.test.ts` |
| 2 | A name is stored without the spaces around it | unit, `item-name.test.ts` |

The map of walks. A dash is a part of the day not built yet.

| | set up | the daily work | the month's close |
| --- | --- | --- | --- |
| **manager**, PC | a walk | a walk | — |
| **staff**, phone | — | a walk | — |

## The rules

1. **A feature's plan carries a case table, and every row is the machine's.** Each case is one
   behaviour in one sentence, beside the test that holds it. The machine drafts and holds them all,
   among them those that say what the feature must do for its user, or what it lacks that a user
   will need. **The human's points are looks, up to five:** the walk of rule 7, a page or a
   diagram. Each is told in a few sentences the human can picture. Each is answered yes or no at the step
   that needs it. A product choice with a stake (a client, money, data or production) is asked
   there as one recommendation, as [collaboration](collaboration.md)'s hand-off 2 draws the line.
   An ask the human makes on their own becomes a case. *Rejected:* the human reading the business
   rows before any code.
   Of the 85 the human read in the plans up to 2026-11-02, none came back
   corrected, while every real change came from the human's own asks. A kind of row that never
   comes back corrected is the machine's.
   *Rejected:* the human reading every row. Technical rows,
   read without the code's facts, come back as guesses.
   *Rejected:* two points at most, each in
   one line. The human's cost was never the count but a point too thin to picture. On 2026-11-02
   the human set five as still fine, and asked for each to be explained, not given in one line.
2. **A case is held only when breaking its rule turns its test red**, so each case is broken
   once before it passes: run red before its code exists, or with its rule's line changed and
   then put back. The red must come from the assertion on that rule; a missing import or an
   earlier crash holds nothing. This is not rule 8's gate: the table says which behaviours are
   held, coverage that no line is left undecided. *Rejected:* coverage as the measure of a case.
   A line can run with nothing checking its outcome: the old app sat at 100 % of lines beside 41
   behaviours no test held. *Rejected:* a mutation tool, hundreds of mutants to sort for a
   question about behaviours. A route only a test calls is dead: move the test onto the path the
   product uses, or retire it; a negative test must fail if the feature vanishes.
3. **Each case is tested at the lowest layer that can hold it**: a unit test where its rule lives
   in one package; the BFF's route where it crosses to c-storage; the browser only where the
   browser meets the stack. A lower test runs faster, and its red sits nearer the line that
   broke. *Rejected:* a browser test per case. Each needs the whole stack up, and its red names
   a page, not a line. A look jsdom cannot compute (a media query, a computed style) is held by the walk's and the
   pins' pictures; no new test reads a stylesheet as text, since it goes red on a reformat and stays green when a
   rule is overridden elsewhere. An eslint `no-restricted-syntax` in test files holds it: a `readFileSync` of a `.css` path.
   A rule about which files may name a thing is a lint (`no-restricted-syntax` with its allowed files); the tunnel scan (`ui/src/tunnel.test.ts`) is the one test that reads the sources for a rule, and it is named. The reads eslint cannot make stay tests, named here with why: the stylesheets (`literals.test.ts`, `Providers.test.tsx`: a selector reads no CSS), the documents (`guideline.test.ts`' open items and its `Button` looks mapped to the four meanings, whose table is data; the citation test), and the parts' doc comments and props (`Gallery.entries.test.tsx`: a comment is no syntax).
   A test never reads a class name: a look is the pins' picture; a behaviour is a role, an order or a `data-` mark. `scripts/src/test-habits.test.ts` holds this: the lines that read one today are counted by file in its pinned list, which only shrinks.
   A stand-in of a service answers the service's refusals (its bounds, a body too large), or its comment names which it lacks; its parity test runs each refusal against both (`bff/tests/memory-storage.ts` answers the write bounds with a 400, as c-storage does). `ui/src/fake.ts` is a stand-in too: a call's right is read from one list both sides test, and a refusal it lacks is named above the call (`ui/src/fakeRights.ts`, held by `scripts/src/fake-rights.test.ts`).
4. **The test names are the cases.** Once built, each test's name is its case's sentence alone, or the
   sentence after its plan's slug and row (`staff-list#8:`), never after a bare number, which points to no plan; the
   plan's table stays as it was at its commit, never kept in step. *Rejected:* a test-case file
   beside the tests. It repeats the names, and goes stale at the first test nobody copies in. An eslint `no-restricted-syntax` in test files holds the name: an `it`, `test` or `describe` name that starts with a digit, with a review's tag (`C14:`, `B2 row 9:`) or with `row`, `case`, `item` or `step` and a number, or ends with a bracketed review tag, goes red.
5. **One review, of everything `pre-merge` holds that `main` lacks, only where it is worth it,
   once the checks the section on `pre-merge` names are green, at most once a push and over what `main` has
   gained since the last review; a step or a piece reaching `pre-merge` gets its own checks and
   the human's look, not a review.** *Worth it* means the held change is code a user meets in the
   app's screens, sign-in, money, a client's data, or what runs on the shared environment, in CI or in a deploy.
   A change that moves no screen (a gallery part, a design-system value, a document's prose) gets
   no review: its check is its gates and the human's look. *Why:* the human, 11-21, on a
   landing of components that took three whole checks and a review: "thanks, and for the build of
   components, whole check is not really neccessary each time, don't you think so? Just review
   what really worthly". The reviewer is a model other than the one that
   wrote most of those commits, counted by the `Co-Authored-By` lines. It reads the work of several
   authors at once, so no one author's model can be ruled out. The one that wrote most shares the
   blind spots of most of what is read. It asks, in order, whether the code is boring and simple,
   whom each new memo is for and whether it sits in its one home, whether it is consistent,
   maintainable and secure, and of each test whether breaking its case would turn it red. *Rejected:*
   a review of each step or piece before `pre-merge`, which this rule asked until 2026-11-19: the
   human, "we should only do this kind of review right before merge code from pre-merge to main".
   *Rejected:* the author's model reviewing its own code. It shares the blind spots that wrote it.
   A finding that blocks (a defect, a wrong fact) is fixed on `pre-merge` and re-checked by the
   touched package's gate, and by the whole check only where the fix itself touches what the
   whole check is for (the list in the section below); the rest becomes an open item or a note. Each finding is listed and tagged `[FIXED]`,
   `[REJECTED]` or `[DEFERRED]`, with its reason; a deferred one names where it went.
   **One review, one fix pass, and that pass's own gate, by the line above, is the re-check.** The reviewer may be
   asked to reread the fixed lines; nothing else reads the work again. What a second round would
   raise is deferred by the tagging above, never handed to a third reviewer — with one exception,
   deferred in no round: a finding whose text, acted on, would cost something that cannot be
   undone. A fix that meets the same red twice stops there
   ([pacing](collaboration.md#pacing-one-piece-at-a-time)'s budget), and the stop is reported as a
   diagnosis the human hears. *Rejected:* rounds until the reviewer has nothing left to say. A
   second reviewing model costs a whole read of the work to confirm what the fix pass's own gate
   has already read back, and rounds with no cap have no end a session can name.
   A finding made without context that a memo or the plan
   already holds is rejected, naming that home. *Why:* treating every finding as a bug erodes
   trust in the memos, and treating none as one misses real defects.
6. **A flaky red is a defect: never retried until green.** A rerun may reproduce it, but its
   green is no verdict. A rerun gone green teaches a session to rerun past a real red, and with
   several worktrees running at once, load is the normal case. *Rejected:* a retry setting,
   which greens the real red too; a longer timeout, which hides the cause.
   No test waits a fixed time, for an end or to hold a call open; a test of "nothing more happens" holds the clock past the latest moment; a stand-in holds a call on a promise the test releases; a poll of a real process goes through the package's one `until`. A lint refuses a `setTimeout` inside a `new Promise` in a test file. A wait inside a test is shorter than the test's limit, so that the red names what was not found (`ui/tests/wait.ts`'s `SLOW`, and a lint refuses a typed wait at the limit or past it in a UI test).
   A package's limit is its own (`ui` 20 s, `scripts` 120 s, `visual` 240 s; `vitest.config.ts` says each), and a sweep states its own beside its measured time. A test or a job past half its limit is a finding and its cause is found (`scripts/src/shard-times.json` holds each file's time, written by `pnpm --filter @credo/scripts run times`, which runs at Friday's close); a limit is never raised to fit.

   **Run what can change a conclusion:** nothing for a read-only task; while iterating, whatever
   answers the session's question (a typecheck, one test), which is not the gate and is never
   reported as one; the gate, one command, before a stop or a commit: the touched package's at a
   commit, plus the citation test ([below](#the-whole-check-on-pre-merge)); the whole check on
   `pre-merge` only where that section says, never on each merge result (where the orchestrator's page replaces this, the note under "In short" holds). *Rejected:* the whole gate
   at every step or every merge. Several worktrees run at once, and a full run's minutes buy no
   verdict a smaller gate does not already give.

   **The gate is one command: `pnpm check` for all the TypeScript packages (`pnpm-workspace.yaml` lists them), on `pre-merge`,
   and `pnpm --filter @credo/<pkg> check` for one package.** Run the first line below for all the packages, on
   `pre-merge`. Run the second for one package:

   ```sh
   pnpm check
   pnpm --filter @credo/<pkg> check
   ```

   You will see one log, and its last line says how the run ended:

   ```text
   == exit <code>
   ```

   The root's is `package.json`'s
   `scripts.check` (`bash ops/gate.sh`), each package's is its own `scripts.check`
   (`bash ../ops/gate.sh <pkg>`), and both run [`ops/gate.sh`](../../ops/gate.sh). It runs
   typecheck and test through `run_each` and eslint, prettier and knip through `run_step`, each
   whatever any other did. It waits for the load and the gate lock, and writes one log ending
   `== exit <code>`. **A session reports the gate by running that command and citing its log; it
   builds no gate from steps.** A step the package lacks is named in the log's `== steps:` line as
   skipped. A skip is not a pass, but the standing skip is not a red: `walk` has no `test`
   script, so every whole gate, green ones included, ends `0+1skipped` for tests. A new skip is
   the one to question. A `<pkg>` that does not exist aborts in the first step, so none of the five runs, and writes
   no `== steps:` line, so a log without that line is itself the signal.
   *Why:* two sessions on 2026-11-07 each assembled a package gate by hand, one of the five steps
   missing from the second; the two lint errors it let through reached `main` and would have
   failed the deploy's own job whatever else was fixed. **What the command does not do:** it does
   not cover the Go services, whose gates are `make check` in each of `services/c-storage/` and `services/audit-backbone/`. A bare `walk/run.sh` takes no
   lock, so a gate started during one still reddens it. And `pnpm -r run check` exists and is the
   wrong command (a gate a package on one lock, with eslint, prettier and knip run once a package). Its
   details are in `ops/README.md`'s "The gate". **A whole green gate also leaves one line** (the code tree's id, the commit, the time) in `gated-trees.txt` in the credo root's logs folder, and a piece's full run (`ops/full-run.sh`, retired on the Mac: [`ops/README.md`](../../ops/README.md#the-full-run)) skips the walk and visual package checks when its tree is there, naming the gate's commit and time, and runs them first when it is not. **A plan in `docs/plans/` written before
   2026-11-09 may spell a hand-assembled chain of the five steps: it was true when written and is
   a dated record, not a living document, so it is never read as the current way and never
   edited to match.** **A branch's green describes the branch, not the tree the
   deploy will check**, so the whole check belongs on `pre-merge`, where the pieces meet, and
   `main` is moved only to a tree it has checked
   ([below](#the-whole-check-on-pre-merge)); a piece takes `pre-merge` in before its own checks, as
   [pacing](collaboration.md#pacing-one-piece-at-a-time) says.
7. **The screens are the end-to-end check.** Each person's part of the business's day is walked
   screen by screen, on that person's device. The map places each walk: the day's stages
   across, its people down; an empty cell shows what is missing. A walk shows the main path and
   each kind of failure once; the variations stay in the machine's tests. Each screen has two
   readers. The machine compares its look with its committed base image, raw: a moved pixel is any
   pixel whose colour moved by any amount, a softened edge's included, and one is a red.
   Between a walk's two passes only, a picture at most 1,000 px apart reads the same and is named in the verdict as
   within the tolerance (`PASS_TOLERANCE_PIXELS`; the human, 2026-12-01: "can we ignore this kind of mistake? if 2
   images diff is less than a threshold, just consider they are the same"); above it, it is red, and against the
   bases nothing changes. The same
   input gives the same picture. A date, a name or anything random is fixed at its source (the data
   set, the fake, the stack's seed). A mask, a box of one colour, covers only what a unit test holds
   and the human need not judge, and names that test. The run script prints the raw count of moved
   pixels for every comparison it makes. The run takes each walk a second time on fresh stacks, red
   on any pixel between the two, when the walk's pictures moved or are new against its bases or a
   cause of steadiness changed since it last read 0; `walk/run.sh`'s header names the causes.
   *Amended* 2026-11-29 by the human's yes (08:50). *Rejected:* a tolerance against the bases, and a comparator that
   skips anti-aliased pixels: it hides a picture that is not steady, and the next real move of one
   shade inside it. *Rejected:* a mask over what moves, such as a card's frame: the human judges the
   frame. The human answers yes or no for the business, from the picture and one short question,
   one answer a screen. A yes holds until the screen's version moves. The version is computed
   from the screen's own markup, in both languages, and the style rules that match it. Its one
   home is `versionOf` in `visual/src/capture.ts`. The answers are kept in the answerer's browser,
   under the name typed there. They reach the machine as the block the answerer copies into the
   chat. A "no" becomes a case in the table and reopens its piece; the walk holds neither the work
   nor the merge, and a point not yet answered stays open in the piece's record while the next
   work goes on ([confirmation points](collaboration.md#confirmation-points)). A feature is done
   for the business when none of its walks holds an open "no". *Rejected:* a gallery of every
   screen that asks nothing. It makes the human read,
   and finds nothing missing: a picture shows only what was built. *Rejected:* a base image per
   captured case, hundreds of them, rewritten by any layout change. *Rejected:* keying a yes to
   the screen's words, this rule before 2026-11-03. Its price: a screen whose look changed under
   the same words kept its yes, unseen, and each screen was asked once a language. It rested on
   an earlier rejection, keying a yes to the pixels, as a new value would re-ask an answered
   screen. That no longer holds: a date or a name is fixed at its source (above), and two builds
   of one commit give every screen the same version, as `visual/src/capture.test.ts` holds.
8. **Coverage is 100 %, and every line left out says why.** The gate is 100 % of statements,
   lines, functions and branches. A line the tests do not run is tested, or carries the coverage
   tool's ignore hint, its reason starting with one of three words: `unreachable`, no input in
   any environment runs it. `elsewhere`, another gated layer checks it, named. `untested`,
   reachable and nothing checks it: we choose not to cover it, and say why that is accepted.
   Under a v8-based runner: `/* v8 ignore next -- untested: a timeout, rethrown */`. The
   `untested` hints, found by one grep, are the risk list a review reads, not the percentage. A
   whole file another layer owns, such as an entry point, is excluded in the coverage config,
   its word and reason beside the exclude. *Rejected:* only tested or deleted, with no hint, the
   old app's later rule. Real defensive code then gets a test that exists only to cover it, or
   is deleted, and "we choose not to cover" has nowhere to be said. *Rejected:* a threshold
   below 100, where a new untested line gets in while the number holds.
9. **A test reads a count or a position of the live app's data from the code, or runs on a fixture; never a literal of
   it.** The dictionary's key count is `flatten(DICTIONARIES.en).length` and a key's line is the one `findWords`
   gives. *Why:* 34 of the 36 commits that touched `scripts/src/words.test.ts` in one week changed only such numbers,
   and every piece that adds a word paid it again. `scripts/src/test-habits.test.ts` refuses a typed count of a list the app names in capitals, but for those its pinned list holds, which only get fewer.

## The whole check on `pre-merge`

> **The way of working in force is the orchestrator's: its page is the CLAUDE.md on the `orchestrator` branch.** Where that page replaces a piece's quick check, a landing's own gates, the whole check's timing or the move of `main` (a piece merges on its coder's light check, `pre-merge` is checked in batches, and the long check runs at the human's ask before `main` moves), the bullets below about them do not apply; the text is kept until the kit carries the lean way. What it changes is in short in [section 8 of the first-change page](../partners/first-change.md#8-run-the-checks-then-hand-it-in).

Rule 6 says what a gate is. This says where each runs.

**`pnpm lists`, from a worktree's root, runs the tests that hold a hand-kept list** (the words, the
routes, the gallery's lists, the citations), in about 22 seconds, as part of the check before a piece
lands. The tests it runs, and those left out with when each is run by name, are
`scripts/src/lists.ts`'s.

**A finished piece merges into a branch
named `pre-merge`, never straight into `main`, and a piece's branch starts from `pre-merge`'s tip.**
*Why:* `main` lags `pre-merge`, so a piece started from `main` would miss the work landed since.
A collision between two pieces' files (a page citing a file another piece moved) would meet
only on the shared branch. The one-second citation test shows it before the landing once the piece
has taken `pre-merge` in.

- **A piece's own check at each commit, its quick check, is the touched package's whole check
  (`pnpm --filter @credo/<pkg> check`) plus the citation test,
  `pnpm --filter @credo/scripts exec vitest run src/citations.test.ts`**, about one second, for
  every piece and not only for a page. *Why:* "its touched tests" alone lets format, lint,
  unused-code and coverage faults, and pages citing a file a code change moved, onto the branch
  everyone shares, where each holds back all work until the next run. A code piece that moves a
  file adds `scripts/src/counts.test.ts` to the same command (`vitest run src/citations.test.ts src/counts.test.ts`), whose rules name code files.
- **For a change to `.md` files only, the citation test is the whole check.** No formatter
  governs markdown here (`.prettierignore` excludes `*.md`), and no typecheck, lint or knip step
  reads a `.md` file; a "prettier exit 0" on a documents change read no file and is not reported
  as evidence. The citation test reads every living document's citations, and a conflict marker
  in `docs/open-items.md` or a link to a heading that moved is read by a person, not by a step.
- **A landing whose code touches one package (and `.md` files) is checked on `pre-merge` by that
  package's own gates and the citation test, and `main` moves on their green.** A package's own
  gates are its `pnpm --filter @credo/<pkg> check`, which is `bash ops/gate.sh <pkg>`: typecheck
  and test (coverage at 100 %) of that package, then eslint, prettier and knip over the whole
  tree. A landing that touches `ui` is checked by `ui`'s own check and by `visual`'s
  (`pnpm --filter @credo/visual check`) too, since `visual` draws `ui`'s screens and the gallery
  and is the one gate that sees a look move. *Why:* the human, 11-21 (quoted in rule 5).
- **The whole check (`pnpm check`) runs on `pre-merge` where a change can break more than its
  package: a landing that touches two packages or more; a file another package imports (a file
  named in a package's `exports`, in `shared`, `bff`, `scripts` or `ui`: `shared` is imported by
  every package but `site`, `bff` by `scripts`, `ui` by `scripts`, `visual` and `walk`, `scripts` by
  `walk`; `site` imports `visual/site/gate.ts` by path, so a change there can turn `site`'s gate red); the root's config or the lockfile; and once more before the day's push, over what
  `main` has gained since the last whole check.** It runs only when `pre-merge` has moved past the
  last commit it checked. The orchestrator starts it at the first stop after such a landing. It reads
  `git rev-parse HEAD` in `pre-merge`'s worktree as it starts, since the gate's log does not name
  the commit it checked, and nothing lands on `pre-merge` while the check runs: the tree would
  change under it. **It starts when no other process holds the machine, and a human's ask for it
  starts it at once.** *No other process holds the machine* means the test lock is free, the gate lock is free, no other session's gate
  or timed run is going, and the load is under 8 (the load rules below). *Why:* a busy machine
  gains nothing from a run that waits behind another, and a free one gains nothing by waiting.
- **A green moves `main` to the commit that run checked, not to `pre-merge`'s tip; a landing of
  one package moves it to that landing's commit on its own gates' green.** From
  `main`'s worktree, run:

  ```sh
  git merge --ff-only <that commit>
  ```

  You will see a fast-forward to that commit. So `main` holds only checked trees: each commit it holds passed its package's gates, and the whole check has passed over what it gained since the last one before each push.
  Pushes and deploys stay as they were, the human's.
- **A red names its step and is fixed forward on the piece's branch, which lands again, or the
  piece is taken out by a revert of its landing on `pre-merge`, never by rewriting `pre-merge`:**
  branches started from the tip hold its commits. Landing a reverted branch again is a no-op:
  after `git revert -m 1` of a landing, merging the same branch with nothing new on it says
  "Already up to date." and its work stays out. Only reverting the revert brings it back. New
  work never waits on a red. A red made of this machine's stalls is read by
  [the load rules](#the-load-and-what-a-red-means-under-it), and a rerun is diagnosis, not a
  verdict.
- **A piece counts as merged when `main` holds it**, at the fast-forward, not at the landing.
- **Flips:** the orchestrator's start becomes a timer if work ever lands on `pre-merge` while no
  orchestrator session is running, or if a landing that needs the whole check waits on a stop that does not come; the piece's start moves back to `main` if pieces are taken out of `pre-merge` more
  than rarely; the check gets a second, detached checkout if landings waiting on a run pass ten
  minutes a day.

*Rejected:* the whole check held to a two-hour clock, which this section asked until 2026-11-21: a landing of one package waited on or paid for a run its own gates had already read back.
*Rejected:* the whole check at each landing that touches one package: three runs and a review, about 51 minutes, on one landing of `ui` and documents alone (piece 213's first landing, 2026-11-21).
*Rejected:* the whole check at every merge result: a whole run per landing, for a collision the
one-second test shows first.
*Rejected:* a scheduled job in the
human's terminal, which runs with the human's full rights outside the sandbox and takes the shared
lock unannounced.

## Running a check on this machine

A gate is a command and a log ([rule 6](#the-rules)), and both are shaped by the one machine every
session shares. **These rules belong to no single kind of work:** a build, a review, a diagnosis, a
one-off script and a log read are each held to them. *Why:* they were learned over seventeen runs of
one kind and then learned again, wrongly, by the others. Two sessions on 2026-11-07 wrote a gate
log whose own exit marker could not be read, within an hour of each other, each having worked it out
alone.

### The load, and what a red means under it

- **Read the load right before a whole check and wait for it under 8; once the run starts, its own
  load tells nothing.** The test step drives the load past 8 alone: on a quiet Mac, 1.88 at the
  start, 8.07 a minute in, 35.42 in the middle, 12.53 near the end, from the vitest workers.
  A solo run reaches 35, so load during a run cannot tell a contended run from an uncontended one.
  Runs went red at load 10 to 45 on files the piece never touched, each one green on a rerun.
  The next rule's different-failing-set test is what decides, not the load.
- **A red made of timeouts in files the change cannot reach, with a different set of files failing
  each time, is this machine stalling, not a red.** One red met twice is the same files twice; the
  two are told apart only by whether the failing set changes, so the report says which it is.
  *Guard:* run those files alone, then rerun the whole check, and **name the first red in the
  evidence rather than hide it** — a green rerun does not unmake it, and [rule 6](#the-rules)
  refuses a rerun as a verdict.
- **Read each red's actual message before calling it load.** A five-second timeout and a failed
  assertion are different findings, and a go-ahead names the non-timeout case in advance.
- **A log ending `Failed` with no assertion line, or `exit 137` with no output, is a kill from
  outside, not a red:** read where the log stops before calling it one.
- **A chain of steps hides everything after the first failure, and `&&` never reaches knip**, so a
  chain's red has told less than it looks. The gate command does not chain: it runs every step
  whatever another did, and a red names its step with the others still shown. Where load is the
  cause, rerun the one command by package (`pnpm --filter @credo/<pkg> check`), not a hand-built
  chain.
- **`ui`'s tests have failed in whole checks in files the change did not touch**, and passed on a
  rerun at lower load (`docs/open-items.md`, item 56, which names `SignIns.test.tsx` and
  `MyDeliveries.test.tsx` and holds the later sightings; it records the cause as not known for
  `ui`, so load is a suspect there, not a finding). The one command passes no worker flag, so the
  old `--maxWorkers=4` is not available through it. A `ui` red is run alone and then
  the command rerun, per the failing-set test above. The first red is named in the evidence,
  never tuned away.

### The gate lock

**One whole run at a time on this machine,** held by a lock directory at the credo root's
`.gate-lock` (the default of `ops/gate.sh` and of `ops/lib.sh`'s `one_off_lock`; `ops/full-run.sh` only refuses on it), never held at a stop.

- **Take it in one loop that also waits for the load,** rather than a bare `mkdir` that fails and
  leaves the session deciding what to do next. That wait refuses an empty or non-numeric `uptime`
  reading and logs each wait, or the loop takes the lock above the ceiling.
- **Release it from a `trap` on EXIT, not as a last line, and delete the lock's `owner` file before
  `rmdir`.** A red exit skips a last line but not a trap, and a lock left held costs the next
  session its whole budget waiting on a run that is not there.
- **The report says whether the lock was free at the end.**
- **Every script the human runs holds it, a one-off included,** under an id of its own: `ONE_OFF_ID`, eight hex
  characters, set on the script's first lines and printed on its log's first line. The owner file is one line,
  pid first: `pid=<pid> id=<id> started=<date time> epoch=<seconds> script=<path> log=<path>`
  (`ops/lib.sh`'s `lock_owner_line`; the gate's id is `gate-<pid>`). A one-off calls `ops/lib.sh`'s `one_off_lock`
  before anything that tests or writes, and its EXIT trap, `one_off_unlock`, removes the lock only while the
  owner's id is its own. It never `exec`s while it holds the lock, since `exec` drops the trap. It exports
  `GATE_HOLDER=<its pid>`: `ops/gate.sh`, `ops/full-run.sh` and `walk/run.sh` take a gate lock whose owner's
  pid is `GATE_HOLDER` for the caller's own, not a stranger's. `ops/one-off-template.sh` is the script to copy.
- **The shared test lock has its own helper,** `one_off_test_lock`: the folder every project on this Mac takes for a
  long test run (`/tmp/claude-<uid>/test-run.lock`), taken by `mkdir` after the gate lock and released by the same
  `one_off_unlock`, only when it is the folder this script made. It names no owner and is never cleared; past the wait
  the refusal names the folder and its age.
- **A quick one-off may skip the wait** (the human, 2026-12-29: "plz have an option to common script to skip lock check
  for quick run"). `QUICK=yes`, the template's line, is only for a script of about 5 minutes or less that writes in no
  tree another check reads; `--now` then sets `ONE_OFF_NOW=yes` after `ops/lib.sh` is sourced, and both helpers say in
  one line what is held, take nothing, wait for nothing and remove nothing. Another run may be going on beside it, so
  its red may be the other's doing. It is the human's alone: no session, coder, check queue or gate uses it.
- **A live holder is waited for, and an orphan is cleared.** Before waiting, the script prints how long it
  may wait and until what clock time (30 minutes, `ONE_OFF_LOCK_WAIT`), then one line every 30 seconds naming
  the holder's id, pid and start; after the wait it refuses with exit 2 and takes nothing. A full run's
  `.full-run-lock` is waited for the same way and never cleared. An orphan is removed with one logged line
  naming its old owner, then the lock is taken, in four cases (`ops/lib.sh`'s `lock_orphan`): the folder has no
  owner file and is older than a minute (a run killed while taking it); the owner's pid is not alive; the pid
  is alive but its command line does not name the owner's script (the pid was reused); the owner started more
  than three hours ago (`LOCK_MAX_AGE`; every run is bounded at 90 minutes, so that holder is hung, and the log
  names its pid for the human to stop). Nothing is ever killed. The gate clears an orphan the same way.

*Why:* two whole runs at once share the cores and the ports, so one's red can be the other's doing;
`mkdir` is atomic, and there is no `flock` here; a lock left by a killed run, cleared by hand with an
`rm -rf` pasted from a refusal, cost the next run its start. *Rejected:* a bare `mkdir` with the decision
left to the caller, a release on the script's last line, and a lock cleared on its age alone while its
owner is provably the one running.

### The log is the receipt

- **A log's name carries the date and time it was made, and the stamp is written by `date` inside
  the script that creates the log** — never typed, never remembered. `ops/lib.sh`'s `log_start`
  does it (`<date>-<time>-<script>-<env>.log` in the credo root's `logs/`); a log a session writes
  by hand follows `<YYYYMMDD-HHMM>-<stem>.log`, from `$(date +%Y%m%d-%H%M)` in that same script, in
  the same folder
  ([the loop](collaboration.md#the-loop)). Every log a report cites is then pasted from `ls`: five
  reports in five days sent a reader to a log that did not exist.
  A stop's report cites its log by path. The record it lands in says the
  verdict in words and names no log ([documentation](documentation.md#nothing-machine-local-or-personal-in-a-committed-file)).
- **A `== exit` line is never written by hand, and it is never read through a pipe.** Put it in a
  small bash script that runs the check, saves `$?` into a variable, releases the lock, then appends
  `== exit $rc` itself (that is for a one-off script; a gate is the one command, which writes it). A step piped through `tail` reports the `tail`'s exit and loses its own; zsh
  leaves `PIPESTATUS` empty (it is `pipestatus`), which is how a hard-coded `== exit 0` once stood
  in for a status nobody had read; and unquoted, the line ends `== exit` with no code.
  **[`ops/lib.sh`](../../ops/lib.sh) prints it correctly — call that rather than hand-roll the
  line**, since every one of these faults was in a gate assembled by hand. *Why:* a receipt whose
  own marker cannot be read is the same class of fault as a check that cannot fail. Five runs in
  five days wrote one. The last two printed `== exit done`, which looks like a terminator and tells
  a reader nothing.
- **A rerun does not reuse its log's name.** Reruns that kept one stamped name overwrote the red
  runs, and that evidence no longer exists: stamp each run, or suffix the rerun.
- **A suite rerun after a fix is not one whole green run.** A one-file run's `== exit 1` may be the
  package-wide coverage threshold rather than a failing test: say which it is, since the exit line
  alone reads as a red.
- **Cite which log proved which part of the stop,** since a resumed session's report is read against
  the files on disk. A build handed for a look keeps its own log. A watcher armed with
  `ls -t | head -1` right after a launch picks the previous log, so name the new log's path.
- **A green measured before a later fix does not cover that fix.** Lint, prettier and knip only ever
  saw the sha they ran on, and knip is the one that objects to a newly exported symbol: re-run over
  the final tree, taken in with `pre-merge`, before calling it done ([rule 6](#the-rules)).

## Hazards no gate catches

Rule 8's hints carry two, the reasons the old app refused hints:

- **A hint's range wraps only what its reason names.** Code added inside a range, or after one
  never closed, hides while the gate stays at 100. The old app hid an access check that way,
  and 95 lines behind one unclosed range. *Guard:* a diff touching a hinted range is reviewed as
  new code, and rule 5's reviewer reads each new hint against its reason.
- **A hint over code that runs is a claim no gate checks.** *Guard:* in a scratch run, remove
  the hints, re-run coverage and read what ran inside each range. A body that ran is a hint to
  delete.

## History of this file

Decided 2026-10-27, after reading the old app's QA process.
Last amended 2026-12-24, from the week's review's revisions below (R18, R20 to R23); before it 2026-12-17, from the week's review's revisions below (R4, R11, R19, R21); before it 2026-12-10, from the week's review's revisions below and the dev-memo campaign's read of the rules against the code; on 2026-12-06, from the memo review of the code: the count of packages; on 2026-11-21, from the human's word, "thanks, and for the build of components, whole check is not really neccessary each time, don't you think so? Just review what really worthly": the whole check and the review run only where they are worth it, not at each landing of one package; on 2026-11-20, from the human's word that the whole check may run before its two hours are up when it is really needed and nothing else holds the machine; on 2026-11-19, from the human's ask that the review come once, right before `main` moves, and not on each step or piece; on 2026-11-11, a line on logs in records, and from the human's proposal that the whole check stop gating each merge:
a finished piece lands on `pre-merge`, the whole check runs there at most every two hours, and
`main` holds only checked trees. This file holds the rules as they stand; their history is in
`git log`.

Revised 2026-12-03, the human's words "all yes" to the week's review: rule 3 holds that a look jsdom cannot compute is the walk's and the pins' picture and no
new test reads a stylesheet (R32); rule 4 names a test by its sentence alone or after its plan's slug and row (R33);
rule 7 and its "Rejected" line carry the 1,000 px tolerance between two passes (R35); rule 9 minted for a count or
position read from the code (R36). Revised 2026-12-10, the human's words "all yes, as recommended" to the week's review: the count of rules reads nine (R23), rule 6 says no test waits a fixed time (R24), and rules 3 and 4 are held by a lint in test files (R25). Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: rule 6 names the three shapes of a wait that is none (the clock held, a promise released, the package's one `until`) and a lint refuses a `setTimeout` inside a `new Promise` in a test file (R10). Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: rule 3 holds that a stand-in of a service answers the service's refusals or its comment names which it lacks, and its parity test runs each against both (R4). Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: rule 6's limits read a package's limit as its own, a sweep states its own beside its measured time, a test or a job past half its limit is a finding, and a limit is never raised to fit (R11). Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: the lint of a test's name reads `describe` as well as `it` and `test`, and refuses a name that starts with a review's tag or with `row N:`, `case N:`, `item N:` or `step N:`; about 320 names in 60 test files were renamed to their sentences alone (R19). Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: a rule about which files may name or draw a thing is a lint with its allowed files, and the scans of `.ts` and `.tsx` text that said it (`sees.test.ts`, `ListPage.test.tsx`, `appTheme.test.tsx`) became that lint and left their tests (R21).

Revised 2026-12-24, the human's words "yes to both, as recommended" to the week's review: rule 3 holds that a test never reads a class name (R22) and that the browser's fake is a stand-in too (R18); rule 6 holds a wait shorter than the test's limit (R23) and `pnpm times` at Friday's close (R20); rule 9 refuses a typed count of a named list (R21).
