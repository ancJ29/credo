import type { Line } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY, DEMO_WALK_PROOF } from '@credo/shared/demo';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, saves } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth } from '../../../tests/width';
import { unhurried } from '../../../tests/taps';
import { DICTIONARIES } from '../../i18n';

// a test presses faster than a hand: a foot's or a bar's second tap is held off
beforeEach(unhurried);

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const TUNG = 'EMP-0005';
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
const waiting = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === TUNG,
)!;

/** A company that names an act for the four steps a press of credo's lands on, each in both languages. */
const both = (vi: string, en: string) => ({ vi, en });
const cancelled = both('Đã hủy', 'Cancelled');
const acts: Line = {
  steps: [],
  confirmed: { word: both('Chờ giao', 'To deliver'), act: both('Chốt đơn', 'Lock it') },
  delivered: {
    note: { word: both('Đã giao', 'Delivered'), act: both('Đã trao hàng', 'Handed over') },
  },
  cancelled: {
    order: { word: cancelled, act: both('Bỏ đơn', 'Drop it') },
    note: { word: cancelled, act: both('Bỏ yêu cầu', 'Drop the request') },
  },
};
/** The company saved this line, the acts where none is given. */
const flowIs = (line: Line = acts) => saves(line);
const picture = () => {
  const bytes = Uint8Array.from(atob(DEMO_WALK_PROOF.split(',')[1]), (c) => c.charCodeAt(0));
  return new File([bytes], 'photo.png', { type: 'image/png' });
};

describe('credo’s own presses read the act the company named', () => {
  it('status-colors#S11: a confirmed order never given is sent in credo’s words, whatever the confirm is called', async () => {
    atWidth('phone');
    openApp(`/orders/${unsent.id}`, {
      as: LAN,
      language: 'vi',
      override: (spied, original, device) => {
        flowIs()(spied, original, device);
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
    const landing = (act: boolean): Line => ({
      ...acts,
      given: {
        order: {
          word: both('Đang giao', 'On its way'),
          ...(act ? { act: both('Giao', 'Deliver') } : {}),
        },
      },
    });
    const open = (act: boolean) =>
      openApp(`/orders/${unsent.id}`, {
        as: LAN,
        language: 'vi',
        override: (spied, original, device) => {
          flowIs(landing(act))(spied, original, device);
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

  it('status-colors#S12: a phone’s cancel row and sheet are titled by the act and name the record, its last press saying the act alone', async () => {
    atWidth('phone');
    const drawn = openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', override: flowIs() });

    await user.click(await screen.findByRole('button', { name: 'Bỏ đơn' }));
    await user.click(await screen.findByRole('radio', { name: words.orders.reasonChangedMind }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(
      sheet.getByRole('heading', { name: new RegExp(`^Bỏ đơn.*${draft.number}`) }),
    ).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Bỏ đơn' }));

    expect(drawn.api.cancelOrder).toHaveBeenCalledOnce();
  });

  it('status-colors#S12: after a cancel pressed by the act’s name, no message is drawn and the history line is credo’s own words, as without an act', async () => {
    atWidth('wide');
    const drawn = openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      override: (spied, original, device) => {
        flowIs()(spied, original, device);
        spied.orderHistory.mockResolvedValue({
          lines: [
            { id: 'c1', action: 'order.cancel', at: `${DEMO_TODAY}T09:00:00.000Z`, by: 'Tuấn' },
          ],
        });
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Bỏ đơn' }));
    await user.click(await screen.findByRole('radio', { name: words.orders.reasonChangedMind }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Bỏ đơn' }),
    );
    expect(drawn.api.cancelOrder).toHaveBeenCalledOnce();

    // a cancel just saved draws no line of its own: the order's state says it
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('status')).toBeNull();
    await user.click(await screen.findByRole('tab', { name: words.history.title }));
    expect(await screen.findByRole('heading', { name: 'Hủy đơn hàng' })).toBeTruthy();
    expect(screen.queryByText(/Bỏ đơn/)).toBeNull();
  });

  it('status-colors#S12: from 768 the order’s cancel card says the act, the question first, its window naming the record and its press the act', async () => {
    atWidth('wide');
    const drawn = openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', override: flowIs() });

    await user.click(await screen.findByRole('button', { name: 'Bỏ đơn' }));
    expect(drawn.api.cancelOrder).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('radio', { name: words.orders.reasonChangedMind }));
    const asked = within(screen.getByRole('dialog'));
    expect(
      asked.getByRole('heading', { name: new RegExp(`^Bỏ đơn.*${draft.number}`) }),
    ).toBeTruthy();
    await user.click(asked.getByRole('button', { name: 'Bỏ đơn' }));
    expect(drawn.api.cancelOrder).toHaveBeenCalledOnce();
  });

  it('status-colors#S11: a company that confirms first reads the act on its one press, and “Xác nhận đơn” where none is named', async () => {
    atWidth('wide');
    const withAct = openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', override: flowIs() });
    expect(await screen.findByRole('button', { name: 'Chốt đơn' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.confirmAlone })).toBeNull();
    withAct.unmount();

    openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', ownStatuses: 'warehouse' });
    expect(await screen.findByRole('button', { name: words.orders.confirmAlone })).toBeTruthy();
  });

  it('status-colors#S12: the office’s cancel of a delivery is titled by the act, naming the note, its last press saying the act alone', async () => {
    atWidth('wide');
    const drawn = openApp(`/deliveries/${waiting.id}`, {
      as: LAN,
      language: 'vi',
      override: flowIs(),
    });

    await user.click(await screen.findByRole('button', { name: 'Bỏ yêu cầu' }));
    await user.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    const asked = within(screen.getByRole('dialog'));
    expect(
      asked.getByRole('heading', { name: new RegExp(`^Bỏ yêu cầu.*${waiting.number}`) }),
    ).toBeTruthy();
    await user.click(asked.getByRole('button', { name: 'Bỏ yêu cầu' }));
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
      words.myDeliveries.notReported + words.myDeliveries.unsentAgain,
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
