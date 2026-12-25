import {
  type FlowConfig,
  madeOn,
  newFiledId,
  photoAddressRequestOf,
  STAGE_LOOKS,
  STATUS_COLOURS,
} from '@credo/shared';
import {
  DEMO_DELIVERIES,
  DEMO_EMPLOYEES,
  DEMO_ORDERS,
  DEMO_TODAY,
  DEMO_WALK_PROOF,
  demoId,
} from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { holdOrders } from '../../../tests/orders';
import { holdRequests } from '../../../tests/deliveries';
import { newId } from '../../ids';
import { openApp } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { runsAs } from '../../../tests/bare';

const user = userEvent.setup({ delay: null });
const vi = DICTIONARIES.vi;
/** The driver's waiting delivery of today and the order it came from. */
const TUNG = 'EMP-0005';
const mine = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === TUNG,
)!;
const { order } = mine;

/** The chips of the page: what each says of where its record stands. */
const chips = () => [...document.querySelectorAll('[data-status]')].map((one) => one.textContent);
/** The moves row, found by its label. */
const row = () => screen.findByRole('group', { name: vi.orders.statusMoves });
/** The row's last press, plain: the urgent mark. "Chuyển về nháp" is in the ⋯ menu and the cancel is the page's last part, neither in the row. */
const URGENT = vi.orders.urgentOn;
const CANCEL = vi.flow.button.order.cancel;
/** The step back stands in the page's "⋯" menu. */
const backTo = (status: string) => vi.orders.backTo.replace('{{status}}', status);
const openMenu = async (label: string) =>
  await user.click(await screen.findByRole('button', { name: label }));
const movesOf = async () =>
  within(await row())
    .getAllByRole('button')
    .map((one) => one.textContent);

