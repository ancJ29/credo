import {
  closeRequestFor,
  CStorageError,
  driverDay,
  reconciliationRoutes,
  type CStorageClient,
  deliveryRoutes,
  orderRoutes,
  COPIES_ROUTE,
  copiesReplySchema,
  copyRoute,
  productRoutes,
  ROUTES,
  stockCopySchema,
  startingConfig,
  stockReplySchema,
  storedStockMovesSchema,
  storedStockSchema,
} from '@credo/shared';
import { OWN_STOCK_QUANTITY, OWN_STOCK_START, OWN_LINE_STOCK_STORIES } from '@credo/shared/demo';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, PHOTO_ASK, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';
import { tenantStorage } from '../records/records';
import { STOCK_LIST } from '../records/stock';
import { change } from '../records/whole';
import { DEMO_OWN_LINE, DEMO_PREPARED_LINE, DEMO_WAREHOUSE_LINE } from '@credo/shared/demo';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** The day the test clock starts on (`tests/tenant.ts`). */
const TODAY = '2026-10-28';

/** A client that fails the write of a chosen key, or its read, while its plan names it. */
function flaky() {
  const plan: {
    write?: (key: string) => 'throw' | 'moved' | null | Promise<'throw' | 'moved' | null>;
    read?: (key: string) => boolean;
  } = {};
  const wrap = (client: CStorageClient): CStorageClient => ({
    ...client,
    async getRecord(key) {
      if (plan.read?.(key)) throw new CStorageError(null, 'c-storage did not answer');
      return await client.getRecord(key);
    },
    async tags(names) {
      if (names.some((name) => plan.read?.(name))) throw new CStorageError(null, 'no answer');
      return await client.tags(names);
    },
    async putRecords(writes) {
      let what: 'throw' | 'moved' | null = null;
      for (const { key } of writes) {
        what = (await plan.write?.(key)) ?? null;
        if (what) break;
      }
      if (what === 'throw') throw new CStorageError(503, 'down');
      if (what === 'moved') return 'moved';
      return await client.putRecords(writes);
    },
  });
  return { plan, wrap };
}

/** A company that keeps 10 of the cement in its warehouse, an order of 3 of it and a driver. */
async function stockTenant(
  line = DEMO_OWN_LINE,
  wrap?: (client: CStorageClient) => CStorageClient,
) {
  const w = await ordersTenant(cs, wrap ? { wrap } : {});
  const driver = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
  await putPart(w.t.client, w.t.id, 'line', line);
  const asking = { storage: tenantStorage(w.t.client, w.t.id), log: { info: () => undefined } };
  await change(asking, STOCK_LIST, () => ({
    put: [
      { id: w.ids.cement, hand: OWN_STOCK_START.hand * 1000, held: OWN_STOCK_START.held * 1000 },
    ],
    answer: null,
  }));
  const figures = async () => {
    const held = await w.t.client.getRecord(w.t.keys.stock);
    const record = held
      ? storedStockSchema.parse(held.data).records.find(({ record }) => record.id === w.ids.cement)
      : undefined;
    return [(record?.record.hand ?? 0) / 1000, (record?.record.held ?? 0) / 1000];
  };
  const moves = async (day = TODAY) => {
    const held = await w.t.client.getRecord(w.t.keys.stockMoves(day));
    return held ? storedStockMovesSchema.parse(held.data).records.map(({ record }) => record) : [];
  };
  const draft = () =>
    w.made({ lines: [{ productId: w.ids.cement, quantity: OWN_STOCK_QUANTITY }] });
  const deliver = async (id: string) => {
    await driver.call.send('POST', deliveryRoutes.photoAddress(id), PHOTO_ASK);
    const doc = await w.requestDoc(id);
    return await driver.call.send('POST', deliveryRoutes.deliver(id), { version: doc.v });
  };
  const orderV = async (id: string) =>
    (await w.ordersOn(DAY)).records.find(({ record }) => record.id === id)!.v;
  return { w, driver, figures, moves, draft, deliver, orderV };
}

