import { DEFAULT_FLOW, type FlowConfig } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY, DEMO_WALK_PROOF } from '@credo/shared/demo';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
/** The give window's title is read with the order under it, so its name is read by its start. */
const giveTitle = new RegExp(`^${words.orders.confirmSubmit}`);
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const TUNG = 'EMP-0005';
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
const waiting = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === TUNG,
)!;

/** A company that names an act for the four steps a press of credo's lands on, each in both languages. */
const acts: FlowConfig = {
  ...DEFAULT_FLOW,
  kinds: {
    order: {
      statuses: [
        {
          key: 'confirmed',
          stage: 'confirmed',
          word: { vi: 'Chờ giao', en: 'To deliver' },
          act: { vi: 'Chốt đơn', en: 'Lock it' },
        },
        {
          key: 'cancelled',
          stage: 'cancelled',
          word: { vi: 'Đã hủy', en: 'Cancelled' },
          act: { vi: 'Bỏ đơn', en: 'Drop it' },
        },
      ],
      moves: [],
    },
    request: {
      statuses: [
        {
          key: 'delivered',
          stage: 'delivered',
          word: { vi: 'Đã giao', en: 'Delivered' },
          act: { vi: 'Đã trao hàng', en: 'Handed over' },
        },
        {
          key: 'cancelled',
          stage: 'cancelled',
          word: { vi: 'Đã hủy', en: 'Cancelled' },
          act: { vi: 'Bỏ yêu cầu', en: 'Drop the request' },
        },
      ],
      moves: [],
    },
  },
};
/** The company's flow as the copy gives it, changed by `change`. */
const flowIs =
  (change: (flow: FlowConfig) => FlowConfig = () => acts) =>
  (spied: Spied, original: Api) => {
    spied.listFieldsCopy.mockImplementation(async (version) => {
      const read = await original.listFieldsCopy(version);
      return read.changed
        ? { ...read, data: { ...read.data, flow: change(read.data.flow ?? DEFAULT_FLOW) } }
        : read;
    });
  };
const picture = () => {
  const bytes = Uint8Array.from(atob(DEMO_WALK_PROOF.split(',')[1]), (c) => c.charCodeAt(0));
  return new File([bytes], 'photo.png', { type: 'image/png' });
};