describe('the company’s own words and moves on the order’s and the delivery’s pages', () => {
  it('own-statuses#8: the order reads in the company’s word and is moved by the button its map allows, and back', async () => {
    openApp(`/orders/${order.id}`, { ownStatuses: 'hand', language: 'vi' });

    expect(await screen.findByText(new RegExp(order.number))).toBeTruthy();
    await waitFor(() => expect(chips()).toEqual(['Chờ giao']));
    expect(await movesOf()).toEqual(['Bắt đầu giao', URGENT]);
    // the cancel is not in the row: it is the page's last part
    expect(within(await row()).queryByRole('button', { name: CANCEL })).toBeNull();
    expect(screen.getByRole('button', { name: CANCEL })).toBeTruthy();

    await user.click(within(await row()).getByRole('button', { name: 'Bắt đầu giao' }));

    await waitFor(() => expect(chips()).toEqual(['Đang giao']));
    // the step before is no button of the row: it is in the "⋯" menu
    await waitFor(async () => expect(await movesOf()).toEqual([URGENT]));
    await openMenu(vi.person.moreActs);
    await user.click(await screen.findByRole('menuitem', { name: backTo('Chờ giao') }));
    await waitFor(() => expect(chips()).toEqual(['Chờ giao']));
  });

  it('orders-round#next-step: the order page says the status it stands at in the company’s word, and the next move is the one filled button', async () => {
    openApp(`/orders/${order.id}`, { ownStatuses: 'hand', language: 'vi' });

    await waitFor(() => expect(chips()).toEqual(['Chờ giao']));
    const filled = within(await row()).getByRole('button', { name: 'Bắt đầu giao' });
    expect(filled.getAttribute('data-look')).toBe('filled');
    expect(
      within(await row())
        .getAllByRole('button')
        .filter((one) => one.getAttribute('data-look') === 'filled'),
    ).toHaveLength(1);

    await user.click(filled);
    await waitFor(() => expect(chips()).toEqual(['Đang giao']));
    await waitFor(async () =>
      expect(
        within(await row())
          .getAllByRole('button')
          .map((one) => one.getAttribute('data-look')),
      ).toEqual(['plain']),
    );
  });

  it('own-statuses#8: a company that sets nothing reads the legacy words: “Mới”, and the row of its next step and the urgent mark, the cancel last on the page', async () => {
    openApp(`/orders/${order.id}`, { language: 'vi' });

    await waitFor(() => expect(chips()).toEqual(['Mới']));
    expect(await movesOf()).toEqual(['Xác nhận', URGENT]);
    // the cancel is the page's last part, after the row and not in it
    const cancel = screen.getByRole('button', { name: 'Hủy' });
    expect(within(await row()).queryByRole('button', { name: 'Hủy' })).toBeNull();
    expect(
      Boolean((await row()).compareDocumentPosition(cancel) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
  });

  it('own-statuses#8: the driver moves the delivery on from the phone’s page, and the chip says so in the company’s word', async () => {
    atWidth('phone');
    openApp(`/my-deliveries/${mine.id}`, { as: TUNG, ownStatuses: true, language: 'vi' });

    await waitFor(() => expect(chips()).toEqual(['Chờ lấy hàng']));
    expect(await movesOf()).toEqual(['Đã lấy hàng']);
    await user.click(within(await row()).getByRole('button', { name: 'Đã lấy hàng' }));

    await waitFor(() => expect(chips()).toEqual(['Đang giao']));
    expect(screen.queryByRole('group', { name: vi.orders.statusMoves })).toBeNull();
    await openMenu(vi.orders.requestActs);
    // a phone's menu is a sheet of presses
    await user.click(await screen.findByRole('button', { name: backTo('Chờ lấy hàng') }));
    await waitFor(() => expect(chips()).toEqual(['Chờ lấy hàng']));
  });

  it('status-colors#S14: the driver’s Đã lấy hàng wears the hue the demo company gave it, outlined, and the order’s Bắt đầu giao wears it filled', async () => {
    atWidth('phone');
    const driver = openApp(`/my-deliveries/${mine.id}`, {
      as: TUNG,
      ownStatuses: true,
      language: 'vi',
    });
    const picked = within(await row()).getByRole('button', { name: 'Đã lấy hàng' });
    expect(picked.getAttribute('data-colour')).toBe('hue-3');
    expect(picked.getAttribute('data-look')).toBe('outline');
    driver.unmount();

    openApp(`/orders/${order.id}`, { ownStatuses: 'hand', language: 'vi' });
    const start = within(await row()).getByRole('button', { name: 'Bắt đầu giao' });
    expect(start.getAttribute('data-colour')).toBe('hue-3');
    expect(start.getAttribute('data-look')).toBe('filled');
  });

  it('own-statuses#8: the office moves the delivery from its page, and the order it follows reads the company’s word at once', async () => {
    const { api } = openApp(`/deliveries/${mine.id}`, { ownStatuses: true, language: 'vi' });

    await waitFor(() => expect(chips()).toEqual(['Chờ lấy hàng']));
    await user.click(within(await row()).getByRole('button', { name: 'Đã lấy hàng' }));

    await waitFor(() => expect(chips()).toEqual(['Đang giao']));
    const read = await api.ordersCopy(order.day, '');
    expect(
      read.changed && read.data.records.find((one) => one.record.id === order.id)?.record,
    ).toMatchObject({
      status: 'left',
    });
  });

  it('own-statuses#16: a refused move says why under the buttons and leaves the chip as it was', async () => {
    openApp(`/orders/${order.id}`, {
      ownStatuses: 'hand',
      language: 'vi',
      override: (spied) => {
        spied.moveOrderStatus.mockRejectedValue(new ApiError(409, true, null, 'flow:no-move'));
      },
    });

    await waitFor(() => expect(chips()).toEqual(['Chờ giao']));
    await user.click(within(await row()).getByRole('button', { name: 'Bắt đầu giao' }));

    expect(await screen.findByText(vi.orders.statusMoveRefused)).toBeTruthy();
    expect(chips()).toEqual(['Chờ giao']);
  });

  it('own-statuses#16: a move that failed or was not allowed says so, and a newer record is shown on the press of its act', async () => {
    openApp(`/orders/${order.id}`, {
      ownStatuses: 'hand',
      language: 'vi',
      override: (spied) => {
        spied.moveOrderStatus
          .mockRejectedValueOnce(new ApiError(503))
          .mockRejectedValueOnce(new ApiError(403))
          .mockImplementationOnce(async (id) => ({
            kind: 'conflict',
            current: await spied.ordersCopy(order.day, '').then((copy) => {
              if (!copy.changed) throw new Error('the copy is sent');
              return copy.data.records.find((one) => one.record.id === id)!;
            }),
          }));
      },
    });
    await waitFor(() => expect(chips()).toEqual(['Chờ giao']));

    await user.click(within(await row()).getByRole('button', { name: 'Bắt đầu giao' }));
    expect(await screen.findByText(vi.orders.statusMoveFailed)).toBeTruthy();
    await user.click(within(await row()).getByRole('button', { name: 'Bắt đầu giao' }));
    expect(await screen.findByText(vi.orders.statusMoveForbidden)).toBeTruthy();
    await user.click(within(await row()).getByRole('button', { name: 'Bắt đầu giao' }));
    expect(await screen.findByText(vi.orders.conflict)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: vi.orders.showTheirs }));
    await waitFor(() => expect(chips()).toEqual(['Chờ giao']));
  });
});

