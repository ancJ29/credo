import { describe, expect, it, vi } from 'vitest';
import {
  CStorageError,
  createCStorageClient,
  registerCStorageService,
  rekeyCStorageService,
  TAGS_PER_CALL,
} from './c-storage';
import { recordKeys } from './records';

type Call = { url: string; init: RequestInit };

/** A fetch that answers each call from `answers` in turn and records what was sent. */
function fake(...answers: (Response | Error)[]) {
  const calls: Call[] = [];
  const call: typeof fetch = (url, init) => {
    calls.push({ url: url instanceof Request ? url.url : url.toString(), init: init ?? {} });
    const answer = answers.shift() ?? new Response('{}', { status: 500 });
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  };
  return { calls, call };
}

const headersOf = (call: Call) => new Headers(call.init.headers);

const connect = (call: typeof fetch) =>
  createCStorageClient({
    baseUrl: 'http://cs.test',
    internalAccessKey: 'internal-key',
    serviceCode: 'svc a',
    accessKey: 'service-key',
    fetch: call,
  });

/** c-storage's answer to a write that landed. */
const written = (tag: string) => new Response(JSON.stringify({ tag }), { status: 201 });

describe('the c-storage client', () => {
  it('sends its own keys on a record route, and the key as one encoded segment', async () => {
    const { calls, call } = fake(
      new Response(JSON.stringify({ record: { data: { a: 1 }, tag: 't1' } }), { status: 200 }),
    );
    const record = await connect(call).getRecord('user.a/b c');
    expect(record).toEqual({ data: { a: 1 }, tag: 't1' });
    expect(calls[0]?.url).toBe('http://cs.test/api/records/svc%20a/user.a%2Fb%20c');
    expect(headersOf(calls[0]).get('x-internal-access-key')).toBe('internal-key');
    expect(headersOf(calls[0]).get('x-access-key')).toBe('service-key');
  });

  it('takes its keys per instance: two clients never share one', async () => {
    const one = fake(new Response('{}', { status: 404 }));
    const two = fake(new Response('{}', { status: 404 }));
    await connect(one.call).getRecord('k');
    await createCStorageClient({
      baseUrl: 'http://cs.test',
      internalAccessKey: 'other-internal',
      serviceCode: 'other',
      accessKey: 'other-key',
      fetch: two.call,
    }).getRecord('k');
    expect(headersOf(one.calls[0]).get('x-access-key')).toBe('service-key');
    expect(headersOf(two.calls[0]).get('x-access-key')).toBe('other-key');
  });

  it('reads a record that is not there as null and any other refusal as an error', async () => {
    const missing = fake(new Response('{}', { status: 404 }));
    expect(await connect(missing.call).getRecord('k')).toBeNull();
    const forbidden = fake(new Response('{}', { status: 403 }));
    await expect(connect(forbidden.call).getRecord('k')).rejects.toMatchObject({ status: 403 });
  });

  it('refuses an answer in no known shape, and a call that gets no answer', async () => {
    const odd = fake(new Response('not json', { status: 200 }));
    await expect(connect(odd.call).getRecord('k')).rejects.toMatchObject({ status: null });
    const down = fake(new TypeError('fetch failed'));
    const error = await connect(down.call)
      .getRecord('k')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CStorageError);
    expect(error).toMatchObject({ status: null });
  });

  it('gives up on a call that outlasts its timeout', async () => {
    const hang: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    const client = createCStorageClient({
      baseUrl: 'http://cs.test',
      internalAccessKey: 'i',
      serviceCode: 's',
      accessKey: 'a',
      fetch: hang,
      timeoutMs: 20,
    });
    await expect(client.getRecord('k')).rejects.toMatchObject({ status: null });
  });

  it('writes with If-Match for a tag, If-None-Match for none, and neither for a blind write', async () => {
    const { calls, call } = fake(written('t1'), written('t2'), written('t3'));
    const client = connect(call);
    expect(await client.putRecord('k', { a: 1 }, 'tag-1')).toEqual({ tag: 't1' });
    await client.putRecord('k', { a: 1 }, null);
    await client.putRecord('k', { a: 1 });
    expect(headersOf(calls[0]).get('if-match')).toBe('tag-1');
    expect(headersOf(calls[0]).get('if-none-match')).toBeNull();
    expect(headersOf(calls[1]).get('if-none-match')).toBe('*');
    expect(headersOf(calls[1]).get('if-match')).toBeNull();
    expect(headersOf(calls[2]).get('if-match')).toBeNull();
    expect(headersOf(calls[2]).get('if-none-match')).toBeNull();
    expect(calls[0]?.init.body).toBe('{"key":"k","data":{"a":1}}');
    expect(headersOf(calls[0]).get('content-type')).toBe('application/json');
  });

  it('answers a write on a moved record "moved", and any other refusal or a write with no tag answered as an error', async () => {
    const { call } = fake(
      new Response('{}', { status: 412 }),
      new Response('{}', { status: 400 }),
      new Response('{}', { status: 201 }),
      new Response('not json', { status: 201 }),
    );
    const client = connect(call);
    expect(await client.putRecord('k', {}, 'old')).toBe('moved');
    await expect(client.putRecord('k', {}, 'x')).rejects.toMatchObject({ status: 400 });
    await expect(client.putRecord('k', {})).rejects.toMatchObject({ status: null });
    await expect(client.putRecord('k', {})).rejects.toMatchObject({ status: null });
  });

  it('removes with If-Match, and answers a moved record "moved"', async () => {
    const { calls, call } = fake(
      new Response(null, { status: 204 }),
      new Response('{}', { status: 412 }),
      new Response('{}', { status: 500 }),
    );
    const client = connect(call);
    expect(await client.removeRecord('k', 'tag-1')).toBe('removed');
    expect(calls[0]?.init.method).toBe('DELETE');
    expect(headersOf(calls[0]).get('if-match')).toBe('tag-1');
    expect(headersOf(calls[0]).get('content-type')).toBeNull();
    expect(await client.removeRecord('k', 'tag-2')).toBe('moved');
    await expect(client.removeRecord('k')).rejects.toMatchObject({ status: 500 });
  });
});

