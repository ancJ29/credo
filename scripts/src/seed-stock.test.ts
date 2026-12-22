import { newId } from '@credo/bff/ids';
import { startingConfig } from '@credo/shared';
import { DEMO_KINDS } from '@credo/shared/demo-kinds';
import { describe, expect, it } from 'vitest';
import { app, run } from './seed-support';

const HARDWARE = DEMO_KINDS.find((kind) => kind.key === 'hardware')!;
const KIND = ['--kind', 'hardware'];
const BOTH = [...KIND, '--areas', 'products,stock'];
const STOCK = [...KIND, '--areas', 'stock'];
const received = (calls: string[]) => calls.filter((call) => call.endsWith('/stock/received'));

describe('seed: the stock area', () => {
  it('records the first goods received of each stocked product once, in thousandths, after the products, and not of the delivery fee', async () => {
    const state = app();
    const { status, out } = await run(state, {}, BOTH);
    expect(status).toBe(0);
    expect(out.at(-1)).toBe('stock: 10 recorded, 0 already there');
    expect(out).toContain('recorded 200 cây of SP-001 Ống nhựa PVC phi 21 as received');
    expect(state.stock).toHaveLength(10);
    expect(state.products.filter((one) => one.stocked)).toHaveLength(10);
    for (const one of state.stock) {
      const product = state.products.find((item) => item.id === one.id)!;
      expect(one.hand, product.code).toBe(HARDWARE.products.start[product.code] * 1000);
      expect(one.held).toBe(0);
    }
    expect(state.stock.map((one) => one.id)).not.toContain(
      state.products.find((one) => one.code === 'DV-001')!.id,
    );
    expect(
      JSON.parse(state.bodies[state.calls.findIndex((call) => call.endsWith('/received'))]),
    ).toEqual({ received: 200_000, version: '' });
    // the products first, then the stock
    expect(state.calls.indexOf('GET /api/copies/stock')).toBeGreaterThan(
      state.calls.lastIndexOf('POST /api/products'),
    );
    expect(state.calls.filter((call) => call === 'POST /api/staff-setup')).toEqual([]);
  });

  it('stock-steps#4: a company whose Tồn kho is off says so and records nothing, the products area before it still adding, and --check says the same', async () => {
    const off = { config: { ...startingConfig('Acme'), stock: false } };
    const state = app(off);
    const { status, out } = await run(state, {}, BOTH);
    expect(status).toBe(0);
    expect(out).toContain(
      'stock: the company keeps no stock (Cài đặt › Tồn kho is off); nothing recorded',
    );
    expect(state.products).toHaveLength(HARDWARE.products.records.length);
    expect(state.stock).toEqual([]);
    expect(received(state.calls)).toEqual([]);
    expect(state.calls).not.toContain('GET /api/copies/stock');
    const checked = app(off);
    const again = await run(checked, {}, [...BOTH, '--check']);
    expect(again.out).toContain(
      'stock: the company keeps no stock (Cài đặt › Tồn kho is off); nothing recorded',
    );
    expect(checked.stock).toEqual([]);
    expect(checked.calls).not.toContain('GET /api/copies/stock');
  });

  it('a second run records nothing and says so', async () => {
    const state = app();
    await run(state, {}, BOTH);
    const before = received(state.calls).length;
    const again = await run(state, {}, STOCK);
    expect(again.out.at(-1)).toBe('nothing to record: 10 products hold figures');
    expect(received(state.calls)).toHaveLength(before);
    expect(state.stock).toHaveLength(10);
  });

  it('leaves a product that holds figures as it is, and records the others', async () => {
    const state = app();
    await run(state, {}, [...KIND, '--areas', 'products']);
    const first = state.products.find((one) => one.code === 'SP-001')!;
    state.stock.push({ id: first.id, hand: 7_000, held: 2_000 });
    const { out } = await run(state, {}, STOCK);
    expect(out.at(-1)).toBe('stock: 9 recorded, 1 already there');
    expect(state.stock.find((one) => one.id === first.id)).toMatchObject({
      hand: 7_000,
      held: 2_000,
    });
    expect(received(state.calls)).toHaveLength(9);
  });

  it('skips a product whose stock is not kept and one the company lacks, and says each', async () => {
    const state = app({
      products: [
        { id: newId(), code: 'sp-001', name: 'Ống', unit: 'cây', stocked: false, extra: {} },
        { id: newId(), code: 'SP-002', name: 'Co', unit: 'cái', stocked: true, extra: {} },
      ],
    });
    const { status, out } = await run(state, {}, STOCK);
    expect(status).toBe(0);
    expect(out).toContain('SP-001 skipped: its stock is not kept');
    expect(out).toContain('SP-003 skipped: the company does not hold it');
    expect(out.at(-1)).toBe('stock: 1 recorded, 0 already there, 9 skipped');
    expect(state.stock).toHaveLength(1);
    const none = app();
    const empty = await run(none, {}, STOCK);
    expect(empty.out.at(-1)).toBe('nothing to record: 0 products hold figures, 10 skipped');
    expect(received(none.calls)).toEqual([]);
  });

  it('a company holding figures of a product the kind does not name, or of none it holds, gets no starting stock, and --check says the same', async () => {
    const state = app();
    await run(state, {}, [...KIND, '--areas', 'products']);
    state.stock.push({ id: newId(), hand: 3_000, held: 0 });
    const before = received(state.calls).length;
    const { status, out } = await run(state, {}, STOCK);
    expect(status).toBe(0);
    expect(out).toContain("stock: the company keeps its own, so none of the kind's are added");
    expect(received(state.calls)).toHaveLength(before);
    const checked = await run(state, {}, [...STOCK, '--check']);
    expect(checked.out).toContain(
      "stock: the company keeps its own, so none of the kind's are added",
    );
    expect(checked.out.some((line) => line.startsWith('would record '))).toBe(false);

    const real = app({
      products: [
        { id: 'p-own', code: 'REAL-1', name: 'Real', unit: 'cái', stocked: true, extra: {} },
      ],
      stock: [{ id: 'p-own', hand: 1_000, held: 0 }],
    });
    const second = await run(real, {}, STOCK);
    expect(second.out).toContain(
      "stock: the company keeps its own, so none of the kind's are added",
    );
    expect(received(real.calls)).toEqual([]);
  });

  it('a kind that starts no stock says so and reads nothing of it', async () => {
    const state = app();
    const { status, out } = await run(state, {}, ['--kind', 'cloth', '--areas', 'stock']);
    expect(status).toBe(0);
    expect(out.at(-1)).toBe('stock: this kind starts with no stock');
    expect(state.calls).toEqual([
      'POST /api/auth/sign-in',
      'GET /api/config',
      'POST /api/auth/sign-out',
    ]);
  });

  it('a 409 on a record is read as already holding figures, and the run goes on', async () => {
    const state = app();
    await run(state, {}, [...KIND, '--areas', 'products']);
    const first = state.products.find((one) => one.code === 'SP-001')!;
    state.refuse[`POST /api/products/${first.id}/stock/received`] = {
      status: 409,
      body: { error: 'Conflict' },
    };
    const { status, out } = await run(state, {}, STOCK);
    expect(status).toBe(0);
    expect(out).toContain('SP-001 already holds figures; left as they are');
    expect(out.at(-1)).toBe('stock: 9 recorded, 1 already there');
  });

  it('--check says what it would record and writes nothing', async () => {
    const state = app();
    await run(state, {}, [...KIND, '--areas', 'products']);
    const { status, out } = await run(state, {}, [...STOCK, '--check']);
    expect(status).toBe(0);
    expect(out).toContain('would record 200 cây of SP-001 Ống nhựa PVC phi 21 as received');
    expect(out).toContain('stock: 10 would be recorded, 0 already there');
    expect(received(state.calls)).toEqual([]);
    expect(state.stock).toEqual([]);
    // a check of a new company with the products area ahead says "would record", as the run then does; with no products area ahead the company lacks them
    const fresh = await run(app(), {}, [...BOTH, '--check']);
    expect(fresh.out).toContain('would record 200 cây of SP-001 Ống nhựa PVC phi 21 as received');
    expect(fresh.out.some((line) => line.includes('skipped'))).toBe(false);
    expect(fresh.out).toContain('stock: 10 would be recorded, 0 already there');
    const lacking = await run(app(), {}, [...STOCK, '--check']);
    expect(lacking.out).toContain('SP-001 skipped: the company does not hold it');
    const done = app();
    await run(done, {}, BOTH);
    const held = await run(done, {}, [...STOCK, '--check']);
    expect(held.out.some((line) => line.startsWith('would record'))).toBe(false);
  });

  it('a refusal midway says how many were recorded, an unreadable answer is a refusal, and the session is signed out', async () => {
    const state = app();
    await run(state, {}, [...KIND, '--areas', 'products']);
    const third = state.products.find((one) => one.code === 'SP-003')!;
    state.refuse[`POST /api/products/${third.id}/stock/received`] = {
      status: 403,
      body: { error: 'Forbidden' },
    };
    const a = await run(state, {}, STOCK);
    expect(a.status).toBe(1);
    expect(a.err).toEqual([
      `POST /api/products/${third.id}/stock/received was refused with 403: Forbidden`,
      'stopped after adding 2 stocks',
    ]);
    expect(state.calls.at(-1)).toBe('POST /api/auth/sign-out');

    const unread = app({ refuse: { 'GET /api/copies/stock': { status: 200, body: {} } } });
    await run(unread, {}, [...KIND, '--areas', 'products']);
    expect((await run(unread, {}, STOCK)).err).toEqual([
      "the app's answer for the stock list could not be read",
    ]);
    const wrong = app();
    await run(wrong, {}, [...KIND, '--areas', 'products']);
    const one = wrong.products[0];
    wrong.refuse[`POST /api/products/${one.id}/stock/received`] = { status: 200, body: {} };
    expect((await run(wrong, {}, STOCK)).err[0]).toBe(
      "the app's answer for the first goods received of SP-001 could not be read",
    );
  });
});