describe('An order’s goods under a company’s table', () => {
  it('counts a part of a picked line by product, as a part of a line with no picks', async () => {
    const kept = [];
    for (const picked of [false, true]) {
      const s = await stockTenant(DEMO_WAREHOUSE_LINE);
      const { version } = (await s.w.t.rootCall.get(ROUTES.productSetup)).json<{
        version: string;
      }>();
      const size = { key: 'size', label: { vi: 'Size', en: 'Size' }, kind: 'words', options: [] };
      await s.w.t.rootCall.send('PUT', ROUTES.productSetup, {
        setup: { customFields: [{ ...size, inList: false, pickedOnOrder: true }] },
        version,
      });
      const cells = (quantity: number) =>
        picked ? { cells: [{ of: { size: 'M' }, quantity }] } : {};
      const draft = await s.w.made({
        lines: [
          {
            productId: s.w.ids.cement,
            quantity: OWN_STOCK_QUANTITY,
            ...cells(OWN_STOCK_QUANTITY),
          },
        ],
      });
      const given = await s.w.give(draft, {
        lines: [{ productId: s.w.ids.cement, quantity: 1, ...cells(1) }],
      });
      expect(given.statusCode).toBeLessThan(300);
      kept.push(await s.figures());
    }
    expect(kept[1]).toEqual(kept[0]);
  });

  it('keeps the same stock for a line picked by size as for the same order without picks', async () => {
    const kept = [];
    for (const picked of [false, true]) {
      const s = await stockTenant(DEMO_WAREHOUSE_LINE);
      const { version } = (await s.w.t.rootCall.get(ROUTES.productSetup)).json<{
        version: string;
      }>();
      const size = { key: 'size', label: { vi: 'Size', en: 'Size' }, kind: 'words', options: [] };
      await s.w.t.rootCall.send('PUT', ROUTES.productSetup, {
        setup: { customFields: [{ ...size, inList: false, pickedOnOrder: true }] },
        version,
      });
      const cells = [
        { of: { size: 'M' }, quantity: 1 },
        { of: { size: 'L' }, quantity: OWN_STOCK_QUANTITY - 1 },
      ];
      const draft = await s.w.made({
        lines: [
          {
            productId: s.w.ids.cement,
            quantity: OWN_STOCK_QUANTITY,
            ...(picked ? { cells } : {}),
          },
        ],
      });
      expect(draft.record.lines[0].picks !== undefined).toBe(picked);
      await s.w.office.call.send('POST', orderRoutes.confirm(draft.record.id), {
        version: draft.v,
      });
      const held = await s.figures();
      await s.w.office.call.send('POST', orderRoutes.outside(draft.record.id), {
        version: await s.orderV(draft.record.id),
        outside: { how: 'counter' },
      });
      kept.push([held, await s.figures()]);
    }
    expect(kept[0][0]).toEqual([10, 3]);
    expect(kept[1]).toEqual(kept[0]);
  });

  it('outside#8: a carrier’s send of a prepared order takes its goods out of the warehouse where the company names the carrier’s step, and keeps the step where it names none', async () => {
    const keeps = {
      ...DEMO_WAREHOUSE_LINE,
      left: { note: DEMO_WAREHOUSE_LINE.left!.note },
      stock: { hold: 'confirmed', out: 'delivered' } as const,
    };
    for (const [line, status, figures] of [
      [DEMO_WAREHOUSE_LINE, 'left', [7, 0]],
      [keeps, 'prepared', [10, 3]],
    ] as const) {
      const s = await stockTenant(line);
      const draft = await s.draft();
      await s.w.office.call.send('POST', orderRoutes.confirm(draft.record.id), {
        version: draft.v,
      });
      await s.w.office.call.send('POST', orderRoutes.status(draft.record.id), {
        version: await s.orderV(draft.record.id),
        status: 'prepared',
      });
      expect(await s.figures()).toEqual([10, 3]);
      const sent = await s.w.office.call.send('POST', orderRoutes.outside(draft.record.id), {
        version: await s.orderV(draft.record.id),
        outside: { how: 'carrier', carrier: 'GHN' },
      });
      expect(sent.json<{ record: { status?: string } }>().record.status).toBe(status);
      expect(await s.figures()).toEqual(figures);
    }
  });

  it.each(Object.entries(OWN_LINE_STOCK_STORIES))(
    'own-stock#S3: %s, the two figures standing as the table says after each press, each change naming the order',
    async (_name, { company, steps }) => {
      const s = await stockTenant(company === 'own' ? DEMO_OWN_LINE : DEMO_PREPARED_LINE);
      const order = await s.w.confirmed(await s.draft(), s.driver);
      const id = order.record.request!.id;
      const orderId = order.record.id;
      for (const { press, hand, held } of steps) {
        if (press !== 'confirm') {
          const dv = (await s.w.requestDoc(id)).v;
          const reply =
            press === 'deliver'
              ? await s.deliver(id)
              : press === 'cancel-order'
                ? await s.w.office.call.send('POST', orderRoutes.cancel(orderId), {
                    version: await s.orderV(orderId),
                  })
                : press === 'cancel-delivery'
                  ? await s.w.office.call.send('POST', deliveryRoutes.cancel(id), { version: dv })
                  : press.startsWith('move-order:')
                    ? await s.w.office.call.send('POST', orderRoutes.status(orderId), {
                        version: await s.orderV(orderId),
                        status: press.slice('move-order:'.length),
                      })
                    : await s.driver.call.send('POST', deliveryRoutes.status(id), {
                        version: dv,
                        status: press.slice('move-delivery:'.length),
                      });
          expect(reply.statusCode, press).toBe(200);
        }
        expect(await s.figures(), press).toEqual([hand, held]);
      }
      const filed = await s.moves();
      for (const move of filed) {
        expect(move.cause).toMatchObject({ kind: 'order', id: orderId });
        expect(move.by.name).toBeTruthy();
      }
      // the last change leaves the figures as they stand
      const last = steps.at(-1)!;
      if (filed.length > 0) {
        expect(filed.at(-1)!.items.at(-1)).toMatchObject({
          handNow: last.hand * 1000,
          heldNow: last.held * 1000,
        });
      }
    },
  );

  it('own-stock#1: counted as the box asks while the goods are on a truck (the shelf and the loaded together), then delivered: the figure is the shelf’s', async () => {
    const s = await stockTenant(DEMO_OWN_LINE);
    const order = await s.w.confirmed(await s.draft(), s.driver);
    const id = order.record.request!.id;
    const loaded = await s.driver.call.send('POST', deliveryRoutes.status(id), {
      version: (await s.w.requestDoc(id)).v,
      status: 'left',
    });
    expect(loaded.statusCode).toBe(200);
    // on the way, the goods are still held: 10 in the warehouse, 3 of them held, 7 on the shelf
    expect(await s.figures()).toEqual([10, 3]);
    const read = await s.w.t.rootCall.get(productRoutes.stock(s.w.ids.cement));
    expect(read.statusCode).toBe(200);
    const counted = await s.w.t.rootCall.send('POST', productRoutes.count(s.w.ids.cement), {
      counted: 10_000,
      version: read.json<{ version: string }>().version,
    });
    expect(counted.statusCode).toBe(200);
    expect(await s.figures()).toEqual([10, 3]);
    expect((await s.deliver(id)).statusCode).toBe(200);
    expect(await s.figures()).toEqual([7, 0]);
  });

  it('own-stock#S2: a company that sets nothing writes neither list, and its orders carry no word', async () => {
    const s = await stockTenant({ steps: [] });
    const order = await s.w.confirmed(await s.draft(), s.driver);
    expect((await s.deliver(order.record.request!.id)).statusCode).toBe(200);
    expect(await s.figures()).toEqual([10, 0]);
    expect(await s.moves()).toEqual([]);
    expect(await s.w.storedOrder(order.record.id)).not.toHaveProperty('goods');
  });
});

describe('An order by message in a company that sets goods aside at the confirm', () => {
  /** A company that takes such orders, and one confirmed: nothing set aside, no change filed. */
  async function spoken() {
    const s = await stockTenant(DEMO_WAREHOUSE_LINE);
    await putPart(s.w.t.client, s.w.t.id, 'config', {
      ...startingConfig('Acme'),
      stock: true,
      orderByMessage: true,
    });
    const draft = await s.w.made({ lines: [], noLines: true, message: { text: '3 bao' } });
    const id = draft.record.id;
    const confirmed = await s.w.office.call.send('POST', orderRoutes.confirm(id), {
      version: draft.v,
    });
    expect(confirmed.statusCode).toBe(200);
    expect(await s.figures()).toEqual([10, 0]);
    expect(await s.moves()).toEqual([]);
    const press = async (route: string, body: object = {}) => {
      const reply = await s.w.office.call.send('POST', route, {
        version: await s.orderV(id),
        ...body,
      });
      expect(reply.statusCode).toBe(200);
    };
    const type = async () => {
      const reply = await s.w.office.call.send('PUT', orderRoutes.correct(id), {
        version: await s.orderV(id),
        lines: [{ productId: s.w.ids.cement, quantity: OWN_STOCK_QUANTITY }],
      });
      expect(reply.statusCode).toBe(200);
    };
    return { s, id, press, type };
  }

  it('order-goods#1: holds nothing until its products are typed, then sets them aside once, takes them out as they leave and keeps them out as delivered', async () => {
    const { s, id, press, type } = await spoken();
    expect(await s.w.storedOrder(id)).not.toHaveProperty('goods');
    await type();
    expect(await s.figures()).toEqual([10, 3]);
    await press(orderRoutes.status(id), { status: 'prepared' });
    expect(await s.figures()).toEqual([10, 3]);
    const sent = await s.w.office.call.send(
      'POST',
      orderRoutes.send(id),
      s.w.sendBody({ v: await s.orderV(id), record: { day: DAY } }, s.driver),
    );
    expect(sent.statusCode).toBe(200);
    expect(await s.figures()).toEqual([10, 3]);
    const note = (await s.w.storedOrder(id)).request!.id;
    const left = await s.driver.call.send('POST', deliveryRoutes.status(note), {
      version: (await s.w.requestDoc(note)).v,
      status: 'left',
    });
    expect(left.statusCode).toBe(200);
    expect(await s.figures()).toEqual([7, 0]);
    expect((await s.deliver(note)).statusCode).toBe(200);
    expect(await s.figures()).toEqual([7, 0]);
    expect(await s.moves()).toHaveLength(2);
  });

  it('order-goods#2: one stored as holding goods has its products typed, and is taken back to draft and cancelled with the figures whole', async () => {
    const { s, id, press, type } = await spoken();
    await s.w.alterOrder(id, { goods: 'held' });
    await type();
    expect(await s.figures()).toEqual([10, 3]);
    expect((await s.moves()).at(-1)).toMatchObject({ from: 'free', to: 'held' });
    await press(orderRoutes.reopen(id));
    expect(await s.figures()).toEqual([10, 0]);
    await press(orderRoutes.confirm(id));
    expect(await s.figures()).toEqual([10, 3]);
    await press(orderRoutes.cancel(id));
    expect(await s.figures()).toEqual([10, 0]);
  });

  it('order-goods#5: once its driver has set off it does not go back to draft, and nothing is written; before that it does', async () => {
    const { s, id, press } = await spoken();
    const send = async () => {
      const reply = await s.w.office.call.send(
        'POST',
        orderRoutes.send(id),
        s.w.sendBody({ v: await s.orderV(id), record: { day: DAY } }, s.driver),
      );
      expect(reply.statusCode).toBe(200);
      return (await s.w.storedOrder(id)).request!.id;
    };
    await send();
    await press(orderRoutes.reopen(id));
    await press(orderRoutes.confirm(id));
    const note = await send();
    const left = await s.driver.call.send('POST', deliveryRoutes.status(note), {
      version: (await s.w.requestDoc(note)).v,
      status: 'left',
    });
    expect(left.statusCode).toBe(200);
    const stored = async () => [await s.w.storedOrder(id), await s.w.requestDoc(note)];
    const before = await stored();
    expect(before[0]).toMatchObject({ goods: 'out' });
    const refused = await s.w.office.call.send('POST', orderRoutes.reopen(id), {
      version: await s.orderV(id),
    });
    expect(refused.statusCode).toBe(409);
    expect(await stored()).toEqual(before);
  });
});

