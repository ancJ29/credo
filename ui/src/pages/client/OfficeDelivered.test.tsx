import { DEFAULT_LINE, type Line } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY, DEMO_EMPLOYEES } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { changeRequests } from '../../../tests/deliveries';
import { byRoot, openApp, saves, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import { dayOf, minuteOf } from '../../day';
import type { DeviceStore } from '../../device';
import { DICTIONARIES } from '../../i18n';
import { unhurried } from '../../../tests/taps';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const TUNG = 'EMP-0005';
/** A waiting delivery note of today and the order it was made from. */
const waiting = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === TUNG,
)!;
const delivered = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'delivered' && one.driver.code === TUNG,
)!;
const order = DEMO_ORDERS.find(({ id }) => id === waiting.order.id)!;
const plain = (name: string) => screen.findByRole('button', { name });
const MARKED = { id: null, name: 'Văn phòng Lan' } as const;
const marked = (request: typeof delivered) => ({
  ...request,
  markedBy: MARKED,
  deliveredAt: request.deliveredAt!,
});

/** The company's line with the delivered step's act where one is given. */
const on = (act?: { vi: string; en: string }): Line | undefined =>
  act && {
    ...DEFAULT_LINE,
    delivered: {
      ...DEFAULT_LINE.delivered,
      order: { ...DEFAULT_LINE.delivered!.order!, act },
    },
  };
/** A company that names Lan of the office at the note's "delivered", on the line it saved where one is given. */
const flowIs = (line: Line | undefined) => (spied: Spied, original: Api, device: DeviceStore) => {
  void byRoot(device, () =>
    original.savePresses({
      presses: {
        'request/delivered': { departments: [], people: [DEMO_EMPLOYEES[0].id], without: [] },
      },
      version: null,
    }),
  );
  if (line) saves(line)(spied, original, device);
};

// a test presses faster than a hand: a foot's second tap is held off
beforeEach(unhurried);

describe('the order page’s report of a delivery, in the driver’s place', () => {
  it.each([
    ['a phone', 'phone'],
    ['a PC', 'wide'],
  ] as const)(
    'on %s: a company that names who may offers the press on an order whose note waits, and one press finishes the order',
    async (_name, width) => {
      atWidth(width);
      const drawn = openApp(`/orders/${order.id}`, {
        as: LAN,
        language: 'vi',
        override: flowIs(on()),
      });

      // on a phone the office's report is in "⋯", never at the foot
      if (width === 'phone') {
        await user.click(await plain(words.person.moreActs));
        expect(screen.queryByTestId('page-foot')?.textContent ?? '').not.toContain(
          words.orders.outsideDone,
        );
        await user.click(await screen.findByText(words.orders.outsideDone));
      } else await user.click(await plain(words.orders.outsideDone));
      // asked first, naming the driver reported for
      const question = within(await screen.findByRole('dialog'));
      expect(
        question.getByText(
          words.orders.doneByDriver.replace(
            '{{name}}',
            DEMO_EMPLOYEES.find(({ code }) => code === TUNG)!.name,
          ),
        ),
      ).toBeTruthy();
      await user.click(question.getByRole('button', { name: words.orders.outsideDone }));

      await waitFor(() => expect(drawn.api.markDelivered).toHaveBeenCalledOnce());
      const [id, asked] = drawn.api.markDelivered.mock.lastCall!;
      expect([id, typeof asked.version]).toEqual([order.id, 'string']);
      // the order reads delivered, and the press is gone
      await waitFor(() =>
        expect(document.querySelector('[data-status="fulfilled"]')).not.toBeNull(),
      );
      expect(screen.queryByRole('button', { name: words.orders.outsideDone })).toBeNull();
      expect(drawn.api.outsideDelivered).not.toHaveBeenCalled();
    },
  );

  it('says the delivered step’s act where the company named one', async () => {
    atWidth('wide');
    openApp(`/orders/${order.id}`, {
      as: LAN,
      language: 'vi',
      override: flowIs(on({ vi: 'Giao xong', en: 'Handed over' })),
    });

    expect(await plain('Giao xong')).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.outsideDone })).toBeNull();
  });

  it('draws no press in a company that names nobody, and a press is never made', async () => {
    atWidth('wide');
    const drawn = openApp(`/orders/${order.id}`, { as: LAN, language: 'vi' });

    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', order.number),
    });
    expect(screen.queryByRole('button', { name: words.orders.outsideDone })).toBeNull();
    expect(drawn.api.markDelivered).not.toHaveBeenCalled();
  });
});

