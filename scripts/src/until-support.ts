/**
 * The package's one wait for a real process or a real file (qa.md rule 6): it asks `condition` again every
 * `every` milliseconds until it holds. Where the case has a time it should hold within (`within`, milliseconds), a
 * condition still false past it throws, so that a wait a process ends by itself later cannot pass for the thing under
 * test. With none, the test's own limit (120 s here) is its bound, never a longer one of its own. No test waits a fixed time; a test of a stand-in holds the call on a promise it releases, and a
 * test of "nothing more happens" holds the clock.
 */
export const until = async (
  condition: () => boolean | Promise<boolean>,
  every = 25,
  within = Infinity,
): Promise<void> => {
  const began = Date.now();
  while (!(await condition())) {
    if (Date.now() - began > within)
      throw new Error(`the condition did not hold within ${within} ms`);
    await new Promise<void>((resolve) => setTimeout(resolve, every));
  }
};