describe('An order’s goods while the company keeps no stock', () => {
  const setStock = async (s: Awaited<ReturnType<typeof stockTenant>>, stock: boolean) =>
    await putPart(s.w.t.client, s.w.t.id, 'config', { ...startingConfig('Acme'), stock });

  it('stock-steps#1: a confirm and a delivery move no figure and file no change, and the table stays stored', async () => {
    const s = await stockTenant(DEMO_OWN_LINE);
    await setStock(s, false);
    const order = await s.w.confirmed(await s.draft(), s.driver);
    expect(await s.figures()).toEqual([10, 0]);
    expect((await s.deliver(order.record.request!.id)).statusCode).toBe(200);
    expect(await s.figures()).toEqual([10, 0]);
    expect(await s.moves()).toEqual([]);
    const stored = await s.w.t.client.getRecord(s.w.t.keys.settings);
    expect(JSON.stringify(stored?.data)).toContain('"hold"');
  });

  it('stock-steps#1: an order that held before is given back at its next press, and on again the next confirm holds', async () => {
    const s = await stockTenant(DEMO_OWN_LINE);
    const order = await s.w.confirmed(await s.draft(), s.driver);
    expect(await s.figures()).toEqual([10, 3]);
    await setStock(s, false);
    expect((await s.deliver(order.record.request!.id)).statusCode).toBe(200);
    expect(await s.figures()).toEqual([10, 0]);
    await setStock(s, true);
    await s.w.confirmed(await s.draft(), s.driver);
    expect(await s.figures()).toEqual([10, 3]);
  });
});

describe('A company that confirms first', () => {
  it('repeat-press: two confirms with no driver at the same moment both answer the order, its goods set aside once', async () => {
    const s = await stockTenant(DEMO_WAREHOUSE_LINE);
    const draft = await s.draft();
    const replies = await Promise.all(
      [1, 2].map(() =>
        s.w.office.call.send('POST', orderRoutes.confirm(draft.record.id), { version: draft.v }),
      ),
    );
    expect(replies.map((reply) => reply.statusCode)).toEqual([200, 200]);
    expect(await s.figures()).toEqual([10, 3]);
  });

  it('confirm-first#2: a confirm with the version alone sets the goods aside with no delivery, a send keeps "Đã soạn hàng", the driver takes it out and delivery ends it', async () => {
    const s = await stockTenant(DEMO_WAREHOUSE_LINE);
    const call = s.w.office.call;
    const draft = await s.draft();
    const stored = async () => await s.w.storedOrder(draft.record.id);
    const confirm = await call.send('POST', orderRoutes.confirm(draft.record.id), {
      version: draft.v,
    });
    expect(confirm.statusCode).toBe(200);
    expect(confirm.json<{ request: unknown }>().request).toBeNull();
    expect(await stored()).toMatchObject({
      state: 'confirmed',
      request: null,
      goods: 'held',
      confirmedOn: TODAY,
    });
    expect(await stored()).not.toHaveProperty('status');
    expect(await s.figures()).toEqual([10, 3]);
    // pressed again over the version it was read at, it is answered as the order stands and nothing moves
    const again = await call.send('POST', orderRoutes.confirm(draft.record.id), {
      version: draft.v,
    });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ v: confirm.json<{ v: string }>().v, request: null });
    expect(await s.figures()).toEqual([10, 3]);
    // over the version it now stands at, it is no repeat: a conflict
    const anew = await call.send('POST', orderRoutes.confirm(draft.record.id), {
      version: await s.orderV(draft.record.id),
    });
    expect(anew.statusCode).toBe(409);

    const prepared = await call.send('POST', orderRoutes.status(draft.record.id), {
      version: await s.orderV(draft.record.id),
      status: 'prepared',
    });
    expect(prepared.statusCode).toBe(200);
    const doc = { v: await s.orderV(draft.record.id), record: await stored() };
    const sent = await call.send(
      'POST',
      orderRoutes.send(draft.record.id),
      s.w.sendBody(doc, s.driver),
    );
    expect(sent.statusCode).toBe(200);
    expect(await stored()).toMatchObject({ status: 'prepared', confirmedOn: TODAY });
    expect(await s.figures()).toEqual([10, 3]);
    const id = (await stored()).request!.id;
    const taken = await s.driver.call.send('POST', deliveryRoutes.status(id), {
      version: (await s.w.requestDoc(id)).v,
      status: 'left',
    });
    expect(taken.statusCode).toBe(200);
    expect(await stored()).toMatchObject({ status: 'left' });
    expect(await s.figures()).toEqual([7, 0]);
    expect((await s.deliver(id)).statusCode).toBe(200);
    expect(await stored()).toMatchObject({ state: 'fulfilled' });
    expect(await s.figures()).toEqual([7, 0]);
  });

  it('confirm-first#2: a confirm names the version alone or the driver, the day and the delivery’s id whole, and half of a send is a 400', async () => {
    const s = await stockTenant(DEMO_WAREHOUSE_LINE);
    const draft = await s.draft();
    const half = await s.w.office.call.send('POST', orderRoutes.confirm(draft.record.id), {
      version: draft.v,
      day: draft.record.day,
    });
    expect(half.statusCode).toBe(400);
    expect(await s.figures()).toEqual([10, 0]);
  });

  it('confirm-first#2: a confirmed order cancelled with no delivery gives its goods back', async () => {
    const s = await stockTenant(DEMO_WAREHOUSE_LINE);
    const draft = await s.draft();
    const call = s.w.office.call;
    await call.send('POST', orderRoutes.confirm(draft.record.id), { version: draft.v });
    expect(await s.figures()).toEqual([10, 3]);
    const cancel = await call.send('POST', orderRoutes.cancel(draft.record.id), {
      version: await s.orderV(draft.record.id),
    });
    expect(cancel.statusCode).toBe(200);
    expect(await s.figures()).toEqual([10, 0]);
  });
});

