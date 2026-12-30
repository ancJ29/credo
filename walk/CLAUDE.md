# walk
Stack: Playwright on Chromium · Gate: `pnpm check` from the root typechecks and lints this package and runs no spec; the real check is the `walk` workflow on GitHub (`.github/workflows/walk.yml`, started by a push of `candidate`, the check queue's `candidate` item), and `walk/run.sh <walk> --fake-look` or `--only` for the small loops on the Mac · Ship: none

The browser walks: one spec per walk, each screen shot in two languages at three widths, on the fake
and on a stack, the pictures counted raw against the bases (GitHub's last green run's, listed by sum in `walk/pictures.sha256`) and, up to 1,000 px a picture, against each other.

## What belongs here, and what does not

- **A spec, its two projects, its row in the walk table and its base pictures' lines in `pictures.sha256`** belong here.
- **A screen's scene and question belong in `visual`;** its own test and its steps' replay, in `ui`.
- **The pixel reader and the count belong in `scripts`;** `walk/support.ts`'s `shot` only calls it.
- **The screen widths belong in `shared`:** `WIDTHS` in `shared/src/widths.ts`, which `walk/support.ts` re-exports.
- **`walk/legacy-capture.ts` is not a spec:** it photographs the old app, run by `ops/legacy-capture.sh`.

## The directories

None to decide: the package has no `src/`, its specs are already a directory (`walk/specs/`) and its root
files are named one by one in `walk/tsconfig.json`.

## The file to copy

- **A spec:** `walk/specs/operator-delete-client.spec.ts`: `FULL`, `exactly`, `open`, `walk`, then the
  loop over widths and languages.
- **Its table row:** the `WALKS` line in `walk/run.sh`; **its projects:** the `-fake` and `-full` pair
  in `walk/playwright.config.ts`'s `projects`.

## This package's own rules

Marks: [How to read a rule](../docs/conventions/code.md#how-to-read-a-rule). What a new screen owes
is [Before a new screen](../docs/conventions/code.md#before-a-new-screen).

- **WK1 · holds · check:** every spec is in some project and every project runs exactly one spec
  (`testMatch`), or pictures land in another walk's folder ("runs every spec file in some project",
  `visual/src/walks.test.ts`).
- **WK2 · holds · reader:** a walk's name stands in its projects, its `WALKS` row and the literal in
  the spec's `FULL`; nothing compares the literal.
- **WK3 · holds · check:** a spec compares nothing with a base: every picture goes through `shot`,
  every screen is named by `await at('…')`, and no `toHaveScreenshot` or tolerance appears.
- **WK4 · holds · reader:** a textbox or a label is found by `exactly(words.…)`, the whole label with
  an optional star; a button by `exact: true`. A list's record is found by its name alone: on a phone `GroupedList`'s row is a button named by the
  name, `page.getByRole('button', { name: exactly(name) })`; from 768 the name is a button only where the record opens a
  page, and plain words where it opens nothing (an operator, a waiting sign-up, a passkey), so the lookup is
  `page.getByText(name, { exact: true })`, which never takes `KH-001` for `KH-0010`. Never `.first()` over a cell's text or a `data-testid`.
  `walk/support.ts`'s `recordWith` is that lookup at each width, and `rowOf` finds a record's row by it; a new lookup of a record copies it. Every spec that defines
  `exactly` holds it byte-identical: copy it as it is.
- **WK5 · holds · reader:** an `expect` on what the screen shows follows every navigation or
  transition, before its picture or a helper's own `expect`. No spec sleeps.
- **WK6 · next copy · reader:** each new step is replayed in jsdom on the real router, in `ui`,
  before the commit (`ui/src/pages/operator/OperatorWalk.test.tsx`;
  only some specs have a replay of any of their steps).
- **WK7 · next copy · reader:** a mask covers only what is minted on every run, and says "Held by"
  the unit test that holds it, as `shot`'s comment asks (`operator.spec.ts` does);
  `operator-team`, `operator-passkeys` and `operator-services` mask without it.
- **WK8 · holds · reader:** a walk that makes or changes a client runs a stack for each test
  (`WALKS`' fifth column, `test`), not one for the pass.
- **WK9 · holds · reader:** an address that may carry a one-time token opens by `gotoQuietly` and is
  waited on by `reachedPath`; Playwright's own error prints the token into a shared log.
- **WK10 · next copy · reader:** a diagnostic leaves with its fix, and code run in the page is a function handed to
  `page.evaluate`, never a string that `tsc` and eslint do not read.

## Non-obvious facts

- **`walk/run.sh` builds the stack once and runs every pass as a job that one of four lanes at once takes** (`--lanes <1-8>`, or `--serial` for one); `--fake-look` runs each walk's fake pass alone.
- **A moved pixel is a raw pixel count against the bases, and between the two passes a picture at most 1,000 px
  apart reads the same** and is named in the verdict as within the tolerance (`PASS_TOLERANCE_PIXELS` in
  `scripts/src/walks.ts`; the human, 2026-12-01: "can we ignore this kind of mistake? if 2 images diff is less than a
  threshold, just consider they are the same"). `retries` stays 0 and `--disable-partial-raster` stays in
  `launchOptions`, or an edge falls two ways run by run; so do `--default-tile-width=4096`,
  `--default-tile-height=4096`, `--max-untiled-layer-width=4096` and `--max-untiled-layer-height=4096`,
  or the menu's gradient falls two ways from machine to machine ([the plan](../docs/plans/2026-10-31-walk-steady.md)).
- **No picture holds the run's day:** a screen that shows today or a day the stack stored has the page's clock held at `DEMO_TODAY` (`page.clock.setFixedTime`) or is handed the reply with the fake's day in it (`piece-2.spec.ts`'s `office-12-profile`), never a text rewritten on the page: a full-page picture draws a part anew.
- **The bases are GitHub's runners':** their names end `-linux` (`BASES_OS` in `walk/run.sh`; `WALKS`' seventh column
  names the project only), and only a green run on GitHub writes them (`--gh-join --write`). On the Mac the verdict and `--write` refuse; `--fake-look` and
  `--only` run and do not compare against the bases.
- **The base pictures are not in git** (their folders, `specs/*-snapshots/`, are ignored): git holds `walk/pictures.sha256`, a line a
  picture, its sum and its path, never edited by hand but to drop a walk that is gone. Each picture is one object of a private
  bucket named by its sum. The shards compare sums; the last job fetches and checks the pictures before the count, which
  refuses to start unless every line has its file. A green run's new list is `bases.sha256` in the folder `walk-bases` that
  `ops/candidate.sh` saves, and the session commits it as `walk/pictures.sha256`; `check-queue.sh --lands` asks that the two be
  byte for byte the same. On the Mac the pictures are in `<credo root>/pictures/`, one file a picture named by its sum.
- **A failed test keeps a light trace, a passed one none** (`trace` in the config: actions, console and the walk's own API
  calls; no DOM snapshots and no screenshots, so nothing runs in the page around an action; the lost driver choice at 1280
  was not a matter of timing but the picture's 1-px instant, below). It is `trace.zip` in the test's folder under the pass's `--output` folder: on the Mac
  `<credo root>/walks/run-<date>-<sha>/pw/<phase>-<walk>-<k>/`, on GitHub the artifact `walk-trace-<shard>` (7 days).
  Read it as files, never in a viewer: unzip it. Seen in a real zip: `0-trace.trace` the walk's own API calls,
  `1-trace.trace` the page's actions (the clicks and fills, each with its log and times), `test.trace` the test's steps
  and its error. The `.network` files are empty and there is no `resources/`: this Playwright records the page's network
  only with `snapshots` on. Beside the zip, `error-context.md` is the page as it stood at the failure.
- **A full-page picture may show the page a width of 1 px for an instant** (Chromium takes a picture taller than the window by first setting the page's size to 1 by 1 and then to the real size, its `captureBeyondViewport` workaround, crbug.com/40727379): every width query flips to its narrowest, so a page that draws a part by width must not keep in that part what a person typed or chose. The order page keeps the driver, the day, a failed step's message and an unsaved form in the page, not in the card the width draws, and the customer's and the product's pages keep their unsaved form so too.
- **`visual` reads these files as text:** a reformat of a spec, or a renamed `at`, reds `visual`.

## Where the rest is

- The big picture: [`architecture.md`](../docs/architecture.md#at-a-glance).
- The cross-package rules: [`code.md`](../docs/conventions/code.md).
- The sibling to copy: [`visual/CLAUDE.md`](../visual/CLAUDE.md), the page that draws the same screens.

Revised 2026-12-03, the human's words "all yes" to the week's review (the 1,000 px tolerance between two passes, WK4's one lookup for a record, WK10). Revised 2026-12-10, the human's words "all yes, as recommended" to the week's review: WK4 says `recordWith` is the exact name's button at every width, no spec holds plain names for a record any more.
