import { addDays } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { deliveryAt } from '../../../tests/deliveries';
import { openApp } from '../../../tests/open';
import { boxDay } from '../../../tests/typeDay';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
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

describe('a give whose planned day has passed', () => {
  it('opens on today, so that the note is not late as it is made, whether or not the company counts what it owes', async () => {
    atWidth('wide');
    const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
    const yesterday = addDays(DEMO_TODAY, -1);
    for (const owedLate of [true, false]) {
      const drawn = openApp(`/orders/${unsent.id}`, {
        as: LAN,
        language: 'vi',
        override: (spied, original) => {
          spied.getConfig.mockImplementation(async () => {
            const doc = await original.getConfig();
            return { ...doc, config: { ...doc.config, owedLate } };
          });
          spied.ordersCopy.mockImplementation(async (of, version) => {
            const read = await original.ordersCopy(of, version);
            if (read.changed)
              for (const { record } of read.data.records)
                if (record.id === unsent.id) record.deliverOn = yesterday;
            return read;
          });
        },
      });
      await userEvent.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
      expect((await screen.findByLabelText<HTMLInputElement>(words.orders.sendDay)).value).toBe(
        boxDay(DEMO_TODAY),
      );
      drawn.unmount();
    }
  });
});

describe('an order whose delivery note was lost for a reason', () => {
  it('links the note’s number to it, found by its cancel in the order’s history', async () => {
    atWidth('wide');
    openApp(
      `/orders/${DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!.id}`,
      {
        as: LAN,
        language: 'vi',
        override: (spied, original) => {
          spied.ordersCopy.mockImplementation(async (of, version) => {
            const read = await original.ordersCopy(of, version);
            if (read.changed)
              for (const { record } of read.data.records)
                if (record.request === null && record.state === 'confirmed')
                  record.dropped = { number: 'PG-9', reason: 'khách vắng', day: DEMO_TODAY };
            return read;
          });
          spied.orderHistory.mockResolvedValue({
            lines: [
              {
                id: 'c1',
                action: 'delivery.cancel',
                delivery: '01AAAAAAAAAAAAAAAAAAAAAAAA',
                at: `${DEMO_TODAY}T09:00:00.000Z`,
                by: 'Tuấn',
              },
            ],
          });
        },
      },
    );
    const link = await screen.findByRole('link', { name: 'PG-9' });
    expect(link.getAttribute('href')).toBe('/deliveries/01AAAAAAAAAAAAAAAAAAAAAAAA');
  });
});
