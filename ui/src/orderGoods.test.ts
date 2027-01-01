import type { Order, OrderLine } from '@credo/shared';
import i18next from 'i18next';
import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from './i18n';
import { orderGoods } from './orderGoods';

const i18n = i18next.createInstance();
await i18n.init({
  lng: 'vi',
  resources: { vi: { translation: DICTIONARIES.vi } },
  interpolation: { escapeValue: false },
});
const t = i18n.t;

const TODAY = '2026-12-31';

const line = (productId: string, name: string, quantity: number, unit = 'cái'): OrderLine => ({
  productId,
  code: productId,
  name,
  unit,
  quantity,
});

const order = (more: Partial<Order> = {}) =>
  ({ state: 'confirmed', lines: [line('a', 'Áo', 10)], ...more }) as Order;

const goods = (more: Partial<Order> = {}) => orderGoods(t, order(more), TODAY, 'vi');

describe('orderGoods', () => {
  it('adds the pieces a unit, in the units’ first order, grouped as the language writes', () => {
    const lines = [line('a', 'Áo', 1000), line('b', 'Tất', 20, 'đôi'), line('c', 'Quần', 250)];
    expect(goods({ lines }).pieces).toBe('1.250 cái, 20 đôi');
  });

  it('names two products, each once, and says how many more', () => {
    const lines = [
      line('a', 'Áo', 1),
      line('a', 'Áo', 2),
      line('b', 'Quần', 3),
      line('c', 'Tất', 1),
      line('d', 'Mũ', 1),
    ];
    expect(goods({ lines }).products).toBe('Áo, Quần và 2 mẫu khác');
    expect(goods({ lines: lines.slice(0, 3) }).products).toBe('Áo, Quần');
  });

  it('says an order with no product has none typed, and no pieces', () => {
    expect(goods({ lines: [] })).toMatchObject({
      products: 'Không nhập sản phẩm',
      pieces: undefined,
    });
  });

  it('says the delivery day: today, tomorrow, another by its date, or none yet', () => {
    expect(goods({ deliverOn: TODAY }).day).toBe('Giao hôm nay');
    expect(goods({ deliverOn: '2027-01-01' }).day).toBe('Giao ngày mai');
    expect(goods({ deliverOn: '2027-01-04' }).day).toBe('Giao 04/01/2027');
    expect(goods().day).toBe('Chưa hẹn ngày giao');
  });

  it('says no day once the order is delivered or cancelled', () => {
    expect(goods({ state: 'fulfilled', deliverOn: TODAY }).day).toBeUndefined();
    expect(goods({ state: 'cancelled', deliverOn: TODAY }).day).toBeUndefined();
  });

  it('says why the last note was cancelled, only while the order waits and a reason was given', () => {
    const dropped = { number: 'GH-261231-009', reason: 'Khách vắng', day: TODAY };
    expect(goods({ dropped })).toMatchObject({
      dropped: 'Phiếu giao GH-261231-009 đã bị hủy: Khách vắng.',
      day: 'Giao hôm nay',
    });
    expect(goods({ dropped: { number: 'GH-261231-009' } }).dropped).toBeUndefined();
    expect(goods({ dropped, state: 'cancelled' }).dropped).toBeUndefined();
    expect(goods().dropped).toBeUndefined();
  });
});
