// @vitest-environment node
import { describe, expect, it } from 'vitest';

// `pnpm report` loads the app's screens in Node, before any window stands. What Escape does in a
// page is held by the sheets that use it.
describe('the sheet’s Escape, loaded where there is no window', () => {
  it('loads and adds no listener', async () => {
    expect(typeof window).toBe('undefined');
    await expect(import('./useEscapeAlone')).resolves.toHaveProperty('useEscapeAlone');
  });
});
