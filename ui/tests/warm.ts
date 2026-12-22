import { screen } from '@testing-library/react';
import { openApp } from './open';

/** The warm-up's bound: the hook that holds the warm-up has its own 10 s limit, and this is the warm-up's, not a
 * test's: no test waits longer than the default for what it reads. */
const WARM_UP_BOUND_MS = 10_000;

/** Draws the app once at `path`, to the button a person sees there, and takes it down. The app's first draw in a test
 * file is cold (about 150 ms here, five times that on a loaded machine), which a first test's one-second wait met;
 * a file calls this from `beforeAll`, so that cost is paid off every test's clock. */
export async function warmFirstDraw(path: string, buttonName: string) {
  const drawn = openApp(path, { language: 'en' });
  await screen.findByRole('button', { name: buttonName }, { timeout: WARM_UP_BOUND_MS });
  drawn.unmount();
}
