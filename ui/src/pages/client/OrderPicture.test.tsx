import { type OrderDoc } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const sent = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.request !== null)!;
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const titleOf = (number: string) => words.orders.orderTitle.replace('{{number}}', number);
const heading = (number: string) =>
  screen.findByRole('heading', { level: 2, name: titleOf(number) });

/** The order with this id read as `change` makes it. */
const as =
  (id: string, change: (record: OrderDoc['record']) => OrderDoc['record']) =>
  (spied: Spied, original: Parameters<typeof changeOrders>[1]) =>
    changeOrders(spied, original, (doc) =>
      doc.record.id === id ? { ...doc, record: change(doc.record) } : doc,
    );
const open = (id: string, override?: ReturnType<typeof as>) =>
  openApp(`/orders/${id}`, { as: 'EMP-0001', language: 'vi', override });

beforeEach(hideByWidthNow);

describe('an order’s page says nothing where no step is left', () => {
  it.each([
    ['cancelled', as(sent.id, (record) => ({ ...record, state: 'cancelled', request: null }))],
    ['sent to a driver', undefined],
  ])('draws no note for an order %s', async (_, override) => {
    atWidth('wide');
    open(sent.id, override);
    await heading(sent.number);
    await screen.findByRole('tab', { name: words.orders.tabInfo });

    expect(screen.queryByRole('note')).toBeNull();
  });
});

describe('the goods of a draft below 1200', () => {
  const headed = async () =>
    (await screen.findAllByRole('columnheader')).map((one) => one.textContent);

  it('stand the unit under the name, with no column of its own, on a tablet', async () => {
    atWidth('rows');
    open(draft.id);
    await heading(draft.number);

    expect(await headed()).not.toContain(words.orders.unit);
    expect(screen.getAllByText(draft.lines[0].unit).length).toBeGreaterThan(0);
  });

  it('keep the unit’s column from 1200', async () => {
    atWidth('wide');
    open(draft.id);
    await heading(draft.number);

    expect(await headed()).toContain(words.orders.unit);
  });
});
