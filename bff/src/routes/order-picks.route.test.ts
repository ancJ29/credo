import {
  type CustomField,
  orderRoutes,
  restOf,
  ROUTES,
  type SaveOrderRequest,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, deliverWithPhoto, ordersTenant } from '../../tests/orders';

/** A line's cells, picked by the products' own fields ticked "picked on orders": what the server stores and refuses. */

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const size = (pickedOnOrder?: true, medium = 'M'): CustomField => ({
  key: 'size',
  label: { vi: 'Size', en: 'Size' },
  kind: 'choices',
  options: [
    { value: 'M', label: { vi: medium, en: medium } },
    { value: 'L', label: { vi: 'L', en: 'L' } },
  ],
  inList: false,
  ...(pickedOnOrder ? { pickedOnOrder } : {}),
});
const cell = (value: string, quantity: number) => ({ of: { size: value }, quantity });
const cells = [cell('M', 1), cell('L', 2)];

async function picking() {
  const w = await ordersTenant(cs);
  const fields = async (field: CustomField) => {
    const { version } = (await w.t.rootCall.get(ROUTES.productSetup)).json<{ version: string }>();
    const reply = await w.t.rootCall.send('PUT', ROUTES.productSetup, {
      setup: { customFields: [field] },
      version,
    });
    expect(reply.statusCode).toBe(200);
  };
  const lines = (asked: SaveOrderRequest['lines'][number]['cells'], quantity = 3) => ({
    lines: [{ productId: w.ids.cement, quantity, ...(asked ? { cells: asked } : {}) }],
  });
  const correct = (id: string, version: string, body: object) =>
    w.office.call.send('PUT', orderRoutes.correct(id), { version, ...body });
  return { w, fields, lines, correct };
}

describe('a line picked by size', () => {
  it('is stored with the words of the settings, kept by a save again and a correction, the price by the whole quantity', async () => {
    const d = await picking();
    await d.fields(size(true));
    const made = await d.w.made(d.lines(cells));
    const picks = {
      fields: [
        {
          key: 'size',
          label: { vi: 'Size', en: 'Size' },
          names: { M: { vi: 'M', en: 'M' }, L: { vi: 'L', en: 'L' } },
        },
      ],
      cells,
    };
    expect(made.record.lines[0]).toMatchObject({ quantity: 3, amount: 285_000, picks });

    // the option renamed and the tick taken off since: the order's words stay, on a save and on a correction
    await d.fields(size(undefined, 'Vừa'));
    const id = made.record.id;
    const saved = d.w.orderDoc(
      await d.w.office.call.send('PUT', orderRoutes.one(id), {
        ...d.w.resaveBody(d.lines(cells)),
        version: made.v,
      }),
    );
    expect(saved.record.lines[0].picks).toEqual(picks);
    const sent = await d.w.confirmed(saved);
    const delivery = (await d.w.requestDoc(sent.record.request!.id)).record;
    expect(delivery.lines[0].picks).toEqual(picks);
    const other = [cell('M', 3)];
    const corrected = d.w.orderDoc(await d.correct(id, sent.v, d.lines(other)));
    expect(corrected.record.lines[0].picks).toEqual({
      fields: [{ ...picks.fields[0], names: { M: { vi: 'M', en: 'M' } } }],
      cells: other,
    });
    expect((await d.w.requestDoc(delivery.id)).record.lines).toEqual(corrected.record.lines);
    // the same press again is answered as the order stands; the same quantity with other cells is not it
    expect((await d.correct(id, sent.v, d.lines(other))).statusCode).toBe(200);
    expect((await d.correct(id, sent.v, d.lines(cells))).statusCode).toBe(409);
  });

  it('is delivered in parts by size, each within what is left, and cancelling the rest keeps the sizes delivered', async () => {
    const d = await picking();
    await d.fields(size(true));
    const made = await d.w.made(d.lines(cells));
    const id = made.record.id;
    const part = (quantity: number, asked: typeof cells) => ({
      lines: [{ productId: d.w.ids.cement, quantity, cells: asked }],
    });
    // more than a size's figure is refused
    expect((await d.w.give(made, part(2, [cell('M', 2)]))).statusCode).toBe(400);
    const driver = await d.w.t.staff('DRV-P', { department: { 'deliveries.canDeliver': true } });
    const read = await d.w.read(DAY, id);
    const sent = d.w.orderDoc(
      await d.w.office.call.send(
        'POST',
        orderRoutes.send(id),
        d.w.sendBody(read, driver, part(1, [cell('L', 1)])),
      ),
    );
    const note = (await d.w.requestDoc(sent.record.request!.id)).record;
    expect(note.lines[0]).toMatchObject({ quantity: 1, picks: { cells: [cell('L', 1)] } });
    expect(sent.record.request!.part).toEqual([{ productId: d.w.ids.cement, quantity: 1 }]);
    const marked = await deliverWithPhoto(driver.call, note.id, (await d.w.requestDoc(note.id)).v);
    expect(marked.statusCode).toBe(200);
    const after = await d.w.read(DAY, id);
    expect(restOf(after.record)[0].picks?.cells).toEqual([cell('M', 1), cell('L', 1)]);
    const cancelled = await d.w.cancelled(after);
    expect(cancelled.record.lines[0]).toMatchObject({
      quantity: 1,
      picks: { cells: [cell('L', 1)] },
    });
  });

  it('reaches a person who is sent no price, with no price or amount', async () => {
    const d = await picking();
    await d.fields(size(true));
    const made = await d.w.made(d.lines(cells));
    const packer = await d.w.t.staff('PACKER', { own: { 'orders.canView': true } });
    const [line] = (await d.w.read(DAY, made.record.id, packer.call)).record.lines;
    expect(line).not.toHaveProperty('price');
    expect(line).not.toHaveProperty('amount');
    expect(line.picks?.cells).toEqual(cells);
  });

  it('is one order when the add is pressed again, and another with other cells is a conflict', async () => {
    const d = await picking();
    await d.fields(size(true));
    const body = d.w.body(d.lines(cells));
    const add = (over: object = {}) =>
      d.w.office.call.send('POST', ROUTES.orders, { ...body, ...over });
    expect((await add()).statusCode).toBe(201);
    expect((await add()).statusCode).toBe(201);
    expect((await add(d.lines([cell('M', 3)]))).statusCode).toBe(409);
    expect(await d.w.shownOn(DAY)).toHaveLength(1);
  });

  it('is refused where the field is not ticked and the order never held it, and where the cells do not add up', async () => {
    const d = await picking();
    await d.fields(size());
    const add = (over: object) => d.w.office.call.send('POST', ROUTES.orders, d.w.body(over));
    const refused = await add(d.lines(cells));
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toMatchObject({ details: 'cells by fields picked on orders' });
    expect((await add(d.lines(cells, 4))).statusCode).toBe(400);
    const made = await d.w.made(d.lines(undefined));
    expect(made.record.lines[0]).not.toHaveProperty('picks');
    const sent = await d.w.confirmed(made);
    const reply = await d.correct(made.record.id, sent.v, d.lines(cells));
    expect(reply.statusCode).toBe(400);
    expect(reply.json()).toMatchObject({ details: 'cells by fields picked on orders' });
  });
});