describe('credo’s own presses read the act the company named', () => {
  it('status-colors#S11: a phone offers the draft’s confirm as the act, whose dialog is titled in credo’s words and keeps its own press, and the sends keep credo’s words', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', override: flowIs() });

    await user.click(await screen.findByRole('button', { name: 'Chốt đơn' }));
    const dialog = within(await screen.findByRole('dialog'));
    // the press that opens the window is the company's act; the window is titled in credo's words
    expect(dialog.getByRole('heading', { name: giveTitle })).toBeTruthy();
    expect(dialog.queryByRole('heading', { name: 'Chốt đơn' })).toBeNull();
    const submit = dialog.getByRole('button', { name: words.orders.confirmSubmit });
    expect(submit).toBeTruthy();
    // credo's own word is the window's press alone (it has the confirm's word too): the page's press is the company's
    expect(screen.queryAllByRole('button', { name: words.orders.confirm })).toEqual([submit]);
  });

  it('status-colors#S11: a confirmed order never given is sent in credo’s words, whatever the confirm is called', async () => {
    atWidth('phone');
    openApp(`/orders/${unsent.id}`, {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        flowIs()(spied, original);
        // confirmed on a day, and never given to a driver
        changeOrders(spied, original, (doc) => ({
          ...doc,
          record: { ...doc.record, confirmedOn: DEMO_TODAY, dropped: undefined },
        }));
      },
    });

    expect(await screen.findByRole('button', { name: words.orders.confirm })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Chốt đơn' })).toBeNull();
  });

  it('given-status#10: a confirmed order never given is given by the act of the step the company’s give lands on, and the window’s press says it; a given step with no act keeps credo’s words', async () => {
    atWidth('phone');
    const landing =
      (act: boolean) =>
      (flow: FlowConfig): FlowConfig => ({
        ...acts,
        kinds: {
          ...acts.kinds,
          order: {
            ...acts.kinds.order,
            statuses: [
              ...acts.kinds.order.statuses,
              {
                key: 'on-the-way',
                stage: 'confirmed',
                word: { vi: 'Đang giao', en: 'On its way' },
                ...(act ? { act: { vi: 'Giao', en: 'Deliver' } } : {}),
              },
            ],
            given: 'on-the-way',
          },
        },
        rules: flow.rules,
      });
    const open = (act: boolean) =>
      openApp(`/orders/${unsent.id}`, {
        as: LAN,
        language: 'vi',
        override: (spied, original) => {
          flowIs(landing(act))(spied, original);
          changeOrders(spied, original, (doc) => ({
            ...doc,
            record: { ...doc.record, confirmedOn: DEMO_TODAY, dropped: undefined },
          }));
        },
      });
    open(true);
    expect(screen.queryByRole('button', { name: words.orders.confirm })).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Giao' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('button', { name: 'Giao' })).toBeTruthy();
    expect(dialog.queryByRole('button', { name: words.orders.confirmSubmit })).toBeNull();
    cleanup();

    open(false);
    expect(await screen.findByRole('button', { name: words.orders.confirm })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Giao' })).toBeNull();
  });

  it('status-colors#S12: a phone’s cancel row and sheet are titled by the act, and its last press says the act and the number', async () => {
    atWidth('phone');
    const drawn = openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', override: flowIs() });

    await user.click(await screen.findByRole('button', { name: 'Bỏ đơn' }));
    await user.click(await screen.findByRole('radio', { name: words.orders.reasonChangedMind }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.getByRole('heading', { name: 'Bỏ đơn' })).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: `Bỏ đơn ${draft.number}` }));

    expect(drawn.api.cancelOrder).toHaveBeenCalledOnce();
  });

  it('status-colors#S12: after a cancel pressed by the act’s name, the message and the history line are credo’s own words, as without an act', async () => {
    atWidth('wide');
    const drawn = openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        flowIs()(spied, original);
        spied.orderHistory.mockResolvedValue({
          lines: [
            { id: 'c1', action: 'order.cancel', at: `${DEMO_TODAY}T09:00:00.000Z`, by: 'Tuấn' },
          ],
        });
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Bỏ đơn' }));
    await user.click(await screen.findByRole('radio', { name: words.orders.reasonChangedMind }));
    await user.click(await screen.findByRole('button', { name: `Bỏ đơn ${draft.number}` }));
    expect(drawn.api.cancelOrder).toHaveBeenCalledOnce();

    expect((await screen.findByRole('status')).textContent).toBe('Đã hủy đơn hàng.');
    await user.click(await screen.findByRole('tab', { name: words.history.title }));
    expect(await screen.findByRole('heading', { name: 'Hủy đơn hàng' })).toBeTruthy();
    expect(screen.queryByText(/Bỏ đơn/)).toBeNull();
  });

  it('status-colors#S12: from 768 the order’s confirm opens a dialog titled in credo’s words, and its cancel card says it, the question first and its press with the number', async () => {
    atWidth('wide');
    const drawn = openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', override: flowIs() });

    // the confirm's press, the company's act, opens one dialog, titled in credo's words
    await user.click(await screen.findByRole('button', { name: 'Chốt đơn' }));
    expect(
      within(await screen.findByRole('dialog')).getByRole('heading', {
        name: giveTitle,
      }),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(await screen.findByRole('button', { name: 'Bỏ đơn' }));
    expect(drawn.api.cancelOrder).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('radio', { name: words.orders.reasonChangedMind }));
    await user.click(await screen.findByRole('button', { name: `Bỏ đơn ${draft.number}` }));
    expect(drawn.api.cancelOrder).toHaveBeenCalledOnce();
  });

  it('status-colors#S11: a company that confirms first reads the act on its one press, and “Xác nhận đơn” where none is named', async () => {
    atWidth('wide');
    const withAct = openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      ownStatuses: 'warehouse',
      override: flowIs((flow) => ({
        ...flow,
        kinds: {
          ...flow.kinds,
          order: {
            ...flow.kinds.order,
            statuses: flow.kinds.order.statuses.map((one) =>
              one.key === 'confirmed' ? { ...one, act: { vi: 'Chốt đơn', en: 'Lock it' } } : one,
            ),
          },
        },
      })),
    });
    expect(await screen.findByRole('button', { name: 'Chốt đơn' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.confirmAlone })).toBeNull();
    withAct.unmount();

    openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', ownStatuses: 'warehouse' });
    expect(await screen.findByRole('button', { name: words.orders.confirmAlone })).toBeTruthy();
  });

  it('status-colors#S12: the office’s cancel of a delivery is titled by the act, its last press saying the act and the number', async () => {
    atWidth('wide');
    const drawn = openApp(`/deliveries/${waiting.id}`, {
      as: LAN,
      language: 'vi',
      override: flowIs(),
    });

    await user.click(await screen.findByRole('button', { name: 'Bỏ yêu cầu' }));
    await user.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    await user.click(screen.getByRole('button', { name: `Bỏ yêu cầu ${waiting.number}` }));
    expect(drawn.api.cancelDelivery).toHaveBeenCalledOnce();
  });

  it('status-colors#S11: the driver’s delivered press says the act, a failed send and its retry say credo’s words, and “Không giao được” keeps them', async () => {
    atWidth('phone');
    openApp(`/my-deliveries/${waiting.id}`, {
      as: TUNG,
      language: 'vi',
      cue: 'deliver:503',
      override: flowIs(),
    });

    await user.upload(await screen.findByLabelText(words.myDeliveries.photoField), picture());
    await user.click(await screen.findByRole('button', { name: 'Đã trao hàng' }));

    // a send that failed says so in credo's words, and its retry is “Gửi lại”, not the act
    expect((await screen.findByRole('alert')).textContent).toBe(
      words.myDeliveries.unsent + words.myDeliveries.unsentText,
    );
    expect(await screen.findByRole('button', { name: words.myDeliveries.resend })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.myDeliveries.send })).toBeNull();
    expect(screen.getAllByText(words.myDeliveries.fail).length).toBeGreaterThan(0);
  });

  it('status-colors#S11: with no act named every press reads credo’s words, as before', async () => {
    atWidth('phone');
    openApp(`/my-deliveries/${waiting.id}`, { as: TUNG, language: 'vi' });

    await user.upload(await screen.findByLabelText(words.myDeliveries.photoField), picture());
    expect(await screen.findByRole('button', { name: words.myDeliveries.send })).toBeTruthy();
  });
});
