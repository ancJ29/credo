import { describe, expect, it } from 'vitest';
import { DAYS_LIMIT_MS, daysPace } from './days-pace';

/** A watch on a clock the test moves. */
function watched() {
  let now = 1000;
  const said: string[] = [];
  const watch = daysPace(
    (line) => void said.push(line),
    () => now,
  );
  return {
    said,
    /** `done` of a hundred acts, `after` seconds from the watch's start. */
    at: (after: number, done: number) => {
      now = 1000 + after * 1000;
      watch({ done, acts: 100, written: done / 2, planned: 50 });
    },
  };
}

describe('the pace of the days being made', () => {
  it('says the orders written of those planned every ten seconds, not at each act', () => {
    const { at, said } = watched();

    at(9, 10);
    at(10, 20);
    at(19, 30);
    at(21, 40);

    expect(said).toEqual([
      'the days: 10 of 50 orders written, 10 s in',
      'the days: 20 of 50 orders written, 21 s in',
    ]);
  });

  it('stops with the reason where the pace says the days will take over the limit, once they have run a while', () => {
    const { at } = watched();

    // one act in 29 seconds is slow, but too early to tell
    expect(() => at(29, 1)).not.toThrow();
    expect(() => at(30, 2)).toThrow(
      'too slow, stopped 30 s in: at this pace the days take about 25 minutes, over the limit of 5',
    );
  });

  it('lets a making that will end within the limit go on', () => {
    const { at } = watched();

    expect(() => at(DAYS_LIMIT_MS / 2000, 50)).not.toThrow();
  });

  it('reads the machine’s own clock where none is given', () => {
    const watch = daysPace(() => undefined);

    expect(() => watch({ done: 1, acts: 1, written: 1, planned: 1 })).not.toThrow();
  });
});