describe('The stock as a copy a device keeps', () => {
  it('stock-columns#1: is the figures whole, says no change at the version held, and moves after a confirm and after a count, alone in the one ask', async () => {
    const s = await stockTenant();
    const call = s.w.t.rootCall;
    const read = async (version = '') => {
      const got = await call.get(`${copyRoute('stock')}${version ? `?version=${version}` : ''}`);
      expect(got.statusCode).toBe(200);
      return stockCopySchema.parse(got.json());
    };
    const whole = await read();
    if (!whole.changed) throw new Error('a read with no version is answered whole');
    expect(whole.data.records.map(({ record }) => [record.id, record.hand, record.held])).toEqual([
      [s.w.ids.cement, 10_000, 0],
    ]);
    expect(await read(whole.version)).toEqual({ changed: false, version: whole.version });

    const ask = async (version: string) => {
      const got = await call.send('POST', COPIES_ROUTE, { held: { stock: version } });
      expect(got.statusCode).toBe(200);
      return copiesReplySchema.parse(got.json());
    };
    expect((await ask(whole.version)).moved).toEqual({});

    await s.w.confirmed(await s.draft(), s.driver);
    const confirmed = await ask(whole.version);
    expect(Object.keys(confirmed.moved)).toEqual(['stock']);
    const sent = confirmed.moved.stock!;
    expect(sent.version).not.toBe(whole.version);
    const sentData = stockCopySchema.parse({ changed: true, ...sent });
    if (!sentData.changed) throw new Error('moved is whole');
    expect(sentData.data.records.map(({ record }) => [record.hand, record.held])).toEqual([
      [10_000, 3_000],
    ]);

    const after = confirmed.moved.stock!.version;
    const figure = (await call.get(productRoutes.stock(s.w.ids.cement))).json<{
      version: string;
    }>();
    const counted = await call.send('POST', productRoutes.count(s.w.ids.cement), {
      counted: 8_000,
      version: figure.version,
    });
    expect(counted.statusCode).toBe(200);
    const last = await read(after);
    expect(last.changed).toBe(true);
    if (last.changed) {
      expect(last.data.records.map(({ record }) => [record.hand, record.held])).toEqual([
        [8_000, 3_000],
      ]);
    }
  });

  it('stock-columns#1: a company that has no figure yet is answered an empty list, at the version none', async () => {
    const w = await ordersTenant(cs, {});
    const got = await w.t.rootCall.get(copyRoute('stock'));
    expect(got.statusCode).toBe(200);
    expect(stockCopySchema.parse(got.json())).toMatchObject({
      changed: true,
      version: '',
      data: { records: [] },
    });
  });
});

describe('The change a press files', () => {
  it('own-stock#S3: names who pressed: a person by their record, the root by its sign-in name with no record', async () => {
    const s = await stockTenant();
    const mine = await s.w.confirmed(await s.draft(), s.driver);
    const rooted = await s.w.t.rootCall.send('POST', orderRoutes.cancel(mine.record.id), {
      version: await s.orderV(mine.record.id),
    });
    expect(rooted.statusCode).toBe(200);
    const [held, back] = await s.moves();
    const { id, code, name } = s.w.office.employee;
    expect(held.by).toEqual({ id, code, name });
    expect(back.by).toMatchObject({ id: null, code: null });
    expect(back.by.name).toBeTruthy();
  });
});

describe('An order’s goods when the store does not do as asked', () => {
  it('own-stock#S5: the store refusing the one write leaves the delivery, its order, the figures and the changes as they stood', async () => {
    const f = flaky();
    const s = await stockTenant(DEMO_OWN_LINE, f.wrap);
    const order = await s.w.confirmed(await s.draft(), s.driver);
    const id = order.record.request!.id;
    f.plan.write = (key) => (key.includes('.stock') ? 'throw' : null);
    expect((await s.deliver(id)).statusCode).toBe(503);
    f.plan.write = undefined;
    expect((await s.w.requestDoc(id)).record.state).toBe('waiting');
    expect((await s.w.storedOrder(order.record.id)).state).toBe('confirmed');
    expect(await s.figures()).toEqual([10, 3]);
    expect((await s.moves()).map(({ to }) => to)).toEqual(['held']);
  });

  it('own-stock#S6: figures the store does not give stop the press: a 503, nothing written, never a delivery without its deduct', async () => {
    const f = flaky();
    const s = await stockTenant(DEMO_OWN_LINE, f.wrap);
    const order = await s.w.confirmed(await s.draft(), s.driver);
    const id = order.record.request!.id;
    f.plan.read = (key) => key.endsWith('.stock.list') || key.includes('.stock.list');
    expect((await s.deliver(id)).statusCode).toBe(503);
    f.plan.read = undefined;
    expect((await s.w.requestDoc(id)).record.state).toBe('waiting');
    expect(await s.figures()).toEqual([10, 3]);
  });

  it('own-stock#S7: a press sent again after a lost answer moves the figures once, and a delivery cancelled then another delivered is deducted once', async () => {
    const s = await stockTenant();
    const order = await s.w.confirmed(await s.draft(), s.driver);
    const id = order.record.request!.id;
    const doc = await s.w.requestDoc(id);
    await s.driver.call.send('POST', deliveryRoutes.photoAddress(id), PHOTO_ASK);
    expect(
      (await s.driver.call.send('POST', deliveryRoutes.deliver(id), { version: doc.v })).statusCode,
    ).toBe(200);
    const again = await s.driver.call.send('POST', deliveryRoutes.deliver(id), { version: doc.v });
    expect(again.statusCode).toBeLessThan(500);
    expect(await s.figures()).toEqual([7, 0]);
    expect((await s.moves()).filter(({ to }) => to === 'out')).toHaveLength(1);
    // a cancelled first delivery, the order sent again, its second delivered: deducted once
    const second = await stockTenant();
    const o = await second.w.confirmed(await second.draft(), second.driver);
    const first = o.record.request!.id;
    expect(
      (
        await second.w.office.call.send('POST', deliveryRoutes.cancel(first), {
          version: (await second.w.requestDoc(first)).v,
        })
      ).statusCode,
    ).toBe(200);
    expect(await second.figures()).toEqual([10, 3]);
    const fresh = await second.w.read(DAY, o.record.id);
    const resent = await second.w.office.call.send(
      'POST',
      orderRoutes.send(o.record.id),
      second.w.sendBody(fresh, second.driver),
    );
    expect(resent.statusCode).toBe(200);
    const next = second.w.orderDoc(resent).request!.record.id;
    expect((await second.deliver(next)).statusCode).toBe(200);
    expect(await second.figures()).toEqual([7, 0]);
  });

  it('own-stock#S8: another press moving the list between the read and the write is counted with this one', async () => {
    const f = flaky();
    const s = await stockTenant(DEMO_OWN_LINE, f.wrap);
    const order = await s.w.confirmed(await s.draft(), s.driver);
    const id = order.record.request!.id;
    const asking = {
      storage: tenantStorage(s.w.t.client, s.w.t.id),
      log: { info: () => undefined },
    };
    let forced = false;
    f.plan.write = async (key) => {
      if (forced || !key.includes('.stock')) return null;
      forced = true;
      // another press lands on the same product first, and is waited for: the write finds the list moved
      await change(asking, STOCK_LIST, (list) => ({
        put: list.records.map(({ record }) => ({ ...record, hand: record.hand - 1000 })),
        answer: null,
      }));
      return 'moved';
    };
    expect((await s.deliver(id)).statusCode).toBe(200);
    f.plan.write = undefined;
    expect(await s.figures()).toEqual([6, 0]);
  });
});