describe('the c-storage client writing several records', () => {
  const tagsOf = (...held: string[]) =>
    new Response(JSON.stringify({ tags: held }), { status: 201 });
  const writes = [
    { key: 'a.1', data: { n: 1 }, ifTag: null },
    { key: 'b.1', data: { n: 2 }, ifTag: 'T0' },
  ];

  it('sends every record in one call to the writes route, and reads the tags in their order', async () => {
    const { calls, call } = fake(tagsOf('T1', 'T2'));
    expect(await connect(call).putRecords(writes)).toEqual({ tags: ['T1', 'T2'] });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('http://cs.test/api/writes/svc%20a');
    expect(calls[0]?.init.method).toBe('POST');
    expect(headersOf(calls[0]).get('x-access-key')).toBe('service-key');
    expect(calls[0]?.init.body).toBe(JSON.stringify({ writes }));
  });

  it('answers "moved" for a 412, and reads any other refusal, fewer or more tags than writes, no shape and no answer as an error', async () => {
    expect(await connect(fake(new Response('{}', { status: 412 })).call).putRecords(writes)).toBe(
      'moved',
    );
    for (const answer of [
      new Response('{}', { status: 400 }),
      new Response('{}', { status: 413 }),
      tagsOf('T1'),
      tagsOf('T1', 'T2', 'T3'),
      new Response('{}', { status: 201 }),
      new Response('not json', { status: 201 }),
      new TypeError('fetch failed'),
    ]) {
      const error = await connect(fake(answer).call)
        .putRecords(writes)
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(CStorageError);
    }
  });
});

