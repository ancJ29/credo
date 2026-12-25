import { ALL_SHOWN, startingConfig, STARTING_SETTINGS, STARTING_SHOWN } from '@credo/shared';
import { DEMO_KINDS } from '@credo/shared/demo-kinds';
import { describe, expect, it } from 'vitest';
import { app, run } from './seed-support';

/** A company as the console makes it, its Đối soát off, the sections ticked as given. */
const made = (shown = ALL_SHOWN) =>
  app({ config: startingConfig('Acme', STARTING_SETTINGS), shown });

describe('seed: the settings area and Đối soát', () => {
  it('reconcile-toggle#7: turns it on for every kind that closes its days in a company made with it off, says so, and a second run sets nothing', async () => {
    for (const { key, reconcile } of DEMO_KINDS) {
      const state = made();
      const argv = ['--kind', key, '--areas', 'settings'];
      const { status, out } = await run(state, {}, argv);
      expect(status).toBe(0);
      expect(out.includes('settings: set Đối soát on'), key).toBe(reconcile === true);
      expect(state.config.reconcile, key).toBe(reconcile === true);
      expect((await run(state, {}, argv)).out).not.toContain('settings: set Đối soát on');
    }
  });

  it('reconcile-toggle#7: leaves it off, said in one line, where the root may not set the section, and saves the rest', async () => {
    const state = made({ ...STARTING_SHOWN, prices: true });
    const { status, out } = await run(state, {}, ['--kind', 'cloth', '--areas', 'settings']);
    expect(status).toBe(0);
    expect(out).toContain(
      'settings: Đối soát left off: the root may not set it (tick it in the console, then run again)',
    );
    expect(state.config).toMatchObject({ reconcile: false, prices: false });
  });

  it('reconcile-toggle#7: says what it would set and writes nothing with --check, and a company that never chose is left alone', async () => {
    const state = made();
    const { out } = await run(state, {}, ['--kind', 'cloth', '--areas', 'settings', '--check']);
    expect(out).toContain('would set Đối soát on');
    expect(state.config.reconcile).toBe(false);
    const never = app();
    await run(never, {}, ['--kind', 'cloth', '--areas', 'settings']);
    expect(never.config).not.toHaveProperty('reconcile');
  });
});