describe('A day closed over several orders of one product', () => {
  it('held-for#1: the product’s page names each order that holds its goods, newest first, and an order that is delivered or cancelled leaves the list', async () => {
    const s = await stockTenant(DEMO_PREPARED_LINE);
    const holds = async () => {
      const got = await s.w.t.rootCall.get(productRoutes.stock(s.w.ids.cement));
      expect(got.statusCode).toBe(200);
      return stockReplySchema.parse(got.json());
    };
    expect((await holds()).holds).toEqual([]);
    const first = await s.w.confirmed(await s.draft(), s.driver);
    const second = await s.w.confirmed(await s.draft(), s.driver);
    for (const order of [first, second]) {
      const sent = await s.w.office.call.send('POST', orderRoutes.status(order.record.id), {
        version: await s.orderV(order.record.id),
        status: 'prepared',
      });
      expect(sent.statusCode).toBe(200);
    }
    const reply = await holds();
    expect(reply.held).toBe(6_000);
    expect(reply.holds).toEqual([
      { id: second.record.id, number: String(second.record.number), held: 3_000 },
      { id: first.record.id, number: String(first.record.number), held: 3_000 },
    ]);
    // the stored record keeps them, a count beside leaves them
    const counted = await s.w.t.rootCall.send('POST', productRoutes.count(s.w.ids.cement), {
      counted: 12_000,
      version: reply.version,
    });
    expect(counted.statusCode).toBe(200);
    expect(stockReplySchema.parse(counted.json()).holds).toEqual(reply.holds);
    const cancelled = await s.w.office.call.send('POST', orderRoutes.cancel(first.record.id), {
      version: await s.orderV(first.record.id),
    });
    expect(cancelled.statusCode).toBe(200);
    expect((await holds()).holds).toEqual([
      { id: second.record.id, number: String(second.record.number), held: 3_000 },
    ]);
  });
});

describe('An order given in parts under a company’s table', () => {
  /** Press a delivery's status as its driver does, and an order's as the office does. */
  const presses = (s: Awaited<ReturnType<typeof stockTenant>>, orderId: string) => ({
    pickUp: async (id: string) =>
      await s.driver.call.send('POST', deliveryRoutes.status(id), {
        version: (await s.w.requestDoc(id)).v,
        status: 'left',
      }),
    order: async (status: string) =>
      await s.w.office.call.send('POST', orderRoutes.status(orderId), {
        version: await s.orderV(orderId),
        status,
      }),
  });

  it('part-goods#2: a company that holds from the confirm keeps the whole rest held and takes only what is delivered out, the last part leaving nothing held', async () => {
    const s = await stockTenant(DEMO_OWN_LINE);
    const draft = await s.draft();
    const orderId = draft.record.id;
    const one = { lines: [{ productId: s.w.ids.cement, quantity: 1 }] };
    const first = await s.w.confirmed(draft, s.driver, one);
    expect(await s.figures()).toEqual([10, 3]);
    const id = first.record.request!.id;
    expect((await presses(s, orderId).pickUp(id)).statusCode).toBe(200);
    expect(await s.figures()).toEqual([10, 3]);
    expect((await s.deliver(id)).statusCode).toBe(200);
    // one is out for good, the two left stay held
    expect(await s.figures()).toEqual([9, 2]);
    expect(await s.w.storedOrder(orderId)).toMatchObject({
      state: 'confirmed',
      goods: 'held',
      goodsOut: [{ item: s.w.ids.cement, quantity: 1 }],
    });
    const rest = await s.w.office.call.send(
      'POST',
      orderRoutes.send(orderId),
      s.w.sendBody(
        { v: await s.orderV(orderId), record: await s.w.storedOrder(orderId) },
        s.driver,
      ),
    );
    expect(rest.statusCode).toBe(200);
    expect(await s.figures()).toEqual([9, 2]);
    expect((await s.deliver((await s.w.storedOrder(orderId)).request!.id)).statusCode).toBe(200);
    expect(await s.figures()).toEqual([7, 0]);
    expect(await s.w.storedOrder(orderId)).toMatchObject({ state: 'fulfilled', goods: 'out' });
  });

  it('part-goods#2: a company that sets goods aside when prepared holds the part prepared and not the rest, and the part is out when the driver takes it', async () => {
    const s = await stockTenant(DEMO_PREPARED_LINE);
    const draft = await s.draft();
    const orderId = draft.record.id;
    const first = await s.w.confirmed(draft, s.driver, {
      lines: [{ productId: s.w.ids.cement, quantity: 1 }],
    });
    const id = first.record.request!.id;
    expect(await s.figures()).toEqual([10, 0]);
    expect((await presses(s, orderId).order('prepared')).statusCode).toBe(200);
    // the order stands prepared now, so the rest held back stands there too and is set aside with the part
    expect(await s.figures()).toEqual([10, 3]);
    expect((await presses(s, orderId).pickUp(id)).statusCode).toBe(200);
    expect(await s.figures()).toEqual([9, 2]);
    expect((await s.deliver(id)).statusCode).toBe(200);
    expect(await s.figures()).toEqual([9, 2]);
    // the order cancelled for its rest keeps what was delivered, the one out
    const done = await s.w.office.call.send('POST', orderRoutes.cancel(orderId), {
      version: await s.orderV(orderId),
    });
    expect(done.statusCode).toBe(200);
    expect(await s.figures()).toEqual([9, 0]);
    expect(await s.w.storedOrder(orderId)).toMatchObject({ state: 'fulfilled' });
  });
});

