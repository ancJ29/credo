import { STACK_ENV } from '@credo/shared';
import { defineConfig, devices } from '@playwright/test';

/**
 * The walks: piece 1's, the client's admin, and the operator's, each in light at the widths the
 * specs name. They run against the local stack and need a browser, so they run in the human's
 * terminal, by `walk/run.sh`. Piece 2's spec and the operator's have two projects each: `fake` runs
 * on `pnpm fake -- …` and `full` on the stack; every project writes its pictures into
 * `CREDO_SHOTS_DIR` (`walk/support.ts`) and compares nothing: the run script counts the pixels that
 * moved between folders and against the committed base images, raw, with no tolerance. `retries`
 * stays 0 (QA rule 6).
 *
 * `--disable-partial-raster`: with the browser's default a tile is drawn in part, and the edge of a
 * rounded corner falls one of two ways, run by run, on a card's frame and on the logo. The
 * walk-steady probe took the same pictures five times under four settings, and only this one gave
 * one picture every time, in both sets ([the plan](../docs/plans/2026-10-31-walk-steady.md)).
 *
 * The four `--default-tile-*` and `--max-untiled-layer-*` switches make every page one tile. On
 * GitHub's Linux runners one screen's menu gradient came out in one of two versions, one colour
 * step apart, from the page's second row of drawing tiles down, depending on the machine. With
 * every page drawn as one tile the same screen came out the same in 24 takes on 8 runners and 3
 * processor models (two probes, 2026-11-27), and no other picture moved. A page taller than 4,096
 * pixels is cut at 4,096.
 */
export default defineConfig({
  testDir: 'specs',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    // A click, fill or other action whose target never appears fails in 15 seconds, with its locator in the error, instead of
    // waiting out the test's 120 seconds (eighteen such waits cost about 36 lane-minutes on 2026-11-29). It is about ten times a
    // screen's mean on a loaded stack (piece 2's 60 screens, in two tests of thirty, take about 90 seconds in all). The test's own timeout stays 120 seconds,
    // as QA rule 6 asks: this is shorter, not a retry.
    actionTimeout: 15_000,
    baseURL: process.env[STACK_ENV.CREDO_URL],
    // A failed test keeps a light trace (`trace.zip` in its folder of Playwright's output): each action's log and times, the walk's own
    // API calls, the console and page errors. Not the page's own network calls: this Playwright records the network only with DOM
    // snapshots (to see them, turn `snapshots` on for the one walk's project). Snapshots and screenshots are off so that nothing runs
    // in the page around an action. (The lost driver choice at 1280 was not a matter of timing: a full-page picture sets the page
    // to 1 by 1 for an instant, a width query flipped, and a part drawn by width lost what it held; see `walk/CLAUDE.md`.) A passed test keeps nothing.
    trace: {
      mode: 'retain-on-failure',
      snapshots: false,
      screenshots: false,
      sources: false,
      attachments: false,
    },
    colorScheme: 'light',
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 800 },
    launchOptions: {
      args: [
        '--disable-partial-raster',
        '--default-tile-width=4096',
        '--default-tile-height=4096',
        '--max-untiled-layer-width=4096',
        '--max-untiled-layer-height=4096',
      ],
    },
  },
  projects: [
    // Piece 1's walk, named, not the other eleven ignored: a spec added later runs in no project
    // until it names its own, instead of inside this one with piece 1's shots folder.
    { name: 'chromium', testMatch: 'piece-1.spec.ts' },
    // The fake takes the same screens as the full run, and each picture takes at least two shots.
    { name: 'fake', testMatch: 'piece-2.spec.ts', timeout: 120_000 },
    {
      name: 'full',
      testMatch: 'piece-2.spec.ts',
      // A walk opens each of its screens on a client of its own, which the stack makes first: 15
      // openings, beyond the default budget of 30 seconds.
      timeout: 120_000,
    },
    // The lists' walk (customers and products from Excel), the same two ways as piece 2's.
    { name: 'lists-fake', testMatch: 'lists.spec.ts', timeout: 120_000 },
    { name: 'lists-full', testMatch: 'lists.spec.ts', timeout: 120_000 },
    // The office's walk of an order sent to a driver, the same two ways.
    { name: 'orders-fake', testMatch: 'orders.spec.ts', timeout: 120_000 },
    { name: 'orders-full', testMatch: 'orders.spec.ts', timeout: 120_000 },
    // The driver's walk of a delivery with a photo, on the phone's widths, the same two ways.
    { name: 'driver-fake', testMatch: 'driver.spec.ts', timeout: 120_000 },
    { name: 'driver-full', testMatch: 'driver.spec.ts', timeout: 120_000 },
    // The office's walk of each driver's day settled, the same two ways.
    { name: 'reconcile-fake', testMatch: 'reconcile.spec.ts', timeout: 120_000 },
    { name: 'reconcile-full', testMatch: 'reconcile.spec.ts', timeout: 120_000 },
    // The operator's walk, the same two ways: the fake, and the full run on a stack of its own for
    // each language and width.
    { name: 'operator-fake', testMatch: 'operator.spec.ts', timeout: 120_000 },
    {
      name: 'operator-full',
      testMatch: 'operator.spec.ts',
      timeout: 120_000,
    },
    // The passkeys walk, the same two ways: the fake, and the full run on a stack of its own for
    // each language and width, on Chromium's virtual authenticator.
    { name: 'passkeys-fake', testMatch: 'operator-passkeys.spec.ts', timeout: 120_000 },
    { name: 'passkeys-full', testMatch: 'operator-passkeys.spec.ts', timeout: 120_000 },
    // The services status walk, the same two ways: the fake, and the full run on a stack, where the
    // page's own call is real and the failures are stubbed at the browser (the stack cannot stop
    // c-storage under a running spec).
    { name: 'services-fake', testMatch: 'operator-services.spec.ts', timeout: 120_000 },
    { name: 'services-full', testMatch: 'operator-services.spec.ts', timeout: 120_000 },
    // A client's root password set anew, the same two ways: the fake, and the full run on a stack of
    // its own for each language and width (the walk changes the demo client's root).
    { name: 'root-password-fake', testMatch: 'operator-root-password.spec.ts', timeout: 120_000 },
    { name: 'root-password-full', testMatch: 'operator-root-password.spec.ts', timeout: 120_000 },
    // The console's operators listed and added, the same two ways: the fake, and the full run on a
    // stack of its own for each language and width (the walk adds an operator).
    { name: 'team-fake', testMatch: 'operator-team.spec.ts', timeout: 120_000 },
    { name: 'team-full', testMatch: 'operator-team.spec.ts', timeout: 120_000 },
    // A client deleted whole, the same two ways: the fake, and the full run on a stack of its own for
    // each language and width (the walk deletes the data set's second client).
    { name: 'delete-client-fake', testMatch: 'operator-delete-client.spec.ts', timeout: 120_000 },
    { name: 'delete-client-full', testMatch: 'operator-delete-client.spec.ts', timeout: 120_000 },
  ],
});
