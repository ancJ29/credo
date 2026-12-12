import Fastify from 'fastify';
import { BUDGET_MARGIN_MS, FUNCTION_LIMIT_MS } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { createDeadline } from './deadline';

/** A request as the hook reads it: what the host's adapter puts on it, or nothing. */
const asked = (awsLambda?: unknown) => ({ awsLambda }) as never;

/** The end of the budget a call opens with, read inside it. */
function opened(deadline: ReturnType<typeof createDeadline>, request: unknown) {
  let end: number | undefined;
  deadline.hook(request as never, {} as never, () => {
    end = deadline.endsAt();
  });
  return end;
}

/** A store that never answers: its calls end only by their signal. */
function hanging() {
  const calls = { started: 0, cut: 0 };
  const call: typeof fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      calls.started += 1;
      init?.signal?.addEventListener('abort', () => {
        calls.cut += 1;
        reject(new Error('aborted'));
      });
    });
  return { calls, call };
}

describe('the budget of a call', () => {
  it('is what the host says is left, less the margin', () => {
    const deadline = createDeadline({ clock: () => 1_000 });
    const host = { context: { getRemainingTimeInMillis: () => 9_500 } };
    expect(opened(deadline, asked(host))).toBe(1_000 + 9_500 - BUDGET_MARGIN_MS);
  });

  it.each([
    ['a listener, which has no host', undefined],
    ['a host that gave no context', {}],
    ['a context that cannot say what is left', { context: {} }],
  ])('is the function’s limit less the margin where there is %s', (_name, awsLambda) => {
    const deadline = createDeadline({ clock: () => 1_000 });
    expect(opened(deadline, asked(awsLambda))).toBe(1_000 + FUNCTION_LIMIT_MS - BUDGET_MARGIN_MS);
  });

  it('is the one a test hands in where there is no host', () => {
    expect(opened(createDeadline({ clock: () => 0, budgetMs: 40 }), asked())).toBe(40);
  });

  it('is none outside a call', () => {
    expect(createDeadline().endsAt()).toBeUndefined();
  });

  it('is kept by a call made inside the call, which never opens another', async () => {
    let ticks = 0;
    const deadline = createDeadline({ clock: () => (ticks += 1_000) });
    const app = Fastify();
    app.addHook('onRequest', deadline.hook);
    app.get('/inner', () => ({ end: deadline.endsAt() }));
    app.get('/outer', async () => {
      const inner = await app.inject({ method: 'GET', url: '/inner' });
      return { end: deadline.endsAt(), inner: inner.json<{ end: number }>().end };
    });
    const answer = (await app.inject({ method: 'GET', url: '/outer' })).json<{
      end: number;
      inner: number;
    }>();
    expect(answer.inner).toBe(answer.end);
    expect(answer.end).toBe(1_000 + FUNCTION_LIMIT_MS - BUDGET_MARGIN_MS);
  });

  it('is kept by a call with a body made inside a call with a body', async () => {
    let ticks = 0;
    const deadline = createDeadline({ clock: () => (ticks += 1_000) });
    const app = Fastify();
    app.addHook('onRequest', deadline.hook);
    app.post('/inner', () => ({ end: deadline.endsAt() }));
    app.post('/outer', async () => {
      const inner = await app.inject({ method: 'POST', url: '/inner', payload: { inner: true } });
      return { end: deadline.endsAt(), inner: inner.json<{ end: number }>().end };
    });
    const answer = (
      await app.inject({ method: 'POST', url: '/outer', payload: { outer: true } })
    ).json<{ end: number; inner: number }>();
    expect(answer.inner).toBe(answer.end);
    expect(answer.end).toBe(1_000 + FUNCTION_LIMIT_MS - BUDGET_MARGIN_MS);
  });

  it('is its own for each of two calls at once', async () => {
    const starts = [1_000, 5_000];
    const deadline = createDeadline({ clock: () => starts.shift() ?? 0 });
    const app = Fastify();
    app.addHook('onRequest', deadline.hook);
    const waiting: (() => void)[] = [];
    app.get('/wait', async () => {
      await new Promise<void>((resolve) => {
        waiting.push(resolve);
        if (waiting.length === 2) waiting.forEach((release) => release());
      });
      return { end: deadline.endsAt() };
    });
    const [first, second] = await Promise.all([
      app.inject({ method: 'GET', url: '/wait' }),
      app.inject({ method: 'GET', url: '/wait' }),
    ]);
    const limit = FUNCTION_LIMIT_MS - BUDGET_MARGIN_MS;
    expect(first.json()).toEqual({ end: 1_000 + limit });
    expect(second.json()).toEqual({ end: 5_000 + limit });
  });
});

describe('the fetch of a call', () => {
  it('sends a call as it is where no budget is open', async () => {
    const seen: (AbortSignal | null | undefined)[] = [];
    const deadline = createDeadline({
      fetch: (_url, init) => {
        seen.push(init?.signal);
        return Promise.resolve(new Response('ok'));
      },
    });
    const own = AbortSignal.timeout(60_000);
    await deadline.fetch('http://store.test/a', { signal: own });
    await deadline.fetch('http://store.test/b');
    expect(seen[0]).toBe(own);
    expect(seen[1]).toBeUndefined();
  });

  it('fails at once, without sending, once the budget is spent', async () => {
    let time = 0;
    let sent = 0;
    const deadline = createDeadline({
      clock: () => time,
      budgetMs: 100,
      fetch: () => {
        sent += 1;
        return Promise.resolve(new Response('ok'));
      },
    });
    const failure = await new Promise<unknown>((resolve) =>
      deadline.hook(asked(), {} as never, () => {
        void (async () => {
          await deadline.fetch('http://store.test/first');
          time = 100;
          resolve(
            await deadline.fetch('http://store.test/second').catch((error: unknown) => error),
          );
        })();
      }),
    );
    expect(sent).toBe(1);
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toMatch(/budget/);
  });

  it('cuts a wait at the budget’s end and names the budget', async () => {
    const { calls, call } = hanging();
    const deadline = createDeadline({ budgetMs: 20, fetch: call });
    const failure = await new Promise<unknown>((resolve) =>
      deadline.hook(asked(), {} as never, () => {
        deadline.fetch('http://store.test/a').catch(resolve);
      }),
    );
    expect(calls).toEqual({ started: 1, cut: 1 });
    expect((failure as Error).message).toMatch(/budget/);
    expect(((failure as Error).cause as Error).message).toBe('aborted');
  });

  it('still ends at the call’s own signal, which is not the budget’s doing', async () => {
    const { calls, call } = hanging();
    const deadline = createDeadline({ budgetMs: 60_000, fetch: call });
    const own = new AbortController();
    const failure = await new Promise<unknown>((resolve) =>
      deadline.hook(asked(), {} as never, () => {
        deadline.fetch('http://store.test/a', { signal: own.signal }).catch(resolve);
        own.abort();
      }),
    );
    expect(calls.cut).toBe(1);
    expect((failure as Error).message).toBe('aborted');
  });

  it('sends a call made apart from the budget with no cut of the budget’s', async () => {
    const seen: (AbortSignal | null | undefined)[] = [];
    const deadline = createDeadline({
      budgetMs: 1,
      clock: () => 0,
      fetch: (_url, init) => {
        seen.push(init?.signal);
        return Promise.resolve(new Response('ok'));
      },
    });
    await new Promise<void>((resolve) =>
      deadline.hook(asked(), {} as never, () => {
        void deadline.apart(() => deadline.fetch('http://store.test/log')).then(() => resolve());
      }),
    );
    expect(seen).toEqual([undefined]);
  });
});
