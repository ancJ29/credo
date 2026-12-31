import { describe, expect, it } from 'vitest';
import {
  COPY_RIGHTS,
  copySentTo,
  partSent,
  sentInPart,
  WITHHELD_DATA,
  WITHHELD_MARK,
  withheldVersion,
} from './copy-rights';
import { copyQuerySchema, dayCopy, LIST_COPIES } from './wire';

const ULID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const root = { root: true, permissions: {} };
const seeing = { root: false, permissions: { 'products.canView': true } };
const blind = { root: false, permissions: { 'products.canView': false } };

describe('Who each kind of copy is sent to', () => {
  it('sends the customers to who holds any one of the right to see them, to see orders or to change orders, and the root', () => {
    for (const right of ['customers.canView', 'orders.canView', 'orders.canEdit'] as const) {
      expect(copySentTo('customers', { root: false, permissions: { [right]: true } })).toBe(true);
    }
    expect(copySentTo('customers', root)).toBe(true);
    for (const permissions of [
      {},
      { 'deliveries.canDeliver': true },
      { 'products.canView': true },
      { 'orders.canCreate': true },
    ]) {
      expect(copySentTo('customers', { root: false, permissions })).toBe(false);
    }
  });

  it('sends each day of orders to who holds orders.canView and the root, and to nobody for any other right', () => {
    const name = dayCopy('orders', '2026-12-22');
    expect(copySentTo(name, { root: false, permissions: { 'orders.canView': true } })).toBe(true);
    expect(copySentTo(name, root)).toBe(true);
    for (const permissions of [
      {},
      { 'orders.canEdit': true },
      { 'orders.canCreate': true },
      { 'deliveries.canView': true },
      { 'deliveries.canDeliver': true },
    ]) {
      expect(copySentTo(name, { root: false, permissions })).toBe(false);
    }
  });

  it('sends the stock to who holds products.canView and the root, and every other copy to everybody', () => {
    expect(COPY_RIGHTS).toEqual({
      stock: { rights: ['products.canView'] },
      customers: { rights: ['customers.canView', 'orders.canView', 'orders.canEdit'] },
      orders: { rights: ['orders.canView'] },
      deliveries: { rights: ['deliveries.canView', 'orders.canView'], part: true },
      'closed-days': { rights: ['deliveries.canView'], part: true },
    });
    expect(copySentTo('stock', seeing)).toBe(true);
    expect(copySentTo('stock', root)).toBe(true);
    expect(copySentTo('stock', blind)).toBe(false);
    for (const name of LIST_COPIES.filter((one) => one !== 'stock' && one !== 'customers')) {
      expect(copySentTo(name, blind)).toBe(true);
    }
  });

  it('sends each day of notes whole to who holds the right to see notes or to see orders, and the root, and in part to anybody else', () => {
    const name = dayCopy('deliveries', '2026-12-22');
    for (const right of ['deliveries.canView', 'orders.canView'] as const) {
      expect(copySentTo(name, { root: false, permissions: { [right]: true } })).toBe(true);
    }
    expect(copySentTo(name, root)).toBe(true);
    for (const permissions of [
      {},
      { 'deliveries.canDeliver': true },
      { 'deliveries.canEdit': true },
      { 'orders.canEdit': true },
    ]) {
      expect(copySentTo(name, { root: false, permissions })).toBe(false);
    }
    expect(sentInPart(name)).toBe(true);
    expect(sentInPart('deliveries')).toBe(true);
    expect(sentInPart(dayCopy('orders', '2026-12-22'))).toBe(false);
  });

  it('sends a part of a day of notes: the person’s own of any state, no numbering, others waiting only where another’s note waits', () => {
    const name = dayCopy('deliveries', '2026-12-22');
    const note = (driver: string, state: string) => ({ record: { driver: { id: driver }, state } });
    const mine = [note('me', 'waiting'), note('me', 'delivered'), note('me', 'cancelled')];
    const settled = [note('you', 'delivered'), note('you', 'cancelled')];
    const numbering = { deliveries: 9 };
    const me = { person: 'me' };
    expect(partSent(name, { numbering, records: [...mine, ...settled] }, me)).toEqual({
      records: mine,
    });
    const waiting = { numbering, records: [...mine, note('you', 'waiting')] };
    const part = partSent(name, waiting, me);
    expect(part).toEqual({ records: mine, othersWait: true });
    // the same list gives the same part, and a part cut again is that part
    expect(partSent(name, waiting, me)).toEqual(part);
    expect(partSent(name, part, me)).toEqual(part);
    // a person with no record of their own holds none of them
    expect(partSent(name, waiting, {})).toEqual({ records: [], othersWait: true });
    expect(partSent('customers', waiting, me)).toEqual(WITHHELD_DATA);
  });

  it('sends each day of closed days whole to who holds the right to see notes, and to anybody else the one that names them', () => {
    const name = dayCopy('closed-days', '2026-12-22');
    expect(copySentTo(name, { root: false, permissions: { 'deliveries.canView': true } })).toBe(
      true,
    );
    expect(copySentTo(name, root)).toBe(true);
    for (const permissions of [
      {},
      { 'orders.canView': true },
      { 'deliveries.canDeliver': true },
      { 'deliveries.canEdit': true },
    ]) {
      expect(copySentTo(name, { root: false, permissions })).toBe(false);
    }
    expect(sentInPart(name)).toBe(true);
    const closed = (driver: string) => ({ record: { driver: { id: driver } } });
    expect(partSent(name, { records: [closed('me'), closed('you')] }, { person: 'me' })).toEqual({
      records: [closed('me')],
    });
  });

  it('marks the version of a copy read as empty, leaves a list no write has made, and the mark is a version the wire reads', () => {
    expect(withheldVersion(ULID)).toBe(`${ULID}.${WITHHELD_MARK}`);
    expect(withheldVersion('')).toBe('');
    for (const version of [`${ULID}.w`, `${ULID}.c.w`, `${ULID}.n.w`, `${ULID}.n`]) {
      expect(copyQuerySchema.safeParse({ version }).success).toBe(true);
    }
    expect(copyQuerySchema.safeParse({ version: `${ULID}.w.n` }).success).toBe(false);
    expect(WITHHELD_DATA).toEqual({ records: [] });
  });
});