describe('the step back from the "⋯" menu', () => {
  it('says why it was refused under the row, on the order’s page and on the note’s', async () => {
    const refused = () => new ApiError(409, true, null, 'flow:no-move');
    const { api } = openApp(`/orders/${order.id}`, {
      ownStatuses: 'hand',
      language: 'vi',
      override: (spied) => {
        spied.moveDeliveryStatus.mockRejectedValue(refused());
      },
    });
    await waitFor(() => expect(chips()).toEqual(['Chờ giao']));
    await user.click(within(await row()).getByRole('button', { name: 'Bắt đầu giao' }));
    await waitFor(() => expect(chips()).toEqual(['Đang giao']));
    api.moveOrderStatus.mockRejectedValueOnce(refused());

    await openMenu(vi.person.moreActs);
    await user.click(await screen.findByRole('menuitem', { name: backTo('Chờ giao') }));

    expect(await screen.findByText(vi.orders.statusMoveRefused)).toBeTruthy();
    expect(chips()).toEqual(['Đang giao']);
  });
});

describe('the step back of a note’s page in the office', () => {
  it('is in the "⋯" menu once the goods left, and takes the note back at once', async () => {
    openApp(`/deliveries/${mine.id}`, { ownStatuses: true, language: 'vi' });
    await waitFor(() => expect(chips()).toEqual(['Chờ lấy hàng']));
    await user.click(within(await row()).getByRole('button', { name: 'Đã lấy hàng' }));
    await waitFor(() => expect(chips()).toEqual(['Đang giao']));

    await openMenu(vi.orders.requestActs);
    await user.click(await screen.findByRole('menuitem', { name: backTo('Chờ lấy hàng') }));

    await waitFor(() => expect(chips()).toEqual(['Chờ lấy hàng']));
  });
});

describe('the step back of the driver’s page', () => {
  it('shows the newer note on the press of its act where the office saved first', async () => {
    atWidth('phone');
    const { api } = openApp(`/my-deliveries/${mine.id}`, {
      as: TUNG,
      ownStatuses: true,
      language: 'vi',
    });
    await user.click(within(await row()).getByRole('button', { name: 'Đã lấy hàng' }));
    await waitFor(() => expect(chips()).toEqual(['Đang giao']));
    const read = await api.deliveriesCopy(madeOn(mine.id)!, '');
    if (!read.changed) throw new Error('the copy is sent');
    const current = read.data.records.find((one) => one.record.id === mine.id)!;
    api.moveDeliveryStatus.mockResolvedValueOnce({ kind: 'conflict', current });

    await openMenu(vi.orders.requestActs);
    await user.click(await screen.findByRole('button', { name: backTo('Chờ lấy hàng') }));
    await user.click(await screen.findByRole('button', { name: vi.orders.showTheirs }));

    await waitFor(() => expect(screen.queryByText(vi.orders.conflict)).toBeNull());
    expect(chips()).toEqual(['Đang giao']);
  });
});

