import { DEFAULT_FLOW, type OrderCustomer } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { sheetOf } from '../../tests/pickSheet';
import { atWidth } from '../../tests/width';
import { deliveryCriteriaOf } from '../deliveryFilter';
import { orderCriteriaOf } from '../orderFilter';
import { noteBarFilters, noteChoices, NoteFilterDrawer } from './deliveryFilters';
import { orderBarFilters, OrderFilterDrawer, orderFilters } from './orderFilters';

const user = userEvent.setup({ delay: null });
const NAMES = [
  'Shop Thể Thao Minh Quân',
  'Thể Thao Gia Huy',
  ...Array.from({ length: 7 }, (_, at) => `Đại lý ${at}`),
];
/** More customers than a phone's sheet searches past. */
const BUYERS: OrderCustomer[] = NAMES.map((name, at) => ({
  id: `c-${at}`,
  code: `KH-00${at + 1}`,
  name,
  extra: { phone: `090850000${at + 1}`, address: '327A Hà Huy Giáp' },
}));
const ORDERS = BUYERS.map((customer) => ({ ...DEMO_ORDERS[0], customer }));
const NOTES = BUYERS.map((customer) => ({ ...DEMO_DELIVERIES[0], customer }));
const nothing = () => {};

const orders = (t: TFunction) =>
  orderFilters(orderCriteriaOf(new URLSearchParams()), {
    flow: DEFAULT_FLOW,
    wordOf: String,
    t,
    turns: false,
    payments: false,
    rows: ORDERS,
    today: DEMO_TODAY,
    customerName: () => undefined,
    driverName: () => undefined,
  });
const notes = (t: TFunction) => noteChoices(NOTES, DEFAULT_FLOW, String, t);

function OrdersBar() {
  const { t } = useTranslation();
  return orderBarFilters(orders(t), nothing, DEMO_TODAY).find(({ key }) => key === 'customer')!
    .control;
}
function OrdersDrawer() {
  const { t } = useTranslation();
  return (
    <OrderFilterDrawer
      filters={orders(t)}
      lead={null}
      today={DEMO_TODAY}
      unread={() => false}
      countOf={() => 1}
      narrow={nothing}
    />
  );
}
function NotesBar() {
  const { t } = useTranslation();
  const criteria = deliveryCriteriaOf(new URLSearchParams());
  return noteBarFilters(criteria, notes(t), t, nothing).find(({ key }) => key === 'customer')!
    .control;
}
function NotesDrawer() {
  const { t } = useTranslation();
  return (
    <NoteFilterDrawer
      criteria={deliveryCriteriaOf(new URLSearchParams())}
      choices={notes(t)}
      days={{ day: DEMO_TODAY, to: DEMO_TODAY }}
      today={DEMO_TODAY}
      lead={null}
      countOf={() => 1}
      narrow={nothing}
    />
  );
}

const FOUND = [
  ['quan minh', ['Shop Thể Thao Minh Quân']],
  ['0908 500 002', ['Thể Thao Gia Huy']],
  ['ha huy giap', []],
  ['KH-002', []],
] as const;

describe.each([
  ['orders', OrdersBar, OrdersDrawer],
  ['delivery notes', NotesBar, NotesDrawer],
])('the customer filter of the %s', (_, Bar, Drawer) => {
  it.each(FOUND)('from 768 finds by name or phone alone: %s', async (typed, expected) => {
    atWidth('wide');
    draw(<Bar />, 'vi');
    const box = screen.getByRole('combobox');
    await user.clear(box);
    await user.type(box, typed);
    expect(screen.queryAllByRole('option').map((row) => row.textContent)).toEqual(expected);
  });

  it.each(FOUND)(
    'in a phone’s drawer finds by name or phone alone: %s',
    async (typed, expected) => {
      atWidth('phone');
      draw(<Drawer />, 'vi');
      await user.click(screen.getByRole('button', { name: /Lọc/ }));
      await user.click(await screen.findByRole('button', { name: /^Khách hàng/ }));
      const sheet = await sheetOf('Khách hàng');
      await user.type(sheet.getByRole('searchbox'), typed);
      expect(sheet.queryAllByRole('radio').map((row) => row.textContent)).toEqual(expected);
    },
  );
});