describe('a note the office marked delivered', () => {
  const at = delivered.deliveredAt!;
  const said = words.orders.markedDelivered
    .replace('{{name}}', MARKED.name)
    .replace('{{time}}', minuteOf(at, 'vi'))
    .replace('{{day}}', dayOf(at, 'vi'));

  it('reads who marked it where the order reads delivered, and shows no photo', async () => {
    atWidth('wide');
    openApp(`/orders/${delivered.order.id}`, {
      language: 'vi',
      override: (spied, original) =>
        changeRequests(spied, original, (request) =>
          request.id === delivered.id ? marked(request) : request,
        ),
    });

    // under the badge who marked it; the time is the delivery day's
    expect(await screen.findByText(words.orders.markedBy.replace('{{name}}', MARKED.name)));
    expect(screen.getByText(`${minuteOf(at, 'vi')} · ${dayOf(at, 'vi')}`)).toBeTruthy();
    expect(screen.queryByText(said)).toBeNull();
    expect(screen.queryByRole('img', { name: words.orders.proofAlt })).toBeNull();
  });

  it('names who marked it as the link to their page where they have one', async () => {
    atWidth('wide');
    openApp(`/orders/${delivered.order.id}`, {
      language: 'vi',
      override: (spied, original) =>
        changeRequests(spied, original, (request) =>
          request.id === delivered.id
            ? { ...marked(request), markedBy: { id: delivered.driver.id, name: MARKED.name } }
            : request,
        ),
    });

    const link = await screen.findByRole('link', { name: MARKED.name });
    expect(link.getAttribute('href')).toBe(`/staff/${delivered.driver.id}`);
    expect(link.parentElement!.textContent).toBe(
      words.orders.markedBy.replace('{{name}}', MARKED.name),
    );
  });

  it('links the name to their page on the note’s own page too, where they have one', async () => {
    atWidth('wide');
    openApp(`/deliveries/${delivered.id}`, {
      language: 'vi',
      override: (spied, original) =>
        changeRequests(spied, original, (request) =>
          request.id === delivered.id
            ? { ...marked(request), markedBy: { id: delivered.driver.id, name: MARKED.name } }
            : request,
        ),
    });

    const link = await screen.findByRole('link', { name: MARKED.name });
    expect(link.getAttribute('href')).toBe(`/staff/${delivered.driver.id}`);
  });

  it('names a marker who holds no person’s record in words, with no link', async () => {
    atWidth('phone');
    openApp(`/orders/${delivered.order.id}`, {
      language: 'vi',
      override: (spied, original) =>
        changeRequests(spied, original, (request) =>
          request.id === delivered.id
            ? { ...marked(request), markedBy: { id: null, name: MARKED.name } }
            : request,
        ),
    });

    // on a phone the delivery's words are in the fold of who it was sent with
    await user.click(await screen.findByRole('button', { name: words.orders.sentTitle }));
    await waitFor(() =>
      expect(document.querySelector(`a[href="/deliveries/${delivered.id}"]`)).toBeTruthy(),
    );
    expect(screen.getAllByText(new RegExp(MARKED.name)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: MARKED.name })).toBeNull();
  });

  it('reads who marked it once on the note’s office page, which has no proof tab', async () => {
    atWidth('wide');
    openApp(`/deliveries/${delivered.id}`, {
      language: 'vi',
      override: (spied, original) => {
        // the office took no picture
        spied.getDeliveryPhoto.mockResolvedValue({ photos: [] });
        changeRequests(spied, original, (request) =>
          request.id === delivered.id ? marked(request) : request,
        );
      },
    });

    // `findByText` refuses a second copy
    expect(await screen.findByText(said)).toBeTruthy();
    expect(screen.queryByRole('tab', { name: words.orders.proofTitle })).toBeNull();
    expect(screen.queryByRole('img', { name: words.orders.proofAlt })).toBeNull();
  });

  it('keeps the proof tab where its photos could not be read, says so and reads them again', async () => {
    atWidth('wide');
    openApp(`/deliveries/${delivered.id}`, {
      language: 'vi',
      override: (spied, original) => {
        spied.getDeliveryPhoto.mockRejectedValueOnce(new ApiError(503));
        spied.getDeliveryPhoto.mockImplementation((id) => original.getDeliveryPhoto(id));
        changeRequests(spied, original, (request) =>
          request.id === delivered.id ? marked(request) : request,
        );
      },
    });

    await user.click(await screen.findByRole('tab', { name: words.orders.proofTitle }));
    expect((await screen.findByRole('alert')).textContent).toContain(words.common.loadFailed);
    await user.click(screen.getByRole('button', { name: words.common.retry }));

    expect(await screen.findByRole('img', { name: words.orders.proofAlt })).toBeTruthy();
    expect(screen.getByRole('tab', { name: words.orders.proofTitle })).toBeTruthy();

    // a picture that then does not load is read again at its own press
    fireEvent.error(screen.getByRole('img', { name: words.orders.proofAlt }));
    await user.click(await screen.findByRole('button', { name: words.common.retry }));
    expect(await screen.findByRole('img', { name: words.orders.proofAlt })).toBeTruthy();
  });

  it('reads who marked it on its driver’s own page, with no photo', async () => {
    atWidth('phone');
    openApp(`/my-deliveries/${delivered.id}`, {
      as: TUNG,
      language: 'vi',
      override: (spied, original) => {
        spied.getDeliveryPhoto.mockResolvedValue({ photos: [] });
        changeRequests(spied, original, (request) =>
          request.id === delivered.id ? marked(request) : request,
        );
      },
    });

    expect(await screen.findByText(said)).toBeTruthy();
    expect(screen.queryByRole('img', { name: words.orders.proofAlt })).toBeNull();
    // the first photo of it, so the press takes one rather than another
    expect(await screen.findByRole('button', { name: words.myDeliveries.takePhoto })).toBeTruthy();
  });

  it('a note its driver delivered reads as before, with its photo', async () => {
    atWidth('phone');
    openApp(`/my-deliveries/${delivered.id}`, { as: TUNG, language: 'vi' });

    expect(await screen.findByRole('img', { name: words.orders.proofAlt })).toBeTruthy();
    expect(screen.queryByText(new RegExp(MARKED.name))).toBeNull();
  });
});