describe('the moves where the company names only some statuses', () => {
  it('own-statuses#8: a status of the stage’s own that the company gives no word says the state’s word on its button, and the driver’s page shows a newer delivery on the press of its act', async () => {
    const flow: FlowConfig = {
      kinds: {
        order: {
          statuses: [
            {
              key: 'on-the-way',
              stage: 'confirmed',
              word: { vi: 'Đang giao', en: 'On its way' },
            },
          ],
          moves: [
            ['confirmed', 'on-the-way'],
            ['on-the-way', 'confirmed'],
          ],
        },
        request: { statuses: [], moves: [] },
      },
      rules: [],
    };
    openApp(`/orders/${order.id}`, {
      language: 'vi',
      override: (spied, original) => {
        runsAs(() => flow);
        // the order already stands at the company's status
        spied.ordersCopy.mockImplementation(async (day, version) => {
          const read = await original.ordersCopy(day, version);
          if (!read.changed) return read;
          const records = read.data.records.map((one) =>
            one.record.id === order.id
              ? { ...one, record: { ...one.record, status: 'on-the-way' } }
              : one,
          );
          return { ...read, data: { ...read.data, records } };
        });
      },
    });

    await waitFor(() => expect(chips()).toEqual(['Đang giao']));
    expect(await movesOf()).toEqual([URGENT]);
    await openMenu(vi.person.moreActs);
    expect(
      await screen.findByRole('menuitem', { name: backTo(vi.orders.state.confirmed) }),
    ).toBeTruthy();
  });

  it('own-statuses#8: a draft’s moves wait with the same hint as its confirm while something is typed, and are free again once nothing is', async () => {
    atWidth('wide');
    const typing = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
    const flow: FlowConfig = {
      kinds: {
        order: {
          statuses: [{ key: 'checked', stage: 'draft', word: { vi: 'Đã kiểm', en: 'Checked' } }],
          moves: [
            ['draft', 'checked'],
            ['checked', 'draft'],
          ],
        },
        request: { statuses: [], moves: [] },
      },
      rules: [],
    };
    openApp(`/orders/${typing.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: () => {
        runsAs(() => flow);
      },
    });
    const moveButton = async () =>
      within(await row()).getByRole<HTMLButtonElement>('button', { name: 'Chuyển sang Đã kiểm' });
    expect((await moveButton()).disabled).toBe(false);

    await user.type(await screen.findByLabelText(vi.orders.quantity), '7');

    await waitFor(async () => expect((await moveButton()).disabled).toBe(true));
    expect(within(await row()).getByText(vi.orders.saveFirst)).toBeTruthy();
    await user.clear(await screen.findByLabelText(vi.orders.quantity));
    await waitFor(async () => expect((await moveButton()).disabled).toBe(false));
    expect(within(await row()).queryByText(vi.orders.saveFirst)).toBeNull();
  });

  it('own-statuses#16: the driver is shown the delivery’s newer record when a move met it', async () => {
    atWidth('phone');
    openApp(`/my-deliveries/${mine.id}`, {
      as: TUNG,
      ownStatuses: true,
      language: 'vi',
      override: (spied, original) => {
        spied.moveDeliveryStatus.mockImplementationOnce(async (id) => {
          const copy = await original.deliveriesCopy(madeOn(mine.id)!, '');
          if (!copy.changed) throw new Error('the copy is sent');
          const found = copy.data.records.find((one) => one.record.id === id)!;
          // the office moved it on meanwhile
          return {
            kind: 'conflict',
            current: {
              ...found,
              v: demoId(9001),
              record: { ...found.record, status: 'left' },
            },
          };
        });
      },
    });
    await waitFor(() => expect(chips()).toEqual(['Chờ lấy hàng']));

    await user.click(within(await row()).getByRole('button', { name: 'Đã lấy hàng' }));
    await user.click(await screen.findByRole('button', { name: vi.orders.showTheirs }));

    await waitFor(() => expect(chips()).toEqual(['Đang giao']));
  });
});

describe('the story of an order and its delivery, on a phone', () => {
  const tung = DEMO_EMPLOYEES.find((one) => one.code === TUNG)!;
  const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;

  it('own-statuses#8: the office sends an order, the driver moves the delivery on and the order reads "Đang giao", Delivered gives "Hoàn tất" in the list, and the history says why', async () => {
    atWidth('phone');
    const { api, device } = openApp('/settings', {
      ownStatuses: true,
      language: 'vi',
      beside: (
        <>
          <Link to="/orders">orders</Link>
          <Link to={`/orders/${draft.id}`}>the order</Link>
        </>
      ),
    });
    const office = device.authId()!;
    const goTo = async (name: string) =>
      await user.click(await screen.findByRole('link', { name }));
    /** What a person does, as that person: the fake answers whoever the device holds. */
    const as = async <T,>(handle: string, act: () => Promise<T>) => {
      device.setAuthId(handle);
      try {
        return await act();
      } finally {
        device.setAuthId(office);
      }
    };
    const versionOf = async (day: string, id: string, copy: 'ordersCopy' | 'deliveriesCopy') => {
      const read = await api[copy](day, '');
      if (!read.changed) throw new Error('a copy held at no version is sent');
      return (read.data.records as { v: string; record: { id: string } }[]).find(
        (one) => one.record.id === id,
      )!.v;
    };

    // the office sends the draft to the driver
    const sent = await api.confirmOrder(draft.id, {
      id: newFiledId('deliveries', DEMO_TODAY, newId()),
      version: await versionOf(draft.day, draft.id, 'ordersCopy'),
      driverId: tung.id,
      day: DEMO_TODAY,
    });
    if (sent.kind !== 'done') throw new Error('the draft is sent');
    const delivery = sent.doc.request!;
    const listed = async () =>
      (await screen.findByRole('link', { name: new RegExp(draft.number) })).textContent;

    await goTo('orders');
    expect(await listed()).toContain('Chờ giao');

    // the driver moves the delivery on
    await as(`fake.session.${tung.id}`, async () =>
      api.moveDeliveryStatus(delivery.record.id, {
        version: await versionOf(DEMO_TODAY, delivery.record.id, 'deliveriesCopy'),
        status: 'left',
      }),
    );
    await goTo('the order');
    await waitFor(() => expect(chips()).toEqual(['Đang giao']));
    await goTo('orders');
    await waitFor(async () => expect(await listed()).toContain('Đang giao'));

    // the driver delivers
    await as(`fake.session.${tung.id}`, async () => {
      const asked = await api.askPhotoAddress(
        delivery.record.id,
        photoAddressRequestOf(DEMO_WALK_PROOF),
      );
      await api.putPhoto(asked.kind === 'address' ? asked.url : '', DEMO_WALK_PROOF);
      await api.deliver(delivery.record.id, {
        version: await versionOf(DEMO_TODAY, delivery.record.id, 'deliveriesCopy'),
      });
    });
    await goTo('the order');
    await waitFor(() => expect(chips()).toEqual(['Hoàn tất']));
    expect(screen.queryByRole('group', { name: vi.orders.statusMoves })).toBeNull();
    await user.click(await screen.findByRole('tab', { name: vi.history.title }));
    const titles = await screen.findAllByRole('heading', {
      name: /Chuyển sang|tự động|Đã giao/,
    });
    expect(titles.map((one) => one.textContent)).toEqual([
      'Hoàn tất, tự động sau khi giao',
      vi.history.order.delivered,
      'Đang giao, tự động theo phiếu giao hàng',
      'Chuyển sang Đang giao',
    ]);
  });
});

describe('the colour a company gives a status, on every screen of one order', () => {
  beforeEach(hideByWidthNow);

  /** The colour name of a chip: the one whose table values are its ground, none where it has no colour of the table's. */
  const hueOf = (chip: Element) => {
    const ground = /--badge-bg: (#[0-9a-f]+)/.exec(chip.getAttribute('style') ?? '')?.[1];
    return Object.entries(STATUS_COLOURS).find(([, values]) => values.tint === ground)?.[0] ?? '-';
  };
  /** The colour name of each chip a page draws. */
  const hues = () => [...document.querySelectorAll('[data-status]')].map(hueOf);

  it('status-colors#S7: an order’s page shows “Chờ giao” in its stage’s blue and, once moved, “Đang giao” in its step’s hue', async () => {
    openApp(`/orders/${order.id}`, { ownStatuses: 'hand', language: 'vi' });
    await waitFor(() => expect(chips()).toEqual(['Chờ giao']));
    expect(hues()).toEqual([STAGE_LOOKS['confirmed'].colour]);
    await user.click(within(await row()).getByRole('button', { name: 'Bắt đầu giao' }));
    await waitFor(() => expect(chips()).toEqual(['Đang giao']));
    expect(hues()).toEqual(['hue-3']);
  });

  it('status-colors#S7: the list and its quick view draw the order in its step’s hue', async () => {
    const full = DEMO_ORDERS.find((one) => one.id === order.id)!;
    const onTheWay = { ...full, status: 'on-the-way' };
    openApp('/orders', {
      as: 'EMP-0001',
      ownStatuses: 'hand',
      language: 'vi',
      override: (spied) => holdOrders(spied, [onTheWay]),
    });
    await user.click(await screen.findByRole('link', { name: order.number }));
    const sheet = await screen.findByRole('dialog');
    expect(hueOf(within(sheet).getByText('Đang giao').closest('[data-status]')!)).toBe('hue-3');
    expect(hues().filter((one) => one === 'hue-3')).toHaveLength(2);
  });

  it('status-colors#S7: the driver’s list holds a delivery at “Đang giao” under that step’s own tab, and a waiting card draws no chip', async () => {
    atWidth('phone');
    const onTheWay = { ...mine, status: 'left' };
    openApp('/my-deliveries', {
      as: TUNG,
      ownStatuses: true,
      language: 'vi',
      override: (spied) => holdRequests(spied, [onTheWay]),
    });
    // a waiting-stage delivery is told by its tab (the company's word for the step), never by a chip on its card
    const tab = await screen.findByRole('tab', { name: /^Đang giao/ });
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByText(onTheWay.number)).toBeTruthy();
    expect(chips()).toEqual([]);
  });
});
