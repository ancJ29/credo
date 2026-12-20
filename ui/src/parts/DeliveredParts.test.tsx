import { isWalkIn, type Order } from '@credo/shared';
import { DEMO_ORDERS } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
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

afterEach(() => atWidth('wide'));

describe('the deliveries an order was delivered in', () => {
  it('lists each part with a link to its delivery from 768, the goods beside it, then what is true of the rest', () => {
    draw(<DeliveredParts parts={parted.delivered!} mayOpen rest={<p>the rest</p>} />, 'vi');
    expect(screen.getByRole('link', { name: part.number }).getAttribute('href')).toBe(
      `/deliveries/${part.id}`,
    );
    expect(screen.getByText(new RegExp(`${line.name} 1 ${line.unit}`))).toBeTruthy();
    expect(screen.getByText('the rest')).toBeTruthy();
  });

  it('is a row to press on a phone', () => {
    atWidth('phone');
    draw(<DeliveredParts parts={parted.delivered!} mayOpen rest={null} />, 'vi');
    const link = screen.getByRole('link', { name: new RegExp(`^${part.number}`) });
    expect(link.getAttribute('href')).toBe(`/deliveries/${part.id}`);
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
      'Phiếu giao GH-00100 đã bị hủy: Hết xe. ' + vi.orders.chooseAgain,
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
  if (isWalkIn(cancelled.customer)) throw new Error('a walk-in buyer');
  const { code } = cancelled.customer;
  const name = new RegExp(cancelled.customer.name);

  it('draws every line of the customer plain, or as labelled rows with the code under the name', async () => {
    const whole = draw(<OrderCustomer page={pageOf()} order={cancelled} seesDeliveries />, 'vi');
    expect(await screen.findByText(name)).toBeTruthy();
    expect(screen.queryByText(vi.orders.customer)).toBeNull();
    whole.unmount();

    draw(<OrderCustomer page={pageOf()} order={cancelled} seesDeliveries labelled />, 'vi');
    // the label stands over the name, and the code stays with it
    expect(await screen.findByText(vi.orders.customer)).toBeTruthy();
    expect(screen.getByText(name)).toBeTruthy();
    expect(screen.getByText(new RegExp(code))).toBeTruthy();
  });
});
