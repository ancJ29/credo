import { type Order } from '@credo/shared';
import { DEMO_ORDERS } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { createI18n, DICTIONARIES } from '../i18n';
import { sceneParts } from '../scene';
import { DeliveredParts, OrderCustomer } from './DeliveredOrder';
import { noRequestOf } from './OrderParts';

const vi = DICTIONARIES.vi;
const say = createI18n('vi').getFixedT('vi');
const base = DEMO_ORDERS.find((one) => one.state === 'confirmed')!;
const line = base.lines[0];
const part = {
  id: 'D2026110401AAAAAAAAAAAAAAAAAAAAAAAAAA',
  number: 'GH-00099',
  day: '2026-11-04',
  lines: [{ ...line, quantity: 1 }],
};
const parted = { ...base, delivered: [part] } as Order;

describe('the deliveries an order was delivered in', () => {
  it('lists each part as a row to press to its delivery, at every width, the goods under its number, then what is true of the rest', () => {
    draw(<DeliveredParts parts={parted.delivered!} mayOpen rest={<p>the rest</p>} />, 'vi');
    expect(
      screen.getByRole('link', { name: new RegExp(`^${part.number}`) }).getAttribute('href'),
    ).toBe(`/deliveries/${part.id}`);
    expect(screen.getByText(new RegExp(`${line.name} 1 ${line.unit}`))).toBeTruthy();
    expect(screen.getByText('the rest')).toBeTruthy();
  });

  it('names the colours of a part’s goods, in the order of the order’s own line', () => {
    const fields = [{ key: 'colour', label: { vi: 'Màu', en: 'Colour' } }];
    const cell = (colour: string) => ({ of: { colour }, quantity: 1 });
    const picked = { ...line, quantity: 2, picks: { fields, cells: [cell('Đỏ'), cell('Xanh')] } };
    draw(
      <DeliveredParts
        parts={[{ ...part, lines: [picked] }]}
        lines={[picked]}
        mayOpen={false}
        rest={null}
      />,
      'vi',
    );
    expect(screen.getByText(/\(.*Đỏ.*Xanh/)).toBeTruthy();
  });

  it('is plain words for one who may not open deliveries', () => {
    draw(<DeliveredParts parts={parted.delivered!} mayOpen={false} rest={null} />, 'vi');
    expect(screen.queryByRole('link')).toBeNull();
    expect(
      screen.getByText(new RegExp(`^${part.number} · .*${line.name} 1 ${line.unit}`)),
    ).toBeTruthy();
  });
});

describe('what an order says where its delivery would be', () => {
  it('with parts delivered: the rest was cancelled once the order is done, not given yet between parts, or its delivery was cancelled', () => {
    expect(noRequestOf(say, { ...parted, state: 'fulfilled' })).toBe(vi.orders.restCancelled);
    expect(noRequestOf(say, parted)).toBe(vi.orders.restNotGiven);
    expect(noRequestOf(say, { ...parted, dropped: { number: 'GH-00100', reason: 'Hết xe' } })).toBe(
      'Phiếu giao GH-00100 đã bị hủy: Hết xe.',
    );
  });

  it('with parts and neither state: no request was made', () => {
    expect(noRequestOf(say, { ...parted, state: 'cancelled' })).toBe(vi.orders.noRequest);
  });
});

describe('the customer an order’s page draws', () => {
  const cancelled = DEMO_ORDERS.find((one) => one.state === 'cancelled')!;
  const pageOf = () => {
    const { api, shrink } = sceneParts({ language: 'vi' });
    return {
      api,
      user: { name: 'root', root: true, permissions: {} },
      onSignedOut: () => {},
      onForbidden: () => {},
      today: () => '2026-11-04',
      shrink,
    };
  };
  const name = new RegExp(cancelled.customer.name);

  it('draws the order’s customer on their card, by name', async () => {
    draw(<OrderCustomer page={pageOf()} order={cancelled} seesDeliveries />, 'vi');
    expect(await screen.findByText(name)).toBeTruthy();
  });

  it('offers no call and no map for a buyer at the counter who left neither phone nor address', async () => {
    const buyer = { walkIn: true as const, name: 'Khách quầy', extra: {} };
    draw(
      <OrderCustomer page={pageOf()} order={{ ...cancelled, customer: buyer }} seesDeliveries />,
      'vi',
    );
    expect(await screen.findByText(buyer.name)).toBeTruthy();
    expect(screen.queryByText(vi.myDeliveries.call)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
