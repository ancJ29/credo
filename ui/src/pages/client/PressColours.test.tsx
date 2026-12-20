import { DEFAULT_FLOW, type FlowConfig, STAGE_LOOKS } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY, DEMO_WALK_PROOF } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { flowTone } from '../../design-system/tokens';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const TUNG = 'EMP-0005';
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
const waiting = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === TUNG,
)!;

/** A company that gives a colour to the four steps a press of credo's lands on, naming no act: the button wears its status's own colour, as the badge does. */
const coloured: FlowConfig = {
  ...DEFAULT_FLOW,
  kinds: {
    order: {
      statuses: [
        {
          key: 'confirmed',
          stage: 'confirmed',
          word: { vi: 'Chờ giao', en: 'To deliver' },
          colour: 'hue-2',
        },
        {
          key: 'cancelled',
          stage: 'cancelled',
          word: { vi: 'Đã hủy', en: 'Cancelled' },
          colour: 'info',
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
          colour: 'hue-5',
        },
        {
          key: 'cancelled',
          stage: 'cancelled',
          word: { vi: 'Đã hủy', en: 'Cancelled' },
          colour: 'success',
        },
      ],
      moves: [],
    },
  },
};
/** The company's flow as the copy gives it, changed by `change`. */
const flowIs =
  (change: (flow: FlowConfig) => FlowConfig = () => coloured) =>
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
const colourOf = (button: HTMLElement) => button.getAttribute('data-colour');
const [CONFIRMED, CANCELLED] = [STAGE_LOOKS['confirmed'].colour, STAGE_LOOKS['cancelled'].colour];

