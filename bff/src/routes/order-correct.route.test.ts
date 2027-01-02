import {
  type ActivityEntry,
  addDays,
  closeRequestFor,
  deliveryRoutes,
  driverDay,
  type Line,
  listImportRoute,
  orderRoutes,
  reconciliationRoutes,
  ROUTES,
  savedOrderSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, deliverWithPhoto, logTo, OFFICE_RIGHTS, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';

const SOME_TIME = expect.any(Number) as number;
const SOME_NAME = expect.any(String) as string;

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** A tenant with its office, a driver who signs in, and the calls a correction makes. */
async function correctingTenant(options: Parameters<typeof ordersTenant>[1] = {}) {
  const w = await ordersTenant(cs, options);
  const tung = await w.t.staff('DRV-C', { department: { 'deliveries.canDeliver': true } });
  const correct = (
    id: string,
    version: string,
    body: object = {},
    call: { send: typeof w.office.call.send } = w.office.call,
  ) =>
    call.send('PUT', orderRoutes.correct(id), {
      version,
      lines: [
        { productId: w.ids.cement, quantity: 4 },
        { productId: w.ids.fee, quantity: 1 },
      ],
      ...body,
    });
  /** An order given to the driver, the order as stored and its delivery. */
  const given = async (over: object = {}) => {
    const sent = await w.confirmed(await w.made(), tung, over);
    const id = sent.record.id;
    return { id, order: await w.storedOrder(id), version: sent.v };
  };
  const orderV = async (id: string) => (await w.read(DAY, id)).v;
  return { w, tung, correct, given, orderV };
}

describe('A confirmed order put right before its goods are set aside', () => {
  it('writes the order and its waiting delivery together: a line kept keeps its price, one added takes today’s, the delivery carries the same lines, total and note, and the driver is told', async () => {
    const logged: ActivityEntry[] = [];
    const d = await correctingTenant({ activity: logTo(logged) });
    const { id, order } = await d.given();
    // the cement was sold at another price when the order was made: it keeps it
    await d.w.alterOrder(id, {
      lines: order.lines.map((line) =>
        line.productId === d.w.ids.cement ? { ...line, price: 1000, amount: 10000 } : line,
      ),
      total: 10000 + order.lines[1].amount!,
    });
    const reply = await d.correct(id, await d.orderV(id), { note: 'Gọi trước khi giao' });
    expect(reply.statusCode).toBe(200);
    const saved = savedOrderSchema.parse(reply.json());
    expect(saved.record.lines).toEqual([
      { ...order.lines[0], price: 1000, quantity: 4, amount: 4000 },
      expect.objectContaining({ productId: d.w.ids.fee, price: 50000, quantity: 1, amount: 50000 }),
    ]);
    expect(saved.record).toMatchObject({ total: 54000, note: 'Gọi trước khi giao' });
    expect(saved.record).not.toHaveProperty('corrected');
    const delivery = (await d.w.requestDoc(order.request!.id)).record;
    expect(delivery).toMatchObject({
      state: 'waiting',
      lines: saved.record.lines,
      total: 54000,
      note: 'Gọi trước khi giao',
      corrected: { at: SOME_TIME, by: SOME_NAME, what: { goods: SOME_TIME } },
    });
    expect(saved.request?.record).toEqual(delivery);
    expect(logged.find((one) => one.action === 'order.correct')).toMatchObject({
      targetId: id,
      memo: { outcome: 'saved' },
    });
    // the note taken off the order is taken off its delivery
    const again = await d.correct(id, saved.v, { note: '' });
    expect(again.statusCode).toBe(200);
    expect((await d.w.requestDoc(order.request!.id)).record).not.toHaveProperty('note');
  });

  it('repeat-press: the same correction pressed again over the version it was read at is answered as the order stands, and writes nothing; other lines or another note are a conflict', async () => {
    const logged: ActivityEntry[] = [];
    const d = await correctingTenant({ activity: logTo(logged) });
    const { id } = await d.given();
    const read = await d.orderV(id);
    const asked = { note: 'Gọi trước khi giao' };
    const first = await d.correct(id, read, asked);
    expect(first.statusCode).toBe(200);
    const saved = savedOrderSchema.parse(first.json());
    const delivery = await d.w.requestDoc(saved.record.request!.id);
    const again = await d.correct(id, read, asked);
    expect(again.statusCode).toBe(200);
    expect(savedOrderSchema.parse(again.json())).toMatchObject({
      v: saved.v,
      record: saved.record,
    });
    expect(await d.w.requestDoc(saved.record.request!.id)).toEqual(delivery);
    expect(logged.filter((one) => one.action === 'order.correct')).toHaveLength(1);
    expect((await d.correct(id, read, { note: 'Khác' })).statusCode).toBe(409);
    const other = { lines: [{ productId: d.w.ids.cement, quantity: 5 }] };
    expect((await d.correct(id, read, other)).statusCode).toBe(409);
  });

  it('works out again what is left to collect from the new total: all of it below what was taken, and the rest above', async () => {
    const d = await correctingTenant();
    const cashier = await d.w.t.staff('CASHIER', {
      department: { ...OFFICE_RIGHTS, 'payments.canEdit': true },
    });
    const { id, order } = await d.given();
    const paid = await cashier.call.send('POST', orderRoutes.payments(id), {
      id: newId(),
      amount: 500_000,
      day: DAY,
      method: 'transfer',
    });
    expect(paid.statusCode).toBe(200);
    const note = order.request!.id;
    expect((await d.w.requestDoc(note)).record.collect).toBe(order.total! - 500_000);

    // 4 cement and the fee: 430.000, below the 500.000 taken
    expect((await d.correct(id, await d.orderV(id))).statusCode).toBe(200);
    expect((await d.w.requestDoc(note)).record).toMatchObject({ total: 430_000, collect: 0 });

    const more = { lines: [{ productId: d.w.ids.cement, quantity: 10 }] };
    expect((await d.correct(id, await d.orderV(id), more)).statusCode).toBe(200);
    expect((await d.w.requestDoc(note)).record).toMatchObject({
      total: 950_000,
      collect: 450_000,
    });
  });

  it('is judged against the order as it stands: a stale version, a bad line, a rest, goods set aside, a part given, a delivery started or delivered, and a cancelled order are refused', async () => {
    const d = await correctingTenant();
    const { id } = await d.given();
    const version = await d.orderV(id);
    expect((await d.correct(id, 'old')).statusCode).toBe(400);
    // a quantity that is no quantity, a product the lists lack (named gone), a total too large
    expect(
      (await d.correct(id, version, { lines: [{ productId: 'ghost', quantity: 1 }] })).statusCode,
    ).toBe(400);
    const lacking = await d.correct(id, version, { lines: [{ productId: newId(), quantity: 1 }] });
    expect(lacking.statusCode).toBe(400);
    expect(lacking.json<{ details: string }>().details).toMatch(/^product-gone:/);
    const imported = await d.w.t.rootCall.send('POST', listImportRoute('products'), {
      rows: [
        { code: 'BIG-1', name: 'Lớn', unit: 'cái', price: 10 ** 12, stocked: false, extra: {} },
      ],
    });
    const big = imported.json<{ results: { record: { id: string } }[] }>().results[0].record.id;
    expect(
      (await d.correct(id, version, { lines: [{ productId: big, quantity: 100_000 }] })).statusCode,
    ).toBe(400);
    expect((await d.correct(id, version, { lines: [] })).statusCode).toBe(400);
    expect((await d.correct(id, version, undefined, d.w.viewer.call)).statusCode).toBe(403);
    // goods set aside
    await d.w.alterOrder(id, { goods: 'held' });
    // a version that moved since is a conflict whatever the order holds
    expect((await d.correct(id, version)).statusCode).toBe(409);
    expect((await d.correct(id, await d.orderV(id))).statusCode).toBe(409);
    await d.w.alterOrder(id, { goods: undefined });
    // a part given: the delivery carries a part of the order
    const part = await d.w.confirmed(await d.w.made(), d.tung, {
      lines: [{ productId: d.w.ids.cement, quantity: 4 }],
    });
    expect((await d.correct(part.record.id, await d.orderV(part.record.id))).statusCode).toBe(409);
    // delivered, then cancelled
    const sent = await d.given();
    await deliverWithPhoto(
      d.tung.call,
      sent.order.request!.id,
      (await d.w.requestDoc(sent.order.request!.id)).v,
    );
    expect((await d.correct(sent.id, await d.orderV(sent.id))).statusCode).toBe(409);
    const open = await d.w.made();
    const cancelled = await d.w.cancelled(open);
    expect((await d.correct(open.record.id, cancelled.v)).statusCode).toBe(409);
  });

  it('marks the order itself where no delivery is live, a person reads it away, and the order is then given and delivered whole, never read as a part', async () => {
    const d = await correctingTenant();
    const { id, order } = await d.given();
    const freed = await d.w.office.call.send('POST', deliveryRoutes.cancel(order.request!.id), {
      version: (await d.w.requestDoc(order.request!.id)).v,
    });
    expect(freed.statusCode).toBe(200);
    const done = await d.correct(id, await d.orderV(id));
    expect(done.statusCode).toBe(200);
    const saved = savedOrderSchema.parse(done.json());
    expect(saved.request).toBeNull();
    expect(saved.record.corrected).toEqual({ at: SOME_TIME, by: SOME_NAME });
    const read = await d.w.office.call.send('POST', orderRoutes.seen(id), { version: saved.v });
    expect(read.statusCode).toBe(200);
    expect((await d.w.storedOrder(id)).corrected).toBeUndefined();
    expect(
      (await d.w.office.call.send('POST', orderRoutes.seen(id), { version: saved.v })).statusCode,
    ).toBe(200);
    expect(
      (await d.w.office.call.send('POST', orderRoutes.seen(id), { version: 'nope' })).statusCode,
    ).toBe(400);
    expect(
      (await d.w.someone.call.send('POST', orderRoutes.seen(id), { version: saved.v })).statusCode,
    ).toBe(403);
    // given again and delivered: the order is fulfilled with its corrected lines, no part
    const sent = await d.w.office.call.send(
      'POST',
      orderRoutes.send(id),
      d.w.sendBody({ v: await d.orderV(id), record: { day: DAY } }, d.tung, {}),
    );
    expect(sent.statusCode).toBe(200);
    const request = (await d.w.storedOrder(id)).request!;
    expect((await d.w.requestDoc(request.id)).record.lines).toEqual(saved.record.lines);
    const delivered = await deliverWithPhoto(
      d.tung.call,
      request.id,
      (await d.w.requestDoc(request.id)).v,
    );
    expect(delivered.statusCode).toBe(200);
    const fulfilled = await d.w.read(DAY, id);
    expect(fulfilled.record).toMatchObject({ state: 'fulfilled', total: 430000 });
    expect(fulfilled.record.delivered).toBeUndefined();
  });

  it('keeps an order given before parts and corrected reading whole when its day is closed: the closed day cancels the delivery, the order keeps the corrected lines and is given and delivered whole', async () => {
    const d = await correctingTenant();
    const { id, order } = await d.given();
    expect((await d.correct(id, await d.orderV(id))).statusCode).toBe(200);
    const body = closeRequestFor(
      driverDay(
        (await d.w.dueOn(DAY)).map((one) => one.record),
        d.tung.employee.id,
      ),
    );
    const closed = await d.w.office.call.send(
      'POST',
      reconciliationRoutes.close(DAY, d.tung.employee.id),
      body,
    );
    expect(closed.statusCode).toBe(200);
    expect(await d.w.storedOrder(id)).toMatchObject({
      state: 'confirmed',
      request: null,
      total: 430000,
    });
    expect((await d.w.requestDoc(order.request!.id)).record.state).toBe('cancelled');
  });
});

describe('A packed order whose goods are changed goes back to be packed (repack)', () => {
  /** A tenant whose company ticked the rule or not, with one order given to the driver and pressed two steps on. */
  async function packed(repackOnCorrect: boolean) {
    const logged: ActivityEntry[] = [];
    const d = await correctingTenant({ activity: logTo(logged) });
    await putPart(d.w.t.client, d.w.t.id, 'config', {
      name: 'Shop',
      colour: '#2f7d6d',
      languages: ['vi'],
      defaultLanguage: 'vi',
      repackOnCorrect,
    });
    const { id, order } = await d.given();
    for (const status of ['accepted', 'ready']) {
      const pressed = await d.w.office.call.send('POST', orderRoutes.status(id), {
        version: await d.orderV(id),
        status,
      });
      expect(pressed.statusCode).toBe(200);
    }
    const note = order.request!.id;
    const noteBefore = (await d.w.requestDoc(note)).record;
    const corrections = () => logged.filter((one) => one.action === 'order.correct');
    return { d, id, order, note, noteBefore, corrections };
  }
  /** The order's own lines, one quantity changed. */
  const changed = (lines: { productId: string; quantity: number }[]) => ({
    lines: lines.map(({ productId, quantity }, at) => ({
      productId,
      quantity: at === 0 ? quantity + 1 : quantity,
    })),
  });

  it('takes it back to the confirmed step in one go, the waiting note keeping its driver and day and carrying the lines; the same press again moves nothing more', async () => {
    const { d, id, order, note, noteBefore, corrections } = await packed(true);
    // the step's list names nobody: a correction asks no step's right
    await putPart(d.w.t.client, d.w.t.id, 'presses', {
      'order/confirmed': { departments: [], people: [], without: [] },
    });
    const read = await d.orderV(id);
    const reply = await d.correct(id, read, changed(order.lines));
    expect(reply.statusCode).toBe(200);
    const saved = savedOrderSchema.parse(reply.json());
    expect(saved.record).not.toHaveProperty('status');
    expect(saved.record.request).toMatchObject({ id: note, day: order.request!.day });
    expect(saved.record.request).not.toHaveProperty('from');
    const delivery = (await d.w.requestDoc(note)).record;
    expect(delivery).toMatchObject({
      state: 'waiting',
      day: noteBefore.day,
      driver: noteBefore.driver,
      lines: saved.record.lines,
    });
    expect((await d.correct(id, read, changed(order.lines))).statusCode).toBe(200);
    expect(corrections()).toHaveLength(1);
    expect(corrections()[0]).toMatchObject({
      memo: { moved: [{ kind: 'order', to: 'confirmed', rule: 'repack-on-correct' }] },
    });
  });

  it('moves nothing for the note’s words alone, and nothing at all with the rule unticked', async () => {
    const on = await packed(true);
    const words = await on.d.correct(on.id, await on.d.orderV(on.id), {
      lines: on.order.lines.map(({ productId, quantity }) => ({ productId, quantity })),
      note: 'Gọi trước khi giao',
    });
    expect(savedOrderSchema.parse(words.json()).record).toMatchObject({ status: 'ready' });
    const off = await packed(false);
    const reply = await off.d.correct(off.id, await off.d.orderV(off.id), changed(off.order.lines));
    expect(savedOrderSchema.parse(reply.json()).record).toMatchObject({ status: 'ready' });
  });

  it('takes it back for another size at the same quantity, and not for the same sizes', async () => {
    const { d, id, order } = await packed(true);
    const { version } = (await d.w.t.rootCall.get(ROUTES.productSetup)).json<{ version: string }>();
    await d.w.t.rootCall.send('PUT', ROUTES.productSetup, {
      setup: {
        customFields: [
          {
            key: 'size',
            label: { vi: 'Size', en: 'Size' },
            kind: 'words',
            options: [],
            inList: false,
            pickedOnOrder: true,
          },
        ],
      },
      version,
    });
    /** The order's own lines, the first picked in a size. */
    const sized = (size: string) => ({
      lines: order.lines.map(({ productId, quantity }, at) => ({
        productId,
        quantity,
        ...(at === 0 ? { cells: [{ of: { size }, quantity }] } : {}),
      })),
    });
    const corrected = async (size: string) =>
      savedOrderSchema.parse((await d.correct(id, await d.orderV(id), sized(size))).json()).record;
    // sizes said on a line that had none: the packer has not seen them
    expect(await corrected('L')).not.toHaveProperty('status');
    for (const status of ['accepted', 'ready']) {
      await d.w.office.call.send('POST', orderRoutes.status(id), {
        version: await d.orderV(id),
        status,
      });
    }
    expect(await corrected('L')).toMatchObject({ status: 'ready' });
    expect(await corrected('XL')).not.toHaveProperty('status');
  });

  it('refuses a correction of goods set aside as before', async () => {
    const { d, id, order } = await packed(true);
    await d.w.alterOrder(id, { goods: 'held' });
    expect((await d.correct(id, await d.orderV(id), changed(order.lines))).statusCode).toBe(409);
    expect((await d.w.storedOrder(id)).status).toBe('ready');
  });
});

describe('A delivery’s day moved and read by its driver', () => {
  it('marks the waiting delivery corrected, which only its own driver reads away', async () => {
    const d = await correctingTenant();
    const { order } = await d.given();
    const id = order.request!.id;
    const version = (await d.w.requestDoc(id)).v;
    const moved = await d.w.office.call.send('POST', deliveryRoutes.day(id), {
      version,
      day: addDays(DAY, 1),
    });
    expect(moved.statusCode).toBe(200);
    const marked = await d.w.requestDoc(id);
    expect(marked.record.corrected).toEqual({
      at: SOME_TIME,
      by: SOME_NAME,
      what: { day: SOME_TIME },
    });
    // the same day again leaves it as it is
    const same = await d.w.office.call.send('POST', deliveryRoutes.day(id), {
      version: marked.v,
      day: addDays(DAY, 1),
    });
    expect(same.statusCode).toBe(200);
    expect((await d.w.requestDoc(id)).record.corrected).toEqual(marked.record.corrected);
    const current = (await d.w.requestDoc(id)).v;
    const seen = (call = d.tung.call, v = current) =>
      call.send('POST', deliveryRoutes.seen(id), { version: v });
    const other = await d.w.t.staff('DRV-X', { department: { 'deliveries.canDeliver': true } });
    expect((await seen(other.call)).statusCode).toBe(403);
    expect((await seen(d.w.office.call)).statusCode).toBe(403);
    expect((await seen(d.tung.call, 'nope')).statusCode).toBe(400);
    expect((await seen()).statusCode).toBe(200);
    expect((await d.w.requestDoc(id)).record.corrected).toBeUndefined();
    expect((await seen()).statusCode).toBe(200);
  });
});

describe('An order counted short and then corrected, where the company does not repack', () => {
  const step = (key: string, aside?: true) => ({ key, aside, word: { vi: key, en: key } });
  const LINE: Line = {
    steps: [step('found'), step('short', true), step('counted'), step('awaited', true)],
    rest: 'awaited',
    count: 'found',
  };

  it('goes back to the counting step to be counted anew, and gives as any order there', async () => {
    const d = await correctingTenant();
    await putPart(d.w.t.client, d.w.t.id, 'line', LINE);
    const draft = await d.w.made();
    const id = draft.record.id;
    const post = async (route: string, body: object) => {
      const reply = await d.w.office.call.send('POST', route, body);
      expect(reply.statusCode).toBe(200);
      return savedOrderSchema.parse(reply.json());
    };
    const confirmed = await post(orderRoutes.confirm(id), { version: draft.v });
    const found = await post(orderRoutes.status(id), { version: confirmed.v, status: 'found' });
    const short = [{ productId: d.w.ids.cement, quantity: 3 }];
    const counted = await post(orderRoutes.count(id), { version: found.v, short });
    const answered = await post(orderRoutes.short(id), { version: counted.v, answer: 'part' });
    expect(answered.record.status).toBe('counted');

    const corrected = savedOrderSchema.parse(
      (
        await d.correct(id, answered.v, {
          lines: answered.record.lines.map(({ productId, quantity }, at) => ({
            productId,
            quantity: at === 1 ? quantity + 1 : quantity,
          })),
        })
      ).json(),
    );
    expect(corrected.record.status).toBe('found');
    expect(corrected.record).not.toHaveProperty('count');
    // never counted at that step: the whole order is asked, as of any other order there
    const sent = await post(
      orderRoutes.send(id),
      d.w.sendBody({ v: corrected.v, record: { day: DAY } }, d.tung),
    );
    expect(sent.request!.record.lines.map(({ quantity }) => quantity)).toEqual(
      corrected.record.lines.map(({ quantity }) => quantity),
    );
  });
});
