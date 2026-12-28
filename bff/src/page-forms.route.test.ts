import { randomBytes } from 'node:crypto';
import {
  AUTH_HEADER,
  CLIENT_HEADER,
  customerRoutes,
  DEVICE_HEADER,
  KINDS,
  openAnswer,
  PAGE_BEHIND,
  PAGE_FORMS_HEADER,
  pageForms,
  productRoutes,
  type RecordKind,
  ROUTES,
  scrambleJson,
  TUNNEL_TYPE,
  type TunnelRequest,
} from '@credo/shared';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { ACT_KINDS } from './page-forms';
import { newId } from './ids';
import { memoryStorage } from '../tests/memory-storage';
import {
  CODE,
  DEVICE,
  ORIGIN,
  ROOT,
  seedEmployee,
  scoped,
  seedTenant,
  signIn,
  withAuth,
} from '../tests/tenant';

const NOW = Date.UTC(2026, 9, 28, 9, 0, 0);
const SECOND = '29991231-2359-abcd';
/** A kind given a second form, as a release that needs one will: put back after each test. */
const forms = KINDS.customer.forms as RecordKind['forms'][number][];
const added: unknown[] = [];
afterEach(() => {
  while (added.length > 0) {
    added.pop();
    forms.pop();
  }
});
const secondForm = () => {
  forms.push({ version: SECOND, migrate: () => ({}) });
  added.push(SECOND);
};

/** The forms of a page that has the customers' first form, whatever the others are. */
const behindOnCustomers = () =>
  pageForms().replace(/customer=[^,]+/, `customer=${KINDS.customer.forms[0].version}`);

const logged: unknown[] = [];

async function company(bodyEncoding: 'off' | 'on') {
  const { storage } = memoryStorage();
  const app = buildApp({
    activity: {
      log: (entries: unknown[]) => Promise.resolve(void logged.push(...entries)),
    } as never,
    storage,
    now: () => NOW,
    origin: ORIGIN,
    serviceKey: 'service-key',
    logger: false,
    bodyEncoding,
  });
  const id = await seedTenant(storage, CODE);
  return { storage, app, id };
}

