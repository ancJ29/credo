import { describe, expect, it } from 'vitest';
import {
  cancelPaymentRequestSchema,
  leftOf,
  mayTakePayment,
  ORDER_BEHIND_DAYS,
  overOf,
  paidOf,
  PAYMENTS_MAX,
  type Order,
  type Payment,
  paymentProblem,
  paymentRequestSchema,
  paymentSchema,
  PAYMENT_STATES,
  paymentShown,
  paymentStateOf,
  paymentStateShown,
  withPayment,
  withPaymentCancelled,
} from './orders';
import { orderActOf } from './order-history';
import { closePaymentOf, withClosePayments } from './reconciliations';
import { orderRoutes } from './wire';

const ID = '01JABCDEFGHJKMNPQRSTVWXYZ0';
const OTHER = '01JABCDEFGHJKMNPQRSTVWXYZ1';
const BY = { id: null, code: null, name: 'root' };

const payment = (patch: Partial<Payment> = {}): Payment => ({
  id: ID,
  amount: 500_000,
  day: '2026-12-20',
  method: 'transfer',
  by: BY,
  at: 1,
  ...patch,
});

describe('An order’s payments', () => {
  it('works the state out from the payments not cancelled: none is unpaid, less than the total part paid, the total or more paid', () => {
    const order = { total: 1_000_000 };
    expect(paymentStateOf(order)).toBe('unpaid');
    expect(paymentStateOf({ ...order, payments: [] })).toBe('unpaid');
    expect(paymentStateOf({ ...order, payments: [payment()] })).toBe('partial');
    expect(paymentStateOf({ ...order, payments: [payment(), payment({ id: OTHER })] })).toBe(
      'paid',
    );
    expect(paymentStateOf({ ...order, payments: [payment({ amount: 1_200_000 })] })).toBe('paid');
    expect(
      paymentStateOf({
        ...order,
        payments: [payment({ cancelled: { at: 2, by: BY } })],
      }),
    ).toBe('unpaid');
  });

  it('adds up what was taken, what is left and what was taken over, none below 0', () => {
    const held = {
      total: 1_000_000,
      payments: [payment(), payment({ id: OTHER, amount: 200_000, cancelled: { at: 2, by: BY } })],
    };
    expect(paidOf(held)).toBe(500_000);
    expect(leftOf(held)).toBe(500_000);
    expect(overOf(held)).toBe(0);
    const over = { total: 1_000_000, payments: [payment({ amount: 1_200_000 })] };
    expect(leftOf(over)).toBe(0);
    expect(overOf(over)).toBe(200_000);
    expect(paidOf({})).toBe(0);
    expect(leftOf({ total: 5 })).toBe(5);
  });

  it('shows the state on a confirmed or fulfilled order, or any holding a payment; takes a payment on the first two only', () => {
    expect(paymentShown({ state: 'confirmed', total: 5 })).toBe(true);
    expect(paymentShown({ state: 'fulfilled', total: 5 })).toBe(true);
    expect(paymentShown({ state: 'draft', total: 5 })).toBe(false);
    expect(paymentShown({ state: 'cancelled', total: 5 })).toBe(false);
    expect(paymentShown({ state: 'cancelled', total: 5, payments: [payment()] })).toBe(true);
    expect(mayTakePayment({ state: 'confirmed', total: 5 })).toBe(true);
    expect(mayTakePayment({ state: 'fulfilled', total: 5 })).toBe(true);
    expect(mayTakePayment({ state: 'draft', total: 5 })).toBe(false);
    expect(mayTakePayment({ state: 'cancelled', total: 5 })).toBe(false);
  });

  it('reads the state an order was sent in place of its sums: shown and told by `paid`, and the sums where it holds them', () => {
    for (const paid of PAYMENT_STATES) {
      expect(paymentStateShown({ state: 'draft', paid })).toBe(true);
      expect(paymentStateOf({ paid })).toBe(paid);
    }
    expect(paymentStateShown({ state: 'draft' })).toBe(false);
    expect(paymentStateShown({ state: 'confirmed', total: 5 })).toBe(true);
    expect(paymentStateOf({ total: 5, payments: [payment()] })).toBe('paid');
    expect(paymentStateOf({ payments: [payment()] })).toBe('paid');
  });

  it('shows no state and takes no payment on an order with no total: none is none, whatever its state', () => {
    for (const state of ['confirmed', 'fulfilled'] as const) {
      expect(paymentShown({ state })).toBe(false);
      expect(mayTakePayment({ state })).toBe(false);
    }
    const today = '2026-12-20';
    expect(paymentProblem({ state: 'confirmed' }, { amount: 5, day: today }, today)).toBe(
      'not-open',
    );
  });

  it('refuses a payment by its reason: no open order, too many, a day ahead or too far back, more than is left', () => {
    const today = '2026-12-20';
    const order = { state: 'confirmed' as const, total: 1_000_000, payments: [] as Payment[] };
    const ask = { amount: 500_000, day: today };
    expect(paymentProblem(order, ask, today)).toBeUndefined();
    expect(
      paymentProblem({ state: 'confirmed', total: 5 }, { ...ask, amount: 5 }, today),
    ).toBeUndefined();
    expect(paymentProblem({ ...order, state: 'draft' }, ask, today)).toBe('not-open');
    expect(paymentProblem({ ...order, state: 'cancelled' }, ask, today)).toBe('not-open');
    expect(
      paymentProblem(
        {
          ...order,
          total: 10 ** 9,
          payments: Array.from({ length: PAYMENTS_MAX }, (_, at) =>
            payment({ id: `${at}`, amount: 1 }),
          ),
        },
        ask,
        today,
      ),
    ).toBe('too-many');
    expect(paymentProblem(order, { ...ask, day: '2026-12-21' }, today)).toBe('day-ahead');
    expect(paymentProblem(order, { ...ask, day: '2026-12-13' }, today)).toBeUndefined();
    expect(ORDER_BEHIND_DAYS).toBe(7);
    expect(paymentProblem(order, { ...ask, day: '2026-12-12' }, today)).toBe('day-behind');
    expect(paymentProblem(order, { ...ask, amount: 1_000_001 }, today)).toBe('over');
    expect(paymentProblem(order, { ...ask, amount: 1_000_000 }, today)).toBeUndefined();
  });

  it('adds a payment at the end and cancels one by its id once, leaving the others', () => {
    const none: Pick<Order, 'payments'> = {};
    const first = withPayment(none, payment());
    expect(first.payments).toEqual([payment()]);
    const second = withPayment(first, payment({ id: OTHER }));
    expect(second.payments?.map(({ id }) => id)).toEqual([ID, OTHER]);
    const cancelled = withPaymentCancelled(second, ID, { at: 5, by: BY, reason: 'sai' });
    expect(cancelled.payments?.[0]?.cancelled).toEqual({ at: 5, by: BY, reason: 'sai' });
    expect(cancelled.payments?.[1]).toEqual(payment({ id: OTHER }));
    // already cancelled stays as it was; an id not held changes nothing
    expect(
      withPaymentCancelled(cancelled, ID, { at: 9, by: BY }).payments?.[0]?.cancelled?.at,
    ).toBe(5);
    expect(withPaymentCancelled(second, 'nope', { at: 9, by: BY })).toEqual(second);
    expect(withPaymentCancelled(none, ID, { at: 9, by: BY })).toEqual({ payments: [] });
  });

  it('reads a payment and its two requests strictly', () => {
    expect(paymentSchema.safeParse(payment()).success).toBe(true);
    expect(
      paymentSchema.safeParse(
        payment({
          note: 'ok',
          from: { id: 'D20261220' + ID, number: 'GH-261220-001' },
          cancelled: { at: 3, by: BY, reason: 'x' },
        }),
      ).success,
    ).toBe(true);
    expect(paymentSchema.safeParse({ ...payment(), amount: 0 }).success).toBe(false);
    expect(paymentSchema.safeParse({ ...payment(), method: 'card' }).success).toBe(false);
    const ask = { id: ID, amount: 5, day: '2026-12-20', method: 'cash' };
    expect(paymentRequestSchema.safeParse(ask).success).toBe(true);
    expect(paymentRequestSchema.safeParse({ ...ask, note: '  ' }).success).toBe(false);
    expect(paymentRequestSchema.safeParse({ ...ask, day: '2026-02-30' }).success).toBe(false);
    expect(cancelPaymentRequestSchema.safeParse({}).success).toBe(true);
    expect(cancelPaymentRequestSchema.safeParse({ reason: '  ' }).success).toBe(false);
  });

  it('names its two routes under the order', () => {
    expect(orderRoutes.payments('a')).toBe('/api/orders/a/payments');
    expect(orderRoutes.paymentCancel('a', 'b')).toBe('/api/orders/a/payments/b/cancel');
  });

  it('gives a history line for a payment and for its cancel, how it was taken, and that a close recorded it', () => {
    const entry = (action: string, after: object, extra: object = {}) => ({
      id: 'e1',
      clientId: 'c',
      actorId: 'root',
      action,
      targetId: 'o',
      memo: { by: 'root', after, outcome: 'saved', ...extra },
      createdAt: '2026-12-20T09:00:00.000Z',
    });
    const after = {
      payments: [
        { method: 'cash', at: 1 },
        { method: 'transfer', at: 2, cancelled: { at: 7 } },
        { method: 'cash', at: 3, cancelled: { at: 9 } },
      ],
    };
    expect(orderActOf(entry('order.payment', after) as never)).toMatchObject({
      action: 'order.payment',
      method: 'cash',
    });
    expect(orderActOf(entry('order.payment', after, { byClose: true }) as never)).toMatchObject({
      byClose: true,
    });
    expect(orderActOf(entry('order.paymentCancel', after) as never)).toMatchObject({
      action: 'order.paymentCancel',
      method: 'cash',
    });
    // a cancel whose record holds none cancelled says no method
    expect(
      orderActOf(entry('order.paymentCancel', { payments: [{ method: 'cash', at: 1 }] }) as never),
    ).not.toHaveProperty('method');
    // a record that holds no payments says no method
    expect(orderActOf(entry('order.payment', {}) as never)).not.toHaveProperty('method');
  });

  it('makes a close’s payment of a note: its total in cash on the driver’s day, from the note; and records each note once, never past the most', () => {
    const note = { id: `D20261220${ID}`, number: 'GH-261220-001', total: 300_000 };
    expect(closePaymentOf(note, '2026-12-20', BY, 9, OTHER)).toEqual({
      id: OTHER,
      amount: 300_000,
      day: '2026-12-20',
      method: 'cash',
      by: BY,
      at: 9,
      from: { id: note.id, number: note.number },
    });
    const order = { total: 300_000 } as Order;
    let made = 0;
    const next = () => `${made++}`;
    const once = withClosePayments(order, [note], '2026-12-20', BY, 9, next);
    expect(once.payments).toHaveLength(1);
    // pressed again, or the payment cancelled: nothing more, the same order
    expect(withClosePayments(once, [note], '2026-12-20', BY, 9, next)).toBe(once);
    const cancelled = withPaymentCancelled(once, '0', { at: 2, by: BY });
    expect(withClosePayments(cancelled, [note], '2026-12-20', BY, 9, next)).toBe(cancelled);
    const full = {
      total: 1,
      payments: Array.from({ length: PAYMENTS_MAX }, (_, at) => payment({ id: `${at}` })),
    } as Order;
    expect(withClosePayments(full, [note], '2026-12-20', BY, 9, next)).toBe(full);
  });
});
