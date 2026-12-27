/** How long a month of a kind's days may take to be made for a command of the stack: ten times what it takes on a quiet Mac. */
export const DAYS_LIMIT_MS = 5 * 60_000;
/** How often the making says where it stands. */
const SAY_EVERY_MS = 10_000;
/** How long the making runs before its pace is read: the first acts are slower than the rest. */
const JUDGE_AFTER_MS = 30_000;

/** Where the days stand after an act: the acts done of all of them, and the orders written of those planned. */
export type DaysAt = { done: number; acts: number; written: number; planned: number };

/**
 * Watches the days being made (`makeDays` calls it after each act), its own clock begun here: `say` is told the orders
 * written about every ten seconds, so a slow making is seen in its first minute; and once the pace says all the acts
 * will take longer than `DAYS_LIMIT_MS`, it throws with the reason, so nobody waits out a making that is too slow.
 */
export function daysPace(say: (line: string) => void, time = () => performance.now()) {
  const from = time();
  let saidAt = from;
  return ({ done, acts, written, planned }: DaysAt) => {
    const now = time();
    const spent = now - from;
    const seconds = Math.round(spent / 1000);
    if (now - saidAt >= SAY_EVERY_MS) {
      saidAt = now;
      say(`the days: ${written} of ${planned} orders written, ${seconds} s in`);
    }
    const whole = (spent / done) * acts;
    if (spent >= JUDGE_AFTER_MS && whole > DAYS_LIMIT_MS) {
      throw new Error(
        `too slow, stopped ${seconds} s in: at this pace the days take about ${Math.ceil(whole / 60_000)} minutes, over the limit of ${DAYS_LIMIT_MS / 60_000}`,
      );
    }
  };
}
