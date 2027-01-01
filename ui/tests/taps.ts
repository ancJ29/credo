import { vi } from 'vitest';

/** Every event a second after the one before, by its own clock: a test presses faster than a hand, and a save just
 * after "Tiếp" is taken for that press's second tap (`STEP_GUARD_MS`). */
export function unhurried() {
  let at = 0;
  vi.spyOn(Event.prototype, 'timeStamp', 'get').mockImplementation(() => (at += 1000));
}