describe('A page that is behind is told so before its act is read', () => {
  let plain: Awaited<ReturnType<typeof company>>;
  let authId: string;
  let nobody: string;
  beforeAll(async () => {
    plain = await company('off');
    const company_ = scoped(plain.app, CODE);
    authId = (await signIn(company_)).body.authId;
    await seedEmployee(plain.storage, plain.id, { code: 'NO-RIGHT', permissions: {} });
    nobody = (await signIn(company_, { name: 'NO-RIGHT', password: 'Staff-pass-1!' })).body.authId;
  });

  const save = (
    url: string,
    forms_: string | null,
    who: string | null = authId,
    payload: object = {},
  ) =>
    plain.app.inject({
      method: 'PUT',
      url,
      headers: {
        [CLIENT_HEADER]: CODE,
        ...(who === null ? {} : withAuth(who)),
        ...(forms_ === null ? {} : { [PAGE_FORMS_HEADER]: forms_ }),
      },
      payload,
    });
  const one = customerRoutes.one(newId());

  it('lets the newest forms and a call with no header past: the body is read, and an empty one is a 400', async () => {
    secondForm();
    expect((await save(one, pageForms())).statusCode).toBe(400);
    expect((await save(one, null)).statusCode).toBe(400);
  });

  it('refuses with a 412 marked page-behind a version that is behind, before the body is read', async () => {
    secondForm();
    const reply = await save(one, behindOnCustomers());
    expect(reply.statusCode).toBe(412);
    expect(reply.json()).toEqual({ error: 'Page behind', details: PAGE_BEHIND });
  });

  it('refuses a version this back end does not know, and a header that names none of the kind', async () => {
    const unknown = pageForms().replace(/customer=[^,]+/, 'customer=19990101-0000-0000');
    expect((await save(one, unknown)).statusCode).toBe(412);
    expect((await save(one, 'product=nothing')).statusCode).toBe(412);
  });

  it('writes nothing and enters nothing for it', async () => {
    secondForm();
    const stored = async () =>
      JSON.stringify(await plain.storage.listRecords(`tenant.${plain.id}.`));
    const before = await stored();
    const entered = logged.length;
    await save(one, behindOnCustomers());
    expect(await stored()).toBe(before);
    expect(logged).toHaveLength(entered);
  });

  it('is told 401 when not signed in and 403 when not allowed, whatever the page: who asks comes first', async () => {
    secondForm();
    expect((await save(one, behindOnCustomers(), null)).statusCode).toBe(401);
    expect((await save(one, behindOnCustomers(), nobody)).statusCode).toBe(403);
  });

  it('refuses a page that knows only the customers’ form of before the pins, before a customer is written', async () => {
    const [before] = KINDS.customer.forms;
    const held = async () => JSON.stringify(await plain.storage.listRecords(`tenant.${plain.id}.`));
    const stored = await held();
    const add = await plain.app.inject({
      method: 'POST',
      url: ROUTES.customers,
      headers: {
        [CLIENT_HEADER]: CODE,
        ...withAuth(authId),
        [PAGE_FORMS_HEADER]: pageForms().replace(/customer=[^,]+/, `customer=${before.version}`),
      },
      payload: { code: 'KH-1', name: 'Mai', extra: {} },
    });
    expect(add.json()).toEqual({ error: 'Page behind', details: PAGE_BEHIND });
    expect((await save(one, behindOnCustomers())).statusCode).toBe(412);
    expect(await held()).toBe(stored);
  });

  it('judges a kind alone: a page behind on customers still saves a product', async () => {
    secondForm();
    const reply = await save(productRoutes.one(newId()), behindOnCustomers());
    expect(reply.statusCode).not.toBe(412);
    expect(reply.statusCode).toBe(400);
  });

  it('judges no act that changes no record with a form of its own: the company’s settings are let past', async () => {
    secondForm();
    const reply = await save('/api/config', behindOnCustomers());
    expect(reply.statusCode).toBe(400);
  });

  it('names a kind or none for every action: no act is left out', () => {
    for (const [action, kind] of Object.entries(ACT_KINDS)) {
      expect(kind === null || kind in KINDS, action).toBe(true);
    }
  });
});

describe('Through the tunnel, the page’s forms travel inside the sealed call', () => {
  it('is told 412 for a page behind and let past with the newest forms', async () => {
    const t = await company('on');
    const call = async (
      headers: Record<string, string>,
      method: TunnelRequest['method'],
      path: string,
      body?: unknown,
    ) => {
      const sealed = await scrambleJson(
        {
          method,
          path,
          headers: { [CLIENT_HEADER]: CODE, [DEVICE_HEADER]: DEVICE, ...headers },
          ...(body === undefined ? {} : { body }),
        },
        randomBytes(16),
      );
      const reply = await t.app.inject({
        method: 'POST',
        url: ROUTES.request,
        headers: { 'content-type': TUNNEL_TYPE },
        payload: Buffer.from(sealed),
      });
      const answer = (await openAnswer(reply.rawPayload))!;
      return { status: answer.status, json: JSON.parse(answer.text || 'null') as unknown };
    };
    const signed = await call({}, 'POST', ROUTES.signIn, ROOT);
    const as = { [AUTH_HEADER]: (signed.json as { authId: string }).authId };
    secondForm();
    const behind = await call(
      { ...as, [PAGE_FORMS_HEADER]: behindOnCustomers() },
      'PUT',
      customerRoutes.one(newId()),
      {},
    );
    expect(behind).toEqual({ status: 412, json: { error: 'Page behind', details: PAGE_BEHIND } });
    const current = await call(
      { ...as, [PAGE_FORMS_HEADER]: pageForms() },
      'PUT',
      customerRoutes.one(newId()),
      {},
    );
    expect(current.status).toBe(400);
  }, 30_000);
});
