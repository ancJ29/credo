import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { deliveryAt } from '../../../tests/deliveries';
import { openApp } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const sent = DEMO_ORDERS.find(
  (one) => one.request?.day === DEMO_TODAY && one.state === 'confirmed',
)!;

beforeEach(hideByWidthNow);

describe('an order whose delivery note was cancelled', () => {
  it('is offered to be given again, in the default flow, where it was offered no give while its note stood', async () => {
    atWidth('wide');
    const request = sent.request!;
    // while its note stands the order offers no give
    openApp(`/orders/${sent.id}`, { as: LAN, language: 'vi' });
    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', sent.number),
    });
    expect(screen.queryByRole('button', { name: words.orders.sendAgain })).toBeNull();
    expect(screen.queryByRole('button', { name: words.orders.confirm })).toBeNull();
    document.body.innerHTML = '';

    const drawn = openApp(`/orders/${sent.id}`, {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        // the note is cancelled before the page reads its order
        const cancelled = (async () => {
          const note = await deliveryAt(original, request.day, request.id);
          return original.cancelDelivery(request.id, { version: note.v });
        })();
        spied.ordersCopy.mockImplementation(async (day, version) => {
          await cancelled;
          return original.ordersCopy(day, version);
        });
      },
    });

    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', sent.number),
    });
    expect(await screen.findByRole('button', { name: words.orders.sendAgain })).toBeTruthy();
    expect(drawn.api.cancelDelivery).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: words.orders.confirm })).toBeNull();
  });
});
