/** The limit of one of the UI's tests (`vitest.config.ts`). A test that does not fit it is cut in two, never given a longer
 * one (qa.md rule 6). */
export const TEST_LIMIT = 20_000;

/**
 * The one long wait for a `findBy…` or a `waitFor`, for a page that draws late under a whole run's load. It ends
 * before the test's limit, so that the red names what was not found (qa.md rule 6). A lint refuses a typed wait at the
 * limit or past it.
 */
export const SLOW = { timeout: TEST_LIMIT - 3_000 };
