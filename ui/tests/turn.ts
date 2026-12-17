/**
 * One turn of the event loop, and `count` of them: what a test lets pass so that every promise already
 * settled, and every task already queued (React's render, a jsdom event), has run. A turn is no time: a test
 * never waits a fixed time (qa.md rule 6); it awaits the thing, or holds the clock.
 */
export const turn = () => new Promise<void>((resolve) => setImmediate(resolve));

export const turns = async (count: number) => {
  for (let i = 0; i < count; i++) await turn();
};
