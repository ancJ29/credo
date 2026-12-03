/**
 * How long the back end's function runs before the host stops it, in milliseconds: the `Timeout` of
 * its function in `ops/env.yml` (10 s), written here until the deploy reads it. On ridge the
 * function answers or stops by then, whatever the screen waits.
 */
export const FUNCTION_LIMIT_MS = 10_000;

/** The network's margin over the function's limit, in milliseconds. */
export const NETWORK_MARGIN_MS = 5_000;

/**
 * How long a screen waits for any one call (a call, an upload, one import call of 100 rows): the
 * function's limit and the network's margin. Past it the call reads as no answer.
 */
export const CALL_WAIT_MS = FUNCTION_LIMIT_MS + NETWORK_MARGIN_MS;
