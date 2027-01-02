import {
  deliveryRoutes,
  flowOfLine,
  type Line,
  orderRoutes,
  ROUTES,
  savedOrderSchema,
  STARTING_SHOWN,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const look = (vi: string) => ({ word: { vi, en: vi } });
/** A made-up company's line, unlike any kind's entry, so that no code can lean on an entry's step keys or places: six
 * steps, keys as the owner's page makes them or free ones, the count at its second path step, the rest waiting beside
 * the path after the count. */
const BAKERY: Line = {
  confirmed: { ...look('Nhận đơn'), act: { vi: 'Nhận', en: 'Take' } },
  steps: [
    { key: 'step-0a1b2c3d', ...look('Đang nướng'), act: { vi: 'Vào lò', en: 'Bake' } },
    { key: 'weigh', ...look('Chờ cân'), act: { vi: 'Ra lò', en: 'Out' } },
    { key: 'lacking', aside: true, ...look('Thiếu bánh') },
    { key: 'boxed', ...look('Đã đóng hộp'), act: { vi: 'Đóng hộp', en: 'Box' } },
    { key: 'hold-back', aside: true, ...look('Chờ mẻ sau') },
    { key: 'dock', ...look('Ở quầy giao'), act: { vi: 'Ra quầy', en: 'To dock' } },
  ],
  giveFrom: 'dock',
  rest: 'hold-back',
  count: 'weigh',
};
const OVEN = 'step-0a1b2c3d';

async function bakery(line: Line = BAKERY) {
  const w = await ordersTenant(cs);
  // the owner is shown the section, and saves the line through their own route, as the settings page does
  await putPart(w.t.client, w.t.id, 'settings-shown', { ...STARTING_SHOWN, flow: true });
  const saved = await w.t.rootCall.send('PUT', ROUTES.flowSetup, { line, version: null });
  expect(saved.statusCode).toBe(200);
  const call = w.office.call;
  const move = (id: string, version: string, status: string) =>
    call.send('POST', orderRoutes.status(id), { version, status });
  const count = (id: string, version: string, short: object[]) =>
    call.send('POST', orderRoutes.count(id), { version, short });
  const answer = (id: string, version: string, choice: string) =>
    call.send('POST', orderRoutes.short(id), { version, answer: choice });
  const ok = (reply: { statusCode: number; json: () => unknown }) => {
    expect(reply.statusCode).toBe(200);
    return savedOrderSchema.parse(reply.json());
  };
  const confirmedOrder = async () => {
    const draft = await w.made();
    const id = draft.record.id;
    const confirmed = ok(await call.send('POST', orderRoutes.confirm(id), { version: draft.v }));
    return { id, v: confirmed.v, record: confirmed.record };
  };
  const cement = (quantity: number) => ({ productId: w.ids.cement, quantity });
  return { w, call, move, count, answer, ok, confirmedOrder, cement };
}

describe('a company’s own keys, six steps and the count at the second', () => {
  it('the config its line makes names the three steps by place, not by key', () => {
    expect(flowOfLine(BAKERY).kinds['order'].count).toEqual({
      at: 'weigh',
      short: 'lacking',
      next: 'boxed',
    });
  });

  it('walks the whole path: moves by the line alone, the count in place of the hand, the give from one step', async () => {
    const s = await bakery();
    const o = await s.confirmedOrder();
    expect(o.record.status).toBeUndefined();
    // a step skipped is no way of the line
    const skipped = await s.move(o.id, o.v, 'weigh');
    expect(skipped.statusCode).toBe(409);
    expect(skipped.json()).toMatchObject({ details: 'flow:no-move' });
    // a key no step has
    expect((await s.move(o.id, o.v, 'found')).statusCode).toBe(409);
    expect((await s.move(o.id, o.v, 'prepared')).statusCode).toBe(409);
    // no count before the counting step
    expect((await s.count(o.id, o.v, [])).statusCode).toBe(409);
    const baked = s.ok(await s.move(o.id, o.v, OVEN));
    expect(baked.record.status).toBe(OVEN);
    expect((await s.count(o.id, baked.v, [])).statusCode).toBe(409);
    const out = s.ok(await s.move(o.id, baked.v, 'weigh'));
    expect(out.record.status).toBe('weigh');
    // at the counting step the hand's ways on and aside are the count's
    for (const to of ['boxed', 'lacking']) {
      const refused = await s.move(o.id, out.v, to);
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ details: 'flow:count-first' });
    }
    // the way back is still the hand's
    const back = s.ok(await s.move(o.id, out.v, OVEN));
    const again = s.ok(await s.move(o.id, back.v, 'weigh'));
    // a give from a step that is not the one the line names
    const early = await s.call.send(
      'POST',
      orderRoutes.send(o.id),
      s.w.sendBody({ v: again.v, record: { day: DAY } }),
    );
    expect(early.statusCode).toBe(409);
    // counted short: the side step right after, by its place
    const short = s.ok(await s.count(o.id, again.v, [s.cement(4)]));
    expect(short.record).toMatchObject({ status: 'lacking', count: { short: [s.cement(4)] } });
    // from the shortage's step the hand goes neither on nor back to the count
    for (const to of ['boxed', 'weigh']) {
      expect((await s.move(o.id, short.v, to)).json()).toMatchObject({
        details: 'flow:count-first',
      });
    }
    // waiting for all: where the line says the rest goes
    const waits = s.ok(await s.answer(o.id, short.v, 'wait'));
    expect(waits.record.status).toBe('hold-back');
    // back to the count by hand, counted anew, all there: the path's next step
    const boxedBack = s.ok(await s.move(o.id, waits.v, 'boxed'));
    const recount = s.ok(await s.move(o.id, boxedBack.v, 'weigh'));
    expect(recount.record.count).toBeUndefined();
    const all = s.ok(await s.count(o.id, recount.v, []));
    expect(all.record).toMatchObject({ status: 'boxed', count: { short: [] } });
    const docked = s.ok(await s.move(o.id, all.v, 'dock'));
    const given = s.ok(
      await s.call.send(
        'POST',
        orderRoutes.send(o.id),
        s.w.sendBody({ v: docked.v, record: { day: DAY } }),
      ),
    );
    expect(given.request!.record.state).toBe('waiting');
    expect(given.record.request!.from).toBe('dock');
    // the note has no step "left" on this line: no move of it is a way
    const note = given.request!;
    const moved = await s.call.send('POST', deliveryRoutes.status(note.record.id), {
      version: note.v,
      status: 'left',
    });
    expect(moved.statusCode).toBe(409);
  });

  it('the same company with the tick off: no count, every move by hand as before', async () => {
    const { count: _off, ...plain } = BAKERY;
    const s = await bakery(plain);
    const o = await s.confirmedOrder();
    const baked = s.ok(await s.move(o.id, o.v, OVEN));
    const out = s.ok(await s.move(o.id, baked.v, 'weigh'));
    expect((await s.count(o.id, out.v, [])).statusCode).toBe(409);
    const aside = s.ok(await s.move(o.id, out.v, 'lacking'));
    expect(aside.record.status).toBe('lacking');
    expect(aside.record.count).toBeUndefined();
    const boxed = s.ok(await s.move(o.id, aside.v, 'boxed'));
    expect(boxed.record.status).toBe('boxed');
  });

  it('the tick moved to another step moves the behaviour with it, and a line that cannot count is refused', async () => {
    const line: Line = {
      steps: [
        { key: 'a', ...look('A') },
        { key: 'a-less', aside: true, ...look('A thiếu') },
        { key: 'b', ...look('B') },
        { key: 'b-less', aside: true, ...look('B thiếu') },
        { key: 'c', ...look('C') },
      ],
      count: 'b',
    };
    const s = await bakery(line);
    const o = await s.confirmedOrder();
    const a = s.ok(await s.move(o.id, o.v, 'a'));
    // at "a" nothing is counted: the hand moves on
    const b = s.ok(await s.move(o.id, a.v, 'b'));
    expect((await s.move(o.id, b.v, 'c')).json()).toMatchObject({ details: 'flow:count-first' });
    const c = s.ok(await s.count(o.id, b.v, []));
    expect(c.record.status).toBe('c');
    // the owner moves the tick to "a": read the version, save over it
    const held = (await s.w.t.rootCall.get(ROUTES.flowSetup)).json<{ version: string }>();
    const resaved = await s.w.t.rootCall.send('PUT', ROUTES.flowSetup, {
      line: { ...line, count: 'a' },
      version: held.version,
    });
    expect(resaved.statusCode).toBe(200);
    const o2 = await s.confirmedOrder();
    const a2 = s.ok(await s.move(o2.id, o2.v, 'a'));
    expect((await s.move(o2.id, a2.v, 'b')).json()).toMatchObject({ details: 'flow:count-first' });
    const b2 = s.ok(await s.count(o2.id, a2.v, []));
    expect(b2.record.status).toBe('b');
    // from "b" the hand moves on now
    expect(s.ok(await s.move(o2.id, b2.v, 'c')).record.status).toBe('c');
    // a count at a step with no side step after it: refused, the last good line stays
    const now = (await s.w.t.rootCall.get(ROUTES.flowSetup)).json<{ version: string }>();
    const bad = await s.w.t.rootCall.send('PUT', ROUTES.flowSetup, {
      line: { ...line, count: 'c' },
      version: now.version,
    });
    expect(bad.statusCode).toBe(400);
  });
});