describe('listing records', () => {
  const listed = (more: boolean) =>
    new Response(
      JSON.stringify({
        records: [
          { key: 'employee.a', data: { n: 1 }, tag: 't1' },
          { key: 'employee.b', data: {}, tag: 't2' },
        ],
        more,
      }),
      { status: 200 },
    );

  it('sends the prefix as one encoded query value, with its own keys, and reads the list and its more', async () => {
    const { calls, call } = fake(listed(false), listed(true));
    const list = await connect(call).listRecords('tenant.a b&c.employee.');
    expect(list.records.map((r) => r.key)).toEqual(['employee.a', 'employee.b']);
    expect(list.records[0]).toEqual({ key: 'employee.a', data: { n: 1 }, tag: 't1' });
    expect(list.more).toBe(false);
    expect(calls[0]?.url).toBe(
      'http://cs.test/api/records/svc%20a?prefix=tenant.a%20b%26c.employee.',
    );
    expect(calls[0]?.init.method).toBe('GET');
    expect(headersOf(calls[0]).get('x-access-key')).toBe('service-key');
    expect((await connect(call).listRecords('p')).more).toBe(true);
  });

  it('asks for the page after a key by one encoded query value, and sends none for no key', async () => {
    const { calls, call } = fake(listed(true), listed(false));
    await connect(call).listRecords('p.', 'p.a b&c');
    await connect(call).listRecords('p.');
    expect(calls[0]?.url).toBe('http://cs.test/api/records/svc%20a?prefix=p.&after=p.a%20b%26c');
    expect(calls[1]?.url).toBe('http://cs.test/api/records/svc%20a?prefix=p.');
  });

  it('refuses any other status, a list in no known shape and a call that gets no answer', async () => {
    for (const answer of [
      new Response('{}', { status: 404 }),
      new Response('{}', { status: 400 }),
      new Response('{"records":[]}', { status: 200 }),
      new Response('not json', { status: 200 }),
      new TypeError('fetch failed'),
    ]) {
      const error = await connect(fake(answer).call)
        .listRecords('p')
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(CStorageError);
    }
    const refusedStatus = await connect(fake(new Response('{}', { status: 400 })).call)
      .listRecords('user.nguyen.')
      .catch((e: unknown) => e);
    expect(refusedStatus).toMatchObject({ status: 400 });
    expect((refusedStatus as Error).message).not.toContain('nguyen');
  });
});

describe('the c-storage client reading many tags', () => {
  const tags = (...held: string[]) => new Response(JSON.stringify({ tags: held }), { status: 200 });

  it('sends every name in one call, each one encoded query value, with its own keys, and reads the tags in their order', async () => {
    const { calls, call } = fake(tags('T1', ''));
    expect(await connect(call).tags(['tenant.a b&c.config', 'tenant.a.user.'])).toEqual(['T1', '']);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(
      'http://cs.test/api/tags/svc%20a?of=tenant.a%20b%26c.config&of=tenant.a.user.',
    );
    expect(calls[0]?.init.method).toBe('GET');
    expect(headersOf(calls[0]).get('x-access-key')).toBe('service-key');
  });

  it('cuts more names than one call takes into calls of TAGS_PER_CALL, and gives the tags in the order of the names', async () => {
    const names = Array.from({ length: TAGS_PER_CALL + 1 }, (_, n) => `p.${n}`);
    const { calls, call } = fake(
      tags(...names.slice(0, TAGS_PER_CALL).map((name) => `T${name}`)),
      tags('Tlast'),
    );
    const read = await connect(call).tags(names);
    expect(calls.map(({ url }) => url.split('of=').length - 1)).toEqual([TAGS_PER_CALL, 1]);
    expect(read).toEqual([...names.slice(0, TAGS_PER_CALL).map((name) => `T${name}`), 'Tlast']);
    expect(await connect(fake().call).tags([])).toEqual([]);
  });

  it('reads any refusal, fewer or more tags than names, an answer in no known shape and no answer as an error', async () => {
    for (const answer of [
      new Response('{}', { status: 404 }),
      new Response('{}', { status: 400 }),
      tags(),
      tags('T1', 'T2'),
      new Response('{}', { status: 200 }),
      new Response('not json', { status: 200 }),
      new TypeError('fetch failed'),
    ]) {
      const error = await connect(fake(answer).call)
        .tags(['p.'])
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(CStorageError);
    }
  });
});

