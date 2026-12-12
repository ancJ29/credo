import { AsyncLocalStorage } from 'node:async_hooks';
import { BUDGET_MARGIN_MS, FUNCTION_LIMIT_MS } from '@credo/shared';
import type { FastifyReply, FastifyRequest, HookHandlerDoneFunction } from 'fastify';

export type DeadlineOptions = {
  /** The budget of a call where no host says what is left (a listener, `app.inject`); the
   * function's limit less the margin where none is handed. A test hands a short one. */
  budgetMs?: number;
  /** The time the budget's end is counted in, in milliseconds: the wall clock; a test moves its own. */
  clock?: () => number;
  /** The `fetch` the calls go out on: the process's own; a test hands a store that hangs. */
  fetch?: typeof fetch;
};

export type Deadline = {
  /** An `onRequest` hook, registered first of all: opens the call's budget for the rest of the
   * call, hooks and handler included. A call made inside another keeps the outer's budget. */
  hook: (request: FastifyRequest, reply: FastifyReply, done: HookHandlerDoneFunction) => void;
  /** A `fetch` that ends at the budget's end of the call in hand, and fails at once, without
   * sending, where it is spent. Outside a call it sends as it is. */
  fetch: typeof fetch;
  /** Runs `work` outside the call's budget: a write that keeps its own bound. */
  apart: <T>(work: () => T) => T;
  /** When the call in hand ends its waits, or none outside a call. */
  endsAt: () => number | undefined;
};

/** What the host says is left of the function's time, where the call came through its adapter
 * (`@fastify/aws-lambda` puts the context on the request); none on a listener. */
function leftOnHost(request: FastifyRequest) {
  const host = (
    request as { awsLambda?: { context?: { getRemainingTimeInMillis?: () => number } } }
  ).awsLambda;
  return host?.context?.getRemainingTimeInMillis?.();
}

/** The budget each call has for waiting on the store and on the activity log's reads, so that a
 * slow store ends a call as the back end's own 503, with its line, before the host stops the
 * function. One per back end: its `fetch` is the one every client of the store and the log sends on. */
export function createDeadline({
  budgetMs = FUNCTION_LIMIT_MS - BUDGET_MARGIN_MS,
  clock = Date.now,
  fetch: base,
}: DeadlineOptions = {}): Deadline {
  const calls = new AsyncLocalStorage<number>();
  return {
    hook: (request, _reply, done) => {
      if (calls.getStore() !== undefined) return done();
      const left = leftOnHost(request);
      const end = clock() + (left === undefined ? budgetMs : left - BUDGET_MARGIN_MS);
      return calls.run(end, done);
    },
    fetch: async (input, init) => {
      const send = base ?? fetch;
      const end = calls.getStore();
      if (end === undefined) return send(input, init);
      const left = end - clock();
      if (left <= 0) throw new Error('the call’s budget was spent before this wait began');
      const budget = AbortSignal.timeout(left);
      try {
        return await send(input, {
          ...init,
          signal: init?.signal ? AbortSignal.any([init.signal, budget]) : budget,
        });
      } catch (error) {
        if (budget.aborted) {
          throw new Error('the call’s budget was spent during this wait', { cause: error });
        }
        throw error;
      }
    },
    apart: (work) => calls.exit(work),
    endsAt: () => calls.getStore(),
  };
}
