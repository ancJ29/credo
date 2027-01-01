import { vi } from 'vitest';

/** Every event a second after the one before, by its own clock: a test presses faster than a hand, and a press made
 * just after a foot's is taken for that press's second tap (`holdSecondTap`). */
export function unhurried() {
  let at = 0;
  vi.spyOn(Event.prototype, 'timeStamp', 'get').mockImplementation(() => (at += 1000));
}