describe('registering a service', () => {
  const connection = (call: typeof fetch) => ({
    baseUrl: 'http://cs.test',
    internalAccessKey: 'internal-key',
    superAdminKey: 'admin-key',
    fetch: call,
  });

  it('sends the super-admin key and the new service, never an access key header', async () => {
    const { calls, call } = fake(new Response('{}', { status: 201 }));
    expect(await registerCStorageService(connection(call), { code: 's', accessKey: 'k' })).toBe(
      'registered',
    );
    expect(calls[0]?.url).toBe('http://cs.test/api/services/register');
    expect(headersOf(calls[0]).get('x-super-admin-key')).toBe('admin-key');
    expect(headersOf(calls[0]).get('x-access-key')).toBeNull();
    expect(calls[0]?.init.body).toBe('{"code":"s","accessKey":"k"}');
  });

  it('reads a taken code by its 409 status, never by message, and fails on any other', async () => {
    const { call } = fake(
      new Response('{"error":"whatever words"}', { status: 409 }),
      new Response('{}', { status: 401 }),
    );
    const service = { code: 's', accessKey: 'k' };
    expect(await registerCStorageService(connection(call), service)).toBe('exists');
    await expect(registerCStorageService(connection(call), service)).rejects.toMatchObject({
      status: 401,
    });
  });

  it('sends the super-admin key and the new key, never an access key header', async () => {
    const { calls, call } = fake(new Response('{}', { status: 200 }));
    expect(await rekeyCStorageService(connection(call), { code: 's', accessKey: 'k2' })).toBe(
      'rekeyed',
    );
    expect(calls[0]?.url).toBe('http://cs.test/api/services/rekey');
    expect(headersOf(calls[0]).get('x-super-admin-key')).toBe('admin-key');
    expect(headersOf(calls[0]).get('x-access-key')).toBeNull();
    expect(calls[0]?.init.body).toBe('{"code":"s","accessKey":"k2"}');
  });

  it('reads an unknown code by its 404 status, and fails on any other', async () => {
    const { call } = fake(new Response('{}', { status: 404 }), new Response('{}', { status: 401 }));
    const service = { code: 's', accessKey: 'k2' };
    expect(await rekeyCStorageService(connection(call), service)).toBe('unknown');
    await expect(rekeyCStorageService(connection(call), service)).rejects.toMatchObject({
      status: 401,
    });
  });
});

describe('what an error says of a record', () => {
  const key = recordKeys.tenant('t-1').user('nguyen.van.a@example.com');

  it('names the call and the record’s kind, never its key, which may be a sign-in name', async () => {
    const calls = [
      (client: ReturnType<typeof connect>) => client.getRecord(key),
      (client: ReturnType<typeof connect>) => client.putRecord(key, {}),
      (client: ReturnType<typeof connect>) => client.removeRecord(key),
    ];
    const messages: string[] = [];
    for (const call of calls) {
      for (const answer of [new Response('{}', { status: 500 }), new TypeError('fetch failed')]) {
        const error = await call(connect(fake(answer).call)).catch((e: unknown) => e);
        messages.push((error as Error).message);
      }
    }

    expect(messages).toHaveLength(6);
    for (const message of messages) {
      expect(message).toContain('a user record');
      expect(message).not.toContain('nguyen');
    }
  });
});

describe('the health read', () => {
  const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it('gives the build c-storage answers, sending no key', async () => {
    const { calls, call } = fake(answer({ status: 'OK', buildVersion: 'abc1234' }));
    expect(await connect(call).health()).toEqual({ buildVersion: 'abc1234' });
    expect(calls[0]?.url).toBe('http://cs.test/health');
    expect(headersOf(calls[0]).get('x-internal-access-key')).toBeNull();
  });

  it('waits 3 seconds, not the 5 of a record call', async () => {
    const waits: number[] = [];
    const spy = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      waits.push(ms);
      return new AbortController().signal;
    });
    const { call } = fake(answer({ status: 'OK', buildVersion: 'x' }), answer({}, 404));
    await connect(call).health();
    await connect(call).getRecord('k');
    spy.mockRestore();
    expect(waits).toEqual([3000, 5000]);
  });

  it('refuses a status that is not OK, a refusal, no answer and an answer in no known shape', async () => {
    for (const bad of [
      fake(answer({ status: 'DOWN', buildVersion: 'x' })),
      fake(answer({ status: 'OK' })),
      fake(new Response('not json', { status: 200 })),
    ]) {
      await expect(connect(bad.call).health()).rejects.toMatchObject({ status: null });
    }
    await expect(connect(fake(answer({}, 503)).call).health()).rejects.toMatchObject({
      status: 503,
    });
    await expect(connect(fake(new TypeError('x')).call).health()).rejects.toMatchObject({
      status: null,
    });
  });
});
