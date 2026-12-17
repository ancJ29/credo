/**
 * The package's one wait for a real process or a real file (qa.md rule 6): it asks `condition` again every
 * `every` milliseconds until it holds. The test's own limit (120 s here) is its bound, never a longer one of
 * its own. No test waits a fixed time; a test of a stand-in holds the call on a promise it releases, and a
 * test of "nothing more happens" holds the clock.
 */
export const until = async (
  condition: () => boolean | Promise<boolean>,
  every = 25,
): Promise<void> => {
  while (!(await condition())) await new Promise<void>((resolve) => setTimeout(resolve, every));
};