describe('credo’s own presses wear the colour the company gave their button', () => {
  it('status-colors#S14: a phone’s filled confirm wears the confirm’s colour, its dialog’s main and a send of a confirmed order, which credo words alone, wear none', async () => {
    atWidth('phone');
    const drawn = openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', override: flowIs() });

    const confirm = await screen.findByRole('button', { name: words.orders.confirm });
    expect(colourOf(confirm)).toBe('hue-2');
    expect(confirm.getAttribute('data-look')).toBe('filled');
    await user.click(confirm);
    const dialog = within(await screen.findByRole('dialog'));
    // the window's own main press keeps the window's look: the colour is the page's press alone
    expect(
      dialog.getByRole('button', { name: words.orders.confirmSubmit }).hasAttribute('data-colour'),
    ).toBe(false);
    drawn.unmount();

    openApp(`/orders/${unsent.id}`, {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        flowIs()(spied, original);
        changeOrders(spied, original, (doc) => ({
          ...doc,
          record: { ...doc.record, confirmedOn: DEMO_TODAY, dropped: undefined },
        }));
      },
    });
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const sending = within(await screen.findByRole('dialog'));
    expect(
      sending.getByRole('button', { name: words.orders.confirmSubmit }).hasAttribute('data-colour'),
    ).toBe(false);
  });

  it('status-colors#S16: a phone’s cancel row wears the colour, and the sheet’s question keeps its red last press', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', override: flowIs() });

    const row = await screen.findByRole('button', { name: words.orders.cancelOrder });
    expect(colourOf(row)).toBe('info');
    await user.click(row);
    await user.click(await screen.findByRole('radio', { name: words.orders.reasonChangedMind }));
    const sheet = within(await screen.findByRole('dialog'));
    const last = sheet.getByRole('button', {
      name: words.orders.cancelOrderConfirm.replace('{{number}}', draft.number),
    });
    expect(last.hasAttribute('data-colour')).toBe(false);
    expect(last.getAttribute('style') ?? '').toContain('--mantine-color-danger-');
  });

  it('status-colors#S14: from 768 the confirm’s press is filled in its colour, and the cancel’s first press is outlined in its own while its question and last press keep their look', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', override: flowIs() });

    const confirm = await screen.findByRole('button', { name: words.orders.confirm });
    expect(colourOf(confirm)).toBe('hue-2');
    expect(confirm.getAttribute('data-look')).toBe('filled');
    await user.click(confirm);
    expect(
      within(await screen.findByRole('dialog'))
        .getByRole('button', { name: words.orders.confirmSubmit })
        .hasAttribute('data-colour'),
    ).toBe(false);
    await user.click(screen.getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const cancel = await screen.findByRole('button', { name: words.orders.cancelOrder });
    expect(colourOf(cancel)).toBe('info');
    expect(cancel.getAttribute('data-look')).toBe('outline');
    await user.click(cancel);
    const last = await screen.findByRole('button', {
      name: words.orders.cancelOrderConfirm.replace('{{number}}', draft.number),
    });
    expect(last.hasAttribute('data-colour')).toBe(false);
    expect(last.getAttribute('data-variant')).toBe('filled');
    expect(last.getAttribute('style') ?? '').toContain('--mantine-color-danger-');
  });

  it('status-colors#S14: a company that confirms first has its one press in the colour', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, {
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
              one.key === 'confirmed' ? { ...one, colour: 'hue-7' as const } : one,
            ),
          },
        },
      })),
    });
    expect(colourOf(await screen.findByRole('button', { name: words.orders.confirmAlone }))).toBe(
      'hue-7',
    );
  });

  it('status-colors#S14: the office’s cancel of a delivery wears its colour on the first press only', async () => {
    atWidth('wide');
    openApp(`/deliveries/${waiting.id}`, { as: LAN, language: 'vi', override: flowIs() });

    const cancel = await screen.findByRole('button', { name: words.orders.cancelRequest });
    expect(colourOf(cancel)).toBe('success');
    await user.click(cancel);
    await user.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    const last = screen.getByRole('button', {
      name: words.orders.cancelNoteConfirm,
    });
    expect(last.hasAttribute('data-colour')).toBe(false);
  });

  it('status-colors#S14: the driver’s delivered press wears its colour, and “Không giao được” and the photo presses keep the page’s look', async () => {
    atWidth('phone');
    openApp(`/my-deliveries/${waiting.id}`, {
      as: TUNG,
      language: 'vi',
      cue: 'deliver:503',
      override: flowIs(),
    });

    await user.upload(await screen.findByLabelText(words.myDeliveries.photoField), picture());
    const send = await screen.findByRole('button', { name: words.myDeliveries.send });
    // the driver's page draws its presses as its own tones: the delivered press carries the company's colour as its ground
    expect(send.getAttribute('data-tone')).toBe('success');
    expect(send.getAttribute('style') ?? '').toContain(`--button-bg: ${flowTone('hue-5')?.solid}`);
    const retake = screen.getByRole('button', { name: words.myDeliveries.addPhoto });
    expect(retake.getAttribute('data-tone')).toBe('plain');
    expect(retake.getAttribute('style') ?? '').not.toContain(
      `--button-bg: ${flowTone('hue-5')?.solid}`,
    );
    // the failed press keeps the page’s look: no colour of the company’s, its own danger tone
    await user.click(screen.getByRole('button', { name: words.myDeliveries.fail }));
    const fail = await screen.findByRole('button', { name: words.myDeliveries.failMain });
    expect(fail.getAttribute('data-tone')).toBe('danger');
    expect(fail.hasAttribute('data-colour')).toBe(false);
    expect(fail.getAttribute('style') ?? '').not.toContain('--credo-dept');
    expect(fail.getAttribute('style') ?? '').not.toContain(
      `--button-bg: ${flowTone('hue-5')?.solid}`,
    );
  });

  it('status-colors#S14: with no colour given a press wears its stage’s own colour, as its badge does', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', bareFlow: true });
    expect(colourOf(await screen.findByRole('button', { name: words.orders.cancelOrder }))).toBe(
      CANCELLED,
    );
    expect(colourOf(screen.getByRole('button', { name: words.orders.confirm }))).toBe(CONFIRMED);
  });
});