describe('Goods coming back under a company’s table', () => {
  /** An order of three given to the driver, prepared, and taken out by the driver: its goods are out. */
  async function onTheWay() {
    const s = await stockTenant(DEMO_PREPARED_LINE);
    const order = await s.w.confirmed(await s.draft(), s.driver);
    const orderId = order.record.id;
    const id = order.record.request!.id;
    const sent = await s.w.office.call.send('POST', orderRoutes.status(orderId), {
      version: await s.orderV(orderId),
      status: 'prepared',
    });
    expect(sent.statusCode).toBe(200);
    const taken = await s.driver.call.send('POST', deliveryRoutes.status(id), {
      version: (await s.w.requestDoc(id)).v,
      status: 'left',
    });
    expect(taken.statusCode).toBe(200);
    expect(await s.figures()).toEqual([7, 0]);
    const receive = async (version?: string, call = s.w.office.call) =>
      await call.send('POST', orderRoutes.receivedBack(orderId), {
        version: version ?? (await s.orderV(orderId)),
      });
    return { s, orderId, id, receive };
  }

  it('failed-back#1: the driver says it could not be delivered with a reason: the delivery is cancelled, the order is freed and returning, the goods stay out until received back', async () => {
    const { s, orderId, id, receive } = await onTheWay();
    const fail = (version: string, body: object = { reason: 'Khách vắng' }, call = s.driver.call) =>
      call.send('POST', deliveryRoutes.fail(id), { version, ...body });
    const version = (await s.w.requestDoc(id)).v;
    const before = await s.orderV(orderId);
    // a reason is asked, and it is the driver's own delivery alone: another driver, the office and the root are refused
    expect((await fail(version, {})).statusCode).toBe(400);
    const other = await s.w.t.staff('DRV-O', { department: { 'deliveries.canDeliver': true } });
    expect((await fail(version, undefined, other.call)).statusCode).toBe(403);
    expect((await fail(version, undefined, s.w.office.call)).statusCode).toBe(403);
    expect((await fail(version, undefined, s.w.t.rootCall)).statusCode).toBe(403);
    expect((await s.w.requestDoc(id)).record.state).toBe('waiting');
    const done = await fail(version);
    expect(done.statusCode).toBe(200);
    // the delivery says it was its driver who could not make it
    expect(await s.w.requestDoc(id)).toMatchObject({
      record: { state: 'cancelled', cancelReason: 'Khách vắng', failed: true },
    });
    expect(await s.w.storedOrder(orderId)).toMatchObject({
      state: 'confirmed',
      request: null,
      goods: 'out',
      returning: true,
      dropped: { reason: 'Khách vắng' },
    });
    expect(await s.figures()).toEqual([7, 0]);
    // pressed again with the same reason it is answered as it stands, with another it is a conflict
    expect((await fail(version)).statusCode).toBe(200);
    expect((await fail(version, { reason: 'Sai địa chỉ' })).statusCode).toBe(409);
    // received back: the goods settle at the order's status, no status moved
    // over a version that moved while the goods are returning, it is a conflict and nothing moves
    expect((await receive(before)).statusCode).toBe(409);
    expect(await s.figures()).toEqual([7, 0]);
    const stale = await s.orderV(orderId);
    const back = await receive();
    expect(back.statusCode).toBe(200);
    const stored = await s.w.storedOrder(orderId);
    expect(stored).toMatchObject({ state: 'confirmed', request: null });
    expect(stored).not.toHaveProperty('returning');
    expect(await s.figures()).toEqual([10, 3]);
    expect(
      (await s.moves()).some(({ cause }) => cause.kind === 'order' && cause.id === orderId),
    ).toBe(true);
    // pressed again over the version it was read at it is as it stands, over the version now it is a conflict
    expect((await receive(stale)).statusCode).toBe(200);
    expect((await receive()).statusCode).toBe(409);
    expect(await s.figures()).toEqual([10, 3]);
  });

  it('failed-back#2: the office cancelling the delivery, or the order, while the goods are out leaves them returning too, and a person who may not count stock cannot receive them', async () => {
    const one = await onTheWay();
    const cancelled = await one.s.w.office.call.send('POST', deliveryRoutes.cancel(one.id), {
      version: (await one.s.w.requestDoc(one.id)).v,
      reason: 'Sai địa chỉ',
    });
    expect(cancelled.statusCode).toBe(200);
    expect(await one.s.w.storedOrder(one.orderId)).toMatchObject({ goods: 'out', returning: true });
    expect(await one.s.figures()).toEqual([7, 0]);
    expect((await one.receive(undefined, one.s.driver.call)).statusCode).toBe(403);
    expect((await one.receive()).statusCode).toBe(200);
    expect(await one.s.figures()).toEqual([10, 3]);

    const two = await onTheWay();
    const gone = await two.s.w.office.call.send('POST', orderRoutes.cancel(two.orderId), {
      version: await two.s.orderV(two.orderId),
      reason: 'Hết hàng',
    });
    expect(gone.statusCode).toBe(200);
    expect(await two.s.w.storedOrder(two.orderId)).toMatchObject({
      state: 'cancelled',
      goods: 'out',
      returning: true,
    });
    expect(await two.s.figures()).toEqual([7, 0]);
    expect((await two.receive()).statusCode).toBe(200);
    const stored = await two.s.w.storedOrder(two.orderId);
    expect(stored).toMatchObject({ state: 'cancelled' });
    expect(stored).not.toHaveProperty('goods');
    expect(await two.s.figures()).toEqual([10, 0]);
  });

  it('failed-back#3: a driver’s day closed with the delivery on its way leaves the goods returning; an order that asks for nothing back is a conflict; and a give while they are returning keeps what was asked', async () => {
    const { s, orderId, receive } = await onTheWay();
    const asked = closeRequestFor(
      driverDay(
        (await s.w.dueOn(DAY)).map(({ record }) => record),
        s.driver.employee.id,
      ),
    );
    const closed = await s.w.office.call.send(
      'POST',
      reconciliationRoutes.close(DAY, s.driver.employee.id),
      asked,
    );
    expect(closed.statusCode).toBe(200);
    expect(await s.w.storedOrder(orderId)).toMatchObject({ goods: 'out', returning: true });
    expect(await s.figures()).toEqual([7, 0]);
    // given again before it is received back, to a driver whose day is open: the goods stay asked back, and out
    const next = await s.w.t.staff('DRV-N', { department: { 'deliveries.canDeliver': true } });
    const again = await s.w.office.call.send(
      'POST',
      orderRoutes.send(orderId),
      s.w.sendBody({ v: await s.orderV(orderId), record: await s.w.storedOrder(orderId) }, next),
    );
    expect(again.statusCode).toBe(200);
    expect(await s.w.storedOrder(orderId)).toMatchObject({ goods: 'out', returning: true });
    expect(await s.figures()).toEqual([7, 0]);
    // the warehouse receives them back: they count again, and a second press asks for nothing
    expect((await receive()).statusCode).toBe(200);
    expect(await s.w.storedOrder(orderId)).not.toHaveProperty('returning');
    expect((await receive()).statusCode).toBe(409);
  });

  it('failed-back#5: goods received back on an order given again meanwhile leave its live delivery as it stands; with none live the answer carries none too', async () => {
    const { s, orderId, id, receive } = await onTheWay();
    const failed = await s.driver.call.send('POST', deliveryRoutes.fail(id), {
      version: (await s.w.requestDoc(id)).v,
      reason: 'Khách vắng',
    });
    expect(failed.statusCode).toBe(200);
    // failed, then given again: the order is returning and holds a live delivery
    const next = await s.w.t.staff('DRV-N', { department: { 'deliveries.canDeliver': true } });
    const again = await s.w.office.call.send(
      'POST',
      orderRoutes.send(orderId),
      s.w.sendBody({ v: await s.orderV(orderId), record: await s.w.storedOrder(orderId) }, next),
    );
    expect(again.statusCode).toBe(200);
    const liveId = (await s.w.storedOrder(orderId)).request!.id;
    expect((await s.w.requestDoc(liveId)).record.state).not.toBe('cancelled');
    // a live delivery: the press leaves it as it stands, so the answer carries no moved request, and the order keeps it
    const back = await receive();
    expect(back.statusCode).toBe(200);
    expect(back.json<{ request: unknown }>().request).toBeNull();
    expect((await s.w.requestDoc(liveId)).record.state).not.toBe('cancelled');
    const kept = await s.w.storedOrder(orderId);
    expect(kept.request!.id).toBe(liveId);
    expect(kept).not.toHaveProperty('returning');
    // received back with none live: the answer carries no request
    const bare = await onTheWay();
    const failedAgain = await bare.s.driver.call.send('POST', deliveryRoutes.fail(bare.id), {
      version: (await bare.s.w.requestDoc(bare.id)).v,
      reason: 'Khách vắng',
    });
    expect(failedAgain.statusCode).toBe(200);
    const none = await bare.receive();
    expect(none.statusCode).toBe(200);
    expect(none.json<{ request: unknown }>().request).toBeNull();
  });

  /** An order of three whose first part (one) was delivered, its rest of two given to the driver, taken, and failed:
   * the two are asked back, the order has a part delivered and no live delivery. */
  async function restFailed() {
    const s = await stockTenant(DEMO_PREPARED_LINE);
    const draft = await s.draft();
    const orderId = draft.record.id;
    const one = { lines: [{ productId: s.w.ids.cement, quantity: 1 }] };
    const first = await s.w.confirmed(draft, s.driver, one);
    const firstId = first.record.request!.id;
    const pickUp = async (id: string, call = s.driver.call) =>
      await call.send('POST', deliveryRoutes.status(id), {
        version: (await s.w.requestDoc(id)).v,
        status: 'left',
      });
    const prepare = async () =>
      await s.w.office.call.send('POST', orderRoutes.status(orderId), {
        version: await s.orderV(orderId),
        status: 'prepared',
      });
    expect((await prepare()).statusCode).toBe(200);
    expect((await pickUp(firstId)).statusCode).toBe(200);
    expect((await s.deliver(firstId)).statusCode).toBe(200);
    // the order is back where it stood, prepared: its rest stays set aside
    expect(await s.figures()).toEqual([9, 2]);
    const give = async (driver = s.driver) =>
      await s.w.office.call.send(
        'POST',
        orderRoutes.send(orderId),
        s.w.sendBody(
          { v: await s.orderV(orderId), record: await s.w.storedOrder(orderId) },
          driver,
        ),
      );
    expect((await give()).statusCode).toBe(200);
    const restId = (await s.w.storedOrder(orderId)).request!.id;
    expect((await pickUp(restId)).statusCode).toBe(200);
    expect(await s.figures()).toEqual([7, 0]);
    const fail = async (id: string, call = s.driver.call) =>
      await call.send('POST', deliveryRoutes.fail(id), {
        version: (await s.w.requestDoc(id)).v,
        reason: 'Khách vắng',
      });
    expect((await fail(restId)).statusCode).toBe(200);
    const receive = async () =>
      await s.w.office.call.send('POST', orderRoutes.receivedBack(orderId), {
        version: await s.orderV(orderId),
      });
    const cancelRest = async () =>
      await s.w.office.call.send('POST', orderRoutes.cancel(orderId), {
        version: await s.orderV(orderId),
      });
    return { s, orderId, give, pickUp, receive, cancelRest };
  }

  it('failed-back#4: the rest of an order with a part delivered cannot be cancelled while its goods are returning, and can once they are received back', async () => {
    const { s, orderId, receive, cancelRest } = await restFailed();
    expect(await s.w.storedOrder(orderId)).toMatchObject({
      state: 'confirmed',
      request: null,
      goods: 'out',
      returning: true,
    });
    expect(await s.figures()).toEqual([7, 0]);
    // refused, and nothing moves: the goods are not counted again while they stand on the truck
    expect((await cancelRest()).statusCode).toBe(409);
    expect(await s.figures()).toEqual([7, 0]);
    expect(await s.w.storedOrder(orderId)).toMatchObject({ state: 'confirmed', returning: true });
    expect((await receive()).statusCode).toBe(200);
    expect(await s.figures()).toEqual([9, 2]);
    expect((await cancelRest()).statusCode).toBe(200);
    expect(await s.w.storedOrder(orderId)).toMatchObject({ state: 'fulfilled' });
    expect(await s.figures()).toEqual([9, 0]);
  });

  it('failed-back#5: a rest given to another driver while its goods are on the first truck keeps the mark and the figures; the delivery that fulfils the order drops the mark and leaves the goods out', async () => {
    const { s, orderId, give, pickUp, receive } = await restFailed();
    const next = await s.w.t.staff('DRV-N', { department: { 'deliveries.canDeliver': true } });
    expect((await give(next)).statusCode).toBe(200);
    expect(await s.w.storedOrder(orderId)).toMatchObject({ goods: 'out', returning: true });
    expect(await s.figures()).toEqual([7, 0]);
    const id = (await s.w.storedOrder(orderId)).request!.id;
    expect((await pickUp(id, next.call)).statusCode).toBe(200);
    expect(await s.figures()).toEqual([7, 0]);
    await next.call.send('POST', deliveryRoutes.photoAddress(id), PHOTO_ASK);
    const done = await next.call.send('POST', deliveryRoutes.deliver(id), {
      version: (await s.w.requestDoc(id)).v,
    });
    expect(done.statusCode).toBe(200);
    const stored = await s.w.storedOrder(orderId);
    expect(stored).toMatchObject({ state: 'fulfilled', goods: 'out' });
    expect(stored).not.toHaveProperty('returning');
    expect(await s.figures()).toEqual([7, 0]);
    // nothing is asked back any more
    expect((await receive()).statusCode).toBe(409);
  });

  it('failed-back#6: the day’s close of the second driver, with the goods still asked back from the first, leaves them asked back and out', async () => {
    const { s, orderId, give, pickUp, receive } = await restFailed();
    const next = await s.w.t.staff('DRV-N', { department: { 'deliveries.canDeliver': true } });
    expect((await give(next)).statusCode).toBe(200);
    const id = (await s.w.storedOrder(orderId)).request!.id;
    expect((await pickUp(id, next.call)).statusCode).toBe(200);
    const asked = closeRequestFor(
      driverDay(
        (await s.w.dueOn(DAY)).map(({ record }) => record),
        next.employee.id,
      ),
    );
    const closed = await s.w.office.call.send(
      'POST',
      reconciliationRoutes.close(DAY, next.employee.id),
      asked,
    );
    expect(closed.statusCode).toBe(200);
    expect(await s.w.storedOrder(orderId)).toMatchObject({ goods: 'out', returning: true });
    expect(await s.figures()).toEqual([7, 0]);
    expect((await receive()).statusCode).toBe(200);
    expect(await s.figures()).toEqual([9, 2]);
  });
});

