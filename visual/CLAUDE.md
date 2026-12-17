# visual
Stack: Vite's module loader, jsdom, Vitest · Gate: `pnpm check` from the root, which runs this package's typecheck and tests at 100 % (`visual/vitest.config.ts`'s `thresholds`) · Ship: `.github/workflows/walks.yml` publishes the page `pnpm report` writes (into the credo root's `walks/` locally)

The walks page: every screen of every walk, drawn from the app on the fake in both languages, as one
file a non-coder opens and answers yes or no. No browser, no picture.

## What belongs here, and what does not

- **A screen on the page** belongs here: its scene, sentence and question, in `visual/src/walks.ts`.
- **The screen's own test belongs in `ui`, its walk belongs in `walk`.** The base image is `walk`'s;
  this package holds none and meets it only through the screen's `id`.
- **The page's own browser code belongs here too:** `visual/site/` (`page.ts` the page, `gate.ts` the password box it shares with the docs site, whose change moves that box too), and `visual/src/capture.ts` with `visual/run.mjs` (`pnpm report`'s build: each screen drawn in both languages into the folder written).
- **The fake data and the `cue` a scene names belong in `ui` and `shared`.**
- **The screen widths belong in `shared`:** `WIDTHS` in `shared/src/widths.ts`, which this package names `DEVICE_WIDTH` in `visual/src/walks.ts`.

## The directories of `visual/src`

None: flat is the answer, and the package's real problem is not its directories but
`visual/src/walks.ts`, its long file, which is another piece's work.

## The file to copy

- **A walk:** the entry with `id: 'operator-delete-client'` in `WALKS`, four screens, each a scene.
- **A step:** a `Step`, named by a key of the app's dictionaries.
- **A question in Vietnamese:** a line of `visual/site/questions-vi.json`, keyed by the English text.
- **A walk's test:** `walks.test.ts`'s "puts the client delete walk last: four screens, each a scene for the operator on the delete page, the page and the deleted list on the main path, the wrong code and the failure on the wrong one".
- **A test that needs the credo root:** `visual/src/home.test.ts`, which makes one, a bare repository
  and a worktree, through `visual/tests/repo.ts`'s `makeRoot`.

## This package's own rules

What a screen owes is [Before a new screen](../docs/conventions/code.md#before-a-new-screen); these
say what each checks. Marks: [How to read a rule](../docs/conventions/code.md#how-to-read-a-rule).

- **VI1 · holds · check:** a new screen is a `scene` (`path`, who, `cue`, `steps`); `mock` is only in piece 1's
  walk (`admin-setup`), and no later walk takes one.
- **VI2 · holds · check:** a screen's `id` is the name its spec gives `at('…')`, the two lists equal
  ("names every screen of every walk as the walk specs do"). A screen that exists at one width (a phone-only sheet, a
  tablet-up menu) may name its `device`, and its scene runs at that width alone.
- **VI3 · holds · check:** a screen has its `sentence` in both languages and one `question` whose
  Vietnamese is in `questions-vi.json` ("holds a Vietnamese question for every question"). A failure is `path: 'wrong'`.
- **VI4 · holds · check:** a step names a dictionary key, never the words; a cell's own words from the
  data are `text: true` ("names each step of a scene by words both languages’ dictionaries hold"). A
  screen about what loads after a press ends on a `see`.
- **VI5 · next copy · reader:** a scene opens as its spec opens the screen (who, `cue`, address).
  Some walks have a test reading the spec for it ("opens each passkeys scene as the passkeys spec
  opens it"), some do not; a new walk gets its own.
- **VI6 · holds · reader:** a new walk goes at the end of `WALKS` and into "The walk spec’s screens
  equal the walks page’s list" by hand, which indexes `WALKS` by position.
- **VI7 · holds · check:** a screen's markup is the same in two builds of one commit, or every
  version moves: the day is `DEMO_TODAY`, generated ids pass `steadied` ("Two builds of one commit").

## Non-obvious facts

- **The page counts no pixel.** A screen's `versionOf` hashes its markup in both languages and the
  style rules that match it; a moved version marks the answer "changed" and asks again
  (`visual/site/page.ts`'s `statusOf`). A pixel moved in `walk` asks nobody here.
- **This suite reads `walk`'s source as text** (`walks.test.ts`'s `specFiles`): a reformat of a spec,
  or a renamed `at`, reds this package with no behaviour changed.
- **The page draws a screen in its person's device frame, in an iframe at the device's width, and the address is the link
  to the view:** `visual/site/page.ts`'s `hashOf` writes `#walk/screen/language/device` as the view changes and
  `openHash` reads it; a device that is the person's own is no chosen width when the link is opened.
- **A scene's words are read after React's hidden second pass:** a closed fold keeps its panel in a hidden
  `Activity` that React draws after the first commit, so `visual/src/words.tsx`'s `drawnSceneWords` lets React finish
  before it reads, or the words and the markup lack the folds' contents.
- **A step waits for the page to stand still** (`runSteps`); a late-drawing screen with no `see`
  step is captured half-built, on a loaded machine only.

## Where the rest is

- The big picture: [`architecture.md`](../docs/architecture.md#at-a-glance).
- The cross-package rules: [`code.md`](../docs/conventions/code.md).
- The sibling to copy: [`walk/CLAUDE.md`](../walk/CLAUDE.md), the browser half of the same screens.

Revised 2026-12-03, the human's words "all yes" to the week's review (VI2: a screen may name its `device`).
