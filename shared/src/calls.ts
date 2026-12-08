/**
 * How long the back end's function runs before the host stops it, in milliseconds: the `Timeout` of
 * its function in `ops/env.yml` (10 s), written here until the deploy reads it. On ridge the
 * function answers or stops by then, whatever the screen waits.
 */
export const FUNCTION_LIMIT_MS = 10_000;

/**
 * How much of the function's time the back end keeps for itself, in milliseconds: a call's budget
 * for waiting on the store and the activity log is what the host says is left (the function's
 * limit where there is no host) less this. It holds the activity entry's own bound (`AUDIT_TIMEOUT_MS`), the
 * answer's way out, and room, so a slow store ends a call as the back end's own 503 before the host stops
 * the function.
 */
export const BUDGET_MARGIN_MS = 2_000;

/** The network's margin over the function's limit, in milliseconds. */
export const NETWORK_MARGIN_MS = 5_000;

/**
 * How long a screen waits for any one call (a call, an upload, one import call of 100 rows): the
 * function's limit and the network's margin. Past it the call reads as no answer.
 */
export const CALL_WAIT_MS = FUNCTION_LIMIT_MS + NETWORK_MARGIN_MS;