describe('A customer’s return of a delivered order', () => {
  /** An order of three of the cement and one of the fee (no stock kept), delivered: the cement is out. */
  async function delivered() {
    const s = await stockTenant(DEMO_PREPARED_LINE);
    const draft = await s.w.made({
      lines: [
        { productId: s.w.ids.cement, quantity: OWN_STOCK_QUANTITY },
        { productId: s.w.ids.fee, quantity: 1 },
      ],
    });
    const orderId = draft.record.id;
    const order = await s.w.confirmed(draft, s.driver);
    const id = order.record.request!.id;
    await s.w.office.call.send('POST', orderRoutes.status(orderId), {
      version: await s.orderV(orderId),
      status: 'prepared',
    });
    await s.driver.call.send('POST', deliveryRoutes.status(id), {
      version: (await s.w.requestDoc(id)).v,
      status: 'left',
    });
    expect((await s.deliver(id)).statusCode).toBe(200);
    expect(await s.w.storedOrder(orderId)).toMatchObject({ state: 'fulfilled' });
    const giveBack = async (
      lines: object[],
      version?: string,
      call = s.w.office.call,
      returnId = newId(),
    ) =>
      await call.send('POST', orderRoutes.return(orderId), {
        id: returnId,
        version: version ?? (await s.orderV(orderId)),
        lines,
      });
    return { s, orderId, giveBack };
  }

  it('customer-return#1: the good part of a kept product goes back on the shelf, one change names the order, the fee’s part enters nothing, the order stays fulfilled with its return', async () => {
    const { s, orderId, giveBack } = await delivered();
    const { cement, fee } = s.w.ids;
    expect(await s.figures()).toEqual([7, 0]);
    const done = await giveBack([
      { productId: cement, quantity: 2, good: 1.5 },
      { productId: fee, quantity: 1, good: 1 },
    ]);
    expect(done.statusCode).toBe(200);
    const stored = await s.w.storedOrder(orderId);
    expect(stored).toMatchObject({ state: 'fulfilled' });
    expect(stored.returns).toHaveLength(1);
    expect(stored.returns![0].lines).toEqual([
      { productId: cement, quantity: 2, good: 1.5 },
      { productId: fee, quantity: 1, good: 1 },
    ]);
    expect(await s.figures()).toEqual([8.5, 0]);
    const filed = (await s.moves()).filter(({ cause }) => cause.kind === 'return');
    expect(filed).toHaveLength(1);
    expect(filed[0].cause).toMatchObject({ kind: 'return', id: orderId });
    expect(filed[0].items).toEqual([
      { product: cement, hand: 1500, held: 0, handNow: 8500, heldNow: 0 },
    ]);
    // what is left to come back counts what came back: a second return of the rest is fine, past it is a 400
    expect((await giveBack([{ productId: cement, quantity: 1.5, good: 0 }])).statusCode).toBe(400);
    expect((await giveBack([{ productId: cement, quantity: 1, good: 1 }])).statusCode).toBe(200);
    expect(await s.figures()).toEqual([9.5, 0]);
    expect((await s.w.storedOrder(orderId)).returns).toHaveLength(2);
  });

  it('customer-return#2: a return refused changes nothing: too many, a product twice, more good than came back, a product not on the order, a person who may not edit orders, an order not fulfilled, a version read before another return', async () => {
    const { s, orderId, giveBack } = await delivered();
    const { cement, sand } = s.w.ids;
    const none = async () => {
      expect(await s.figures()).toEqual([7, 0]);
      expect((await s.w.storedOrder(orderId)).returns).toBeUndefined();
    };
    expect((await giveBack([{ productId: cement, quantity: 4, good: 0 }])).statusCode).toBe(400);
    expect(
      (
        await giveBack([
          { productId: cement, quantity: 1, good: 0 },
          { productId: cement, quantity: 1, good: 0 },
        ])
      ).statusCode,
    ).toBe(400);
    expect((await giveBack([{ productId: cement, quantity: 1, good: 2 }])).statusCode).toBe(400);
    expect((await giveBack([{ productId: sand, quantity: 1, good: 0 }])).statusCode).toBe(400);
    expect((await giveBack([])).statusCode).toBe(400);
    await none();
    expect(
      (await giveBack([{ productId: cement, quantity: 1, good: 1 }], undefined, s.driver.call))
        .statusCode,
    ).toBe(403);
    await none();
    // an order not fulfilled is a conflict
    const open = await s.w.confirmed(await s.draft(), s.driver);
    const refused = await s.w.office.call.send('POST', orderRoutes.return(open.record.id), {
      id: newId(),
      version: open.v,
      lines: [{ productId: cement, quantity: 1, good: 1 }],
    });
    expect(refused.statusCode).toBe(409);
    // read before another return was made, it is a conflict and nothing more is written
    const read = await s.orderV(orderId);
    expect((await giveBack([{ productId: cement, quantity: 1, good: 0 }])).statusCode).toBe(200);
    const stale = await giveBack([{ productId: cement, quantity: 1, good: 1 }], read);
    expect(stale.statusCode).toBe(409);
    expect((await s.w.storedOrder(orderId)).returns).toHaveLength(1);
    expect(await s.figures()).toEqual([7, 0]);
  });

  it('repeat-press: a return with no id, as a page from before the id sends, is kept once, and the same body again is a conflict', async () => {
    const { s, orderId } = await delivered();
    const body = {
      version: await s.orderV(orderId),
      lines: [{ productId: s.w.ids.cement, quantity: 1, good: 1 }],
    };
    const press = () => s.w.office.call.send('POST', orderRoutes.return(orderId), body);
    expect((await press()).statusCode).toBe(200);
    expect((await press()).statusCode).toBe(409);
    const { returns } = await s.w.storedOrder(orderId);
    expect(returns).toHaveLength(1);
    expect(returns![0]).not.toHaveProperty('id');
    expect(await s.figures()).toEqual([8, 0]);
  });

  it('repeat-press: a return pressed again with its id is answered as the order stands, over either version, and records nothing more; another id is another return', async () => {
    const { s, orderId, giveBack } = await delivered();
    const { cement } = s.w.ids;
    const lines = [{ productId: cement, quantity: 1, good: 1 }];
    const [read, mine] = [await s.orderV(orderId), newId()];
    const first = await giveBack(lines, read, s.w.office.call, mine);
    expect(first.statusCode).toBe(200);
    expect((await s.w.storedOrder(orderId)).returns).toMatchObject([{ id: mine }]);
    for (const version of [read, await s.orderV(orderId)]) {
      const again = await giveBack(lines, version, s.w.office.call, mine);
      expect(again.statusCode).toBe(200);
      expect(again.json()).toMatchObject({ v: first.json<{ v: string }>().v, request: null });
    }
    expect((await s.w.storedOrder(orderId)).returns).toHaveLength(1);
    expect(await s.figures()).toEqual([8, 0]);
    expect((await s.moves()).filter(({ cause }) => cause.kind === 'return')).toHaveLength(1);
    expect((await giveBack(lines)).statusCode).toBe(200);
    expect((await s.w.storedOrder(orderId)).returns).toHaveLength(2);
    expect(await s.figures()).toEqual([9, 0]);
  });

  it('repeat-press: two presses of one return at the same moment record it once', async () => {
    const { s, orderId, giveBack } = await delivered();
    const lines = [{ productId: s.w.ids.cement, quantity: 1, good: 1 }];
    const [read, mine] = [await s.orderV(orderId), newId()];
    const replies = await Promise.all(
      [1, 2].map(() => giveBack(lines, read, s.w.office.call, mine)),
    );
    expect(replies.map((reply) => reply.statusCode)).toEqual([200, 200]);
    expect((await s.w.storedOrder(orderId)).returns).toHaveLength(1);
    expect(await s.figures()).toEqual([8, 0]);
  });

  it('stock-switch#2: a return while the company keeps no stock raises no figure and files no change, and the return is kept on the order', async () => {
    const { s, orderId, giveBack } = await delivered();
    const { cement } = s.w.ids;
    await putPart(s.w.t.client, s.w.t.id, 'config', { ...startingConfig('Acme'), stock: false });
    const before = (await s.moves()).length;

    const done = await giveBack([{ productId: cement, quantity: 2, good: 1.5 }]);

    expect(done.statusCode).toBe(200);
    expect((await s.w.storedOrder(orderId)).returns).toHaveLength(1);
    expect(await s.figures()).toEqual([7, 0]);
    expect(await s.moves()).toHaveLength(before);
  });

  it('customer-return#3: a return with nothing still good saves the return and moves no figure and files no change', async () => {
    const { s, orderId, giveBack } = await delivered();
    expect((await giveBack([{ productId: s.w.ids.cement, quantity: 1, good: 0 }])).statusCode).toBe(
      200,
    );
    expect((await s.w.storedOrder(orderId)).returns).toHaveLength(1);
    expect(await s.figures()).toEqual([7, 0]);
    expect((await s.moves()).some(({ cause }) => cause.kind === 'return')).toBe(false);
  });
});
