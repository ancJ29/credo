import { DEFAULT_LINE } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { byRoot, openApp, type Spied } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import type { DeviceStore } from '../../device';
import { DICTIONARIES } from '../../i18n';

// a test presses faster than a hand: a foot's or a bar's second tap is held off
beforeEach(unhurried);

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const DRIVER = 'EMP-0005';
const waiting = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === DRIVER,
)!;
const START = DEFAULT_LINE.left!.note.act!.vi;
const PHOTO = words.myDeliveries.deliver;

const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp(`/my-deliveries/${waiting.id}`, { as: DRIVER, language: 'vi', ...options });
const bar = () => within(screen.getByTestId('bottom-bar'));
/** Every button of that name on the page, the foot's included. */
const buttons = (name: string) => screen.queryAllByRole('button', { name });
const inFoot = (name: string) => bar().queryByRole('button', { name }) !== null;
const startAtFoot = () =>
  waitFor(() => {
    expect(buttons(START)).toHaveLength(1);
    expect(inFoot(START)).toBe(true);
    expect(buttons(PHOTO)).toHaveLength(1);
    expect(inFoot(PHOTO)).toBe(false);
  });
/** The page as it is without a start at the foot: the photo there. */
const photoAtFoot = () => {
  expect(buttons(PHOTO)).toHaveLength(1);
  expect(inFoot(PHOTO)).toBe(true);
};
const picture = () => new File(['x'], 'shot.jpg', { type: 'image/jpeg' });

describe('the driver’s foot on a waiting note', () => {
  it.each(['phone', 'rows', 'wide'] as const)(
    'fills the start there, the photo plain in the page, then the photo once started (%s)',
    async (width) => {
      atWidth(width);
      const { api } = open();
      await screen.findByRole('button', { name: START });
      await startAtFoot();

      await user.click(screen.getByRole('button', { name: START }));

      await waitFor(() => expect(buttons(START)).toHaveLength(0));
      expect(api.moveDeliveryStatus).toHaveBeenCalledExactlyOnceWith(waiting.id, {
        version: expect.any(String) as string,
        status: 'left',
      });
      photoAtFoot();
    },
  );

  it('keeps the photo pressable before the start, and leaves the foot to a photo held', async () => {
    atWidth('wide');
    open();
    await screen.findByRole('button', { name: START });
    await startAtFoot();
    await user.click(screen.getByRole('button', { name: PHOTO }));
    await user.upload(screen.getByLabelText(words.myDeliveries.photoField), picture());

    await screen.findByRole('button', { name: words.myDeliveries.send });
    expect(inFoot(words.myDeliveries.send)).toBe(true);
    // the start stands in the page, once
    expect(buttons(START)).toHaveLength(1);
    expect(inFoot(START)).toBe(false);
  });

  it('takes the start from the page while a photo is held, and shows the newer note a press met', async () => {
    atWidth('phone');
    const { api } = open({
      override: (spied: Spied, original: Api) =>
        spied.moveDeliveryStatus.mockImplementationOnce(async (id, request) => {
          const theirs = await original.moveDeliveryStatus(id, request);
          if (theirs.kind !== 'done') throw new Error('their press was made');
          return { kind: 'conflict', current: theirs.doc };
        }),
    });
    await screen.findByRole('button', { name: START });
    await user.upload(screen.getByLabelText(words.myDeliveries.photoField), picture());
    await screen.findByRole('button', { name: words.myDeliveries.send });

    await user.click(screen.getByRole('button', { name: START }));
    await user.click(await screen.findByRole('button', { name: words.orders.showTheirs }));

    await waitFor(() => expect(buttons(START)).toHaveLength(0));
    expect(inFoot(words.myDeliveries.send)).toBe(true);
    expect(api.moveDeliveryStatus).toHaveBeenCalledOnce();
  });

  it('takes the start from the page while a photo is held', async () => {
    atWidth('wide');
    const { api } = open();
    await screen.findByRole('button', { name: START });
    await user.upload(screen.getByLabelText(words.myDeliveries.photoField), picture());
    await screen.findByRole('button', { name: words.myDeliveries.send });

    await user.click(screen.getByRole('button', { name: START }));

    await waitFor(() => expect(buttons(START)).toHaveLength(0));
    expect(api.moveDeliveryStatus).toHaveBeenCalledOnce();
  });

  it('leaves the foot to “Không giao được” while its reasons are open', async () => {
    atWidth('phone');
    open();
    await screen.findByRole('button', { name: START });
    await user.click(screen.getByRole('button', { name: words.myDeliveries.fail }));

    expect(inFoot(words.myDeliveries.failMain)).toBe(true);
    expect(buttons(START)).toHaveLength(0);
  });

  it('says a start that failed under the page’s buttons, and drops it at the next step', async () => {
    atWidth('phone');
    open({
      override: (spied: Spied, original: Api) =>
        spied.moveDeliveryStatus
          .mockRejectedValueOnce(new ApiError(503))
          .mockImplementation((id, request) => original.moveDeliveryStatus(id, request)),
    });
    await screen.findByRole('button', { name: START });
    await user.click(screen.getByRole('button', { name: START }));
    expect(await screen.findByText(words.orders.statusMoveFailed)).toBeTruthy();
    await startAtFoot();

    await user.click(screen.getByRole('button', { name: START }));

    await waitFor(() => expect(buttons(START)).toHaveLength(0));
    expect(screen.queryByText(words.orders.statusMoveFailed)).toBeNull();
  });

  it('says a start that failed once, at the foot and again in the page', async () => {
    atWidth('phone');
    open({
      override: (spied: Spied) => spied.moveDeliveryStatus.mockRejectedValue(new ApiError(503)),
    });
    await screen.findByRole('button', { name: START });
    await user.click(screen.getByRole('button', { name: START }));
    await screen.findByText(words.orders.statusMoveFailed);
    await user.upload(screen.getByLabelText(words.myDeliveries.photoField), picture());
    await screen.findByRole('button', { name: words.myDeliveries.send });

    await user.click(screen.getByRole('button', { name: START }));

    await screen.findByText(words.orders.statusMoveFailed);
    expect(screen.getAllByText(words.orders.statusMoveFailed)).toHaveLength(1);
  });

  it('keeps the report waiting while the start is unanswered, the photo held, then sends it', async () => {
    atWidth('phone');
    let answer = () => {};
    const { api } = open({
      override: (spied: Spied, original: Api) =>
        spied.moveDeliveryStatus.mockImplementationOnce(
          (id, request) =>
            new Promise((done) => {
              answer = () => done(original.moveDeliveryStatus(id, request));
            }),
        ),
    });
    await screen.findByRole('button', { name: START });
    await user.click(screen.getByRole('button', { name: START }));
    await user.upload(screen.getByLabelText(words.myDeliveries.photoField), picture());
    const send = () => screen.getByRole('button', { name: words.myDeliveries.send });
    await screen.findByRole('button', { name: words.myDeliveries.send });
    expect(send().hasAttribute('disabled')).toBe(true);
    // the start in the page is the same press, under way
    await user.click(screen.getByRole('button', { name: START }));
    expect(api.moveDeliveryStatus).toHaveBeenCalledOnce();

    answer();

    await waitFor(() => expect(buttons(START)).toHaveLength(0));
    await waitFor(() => expect(send().hasAttribute('disabled')).toBe(false));
    await user.click(send());
    await waitFor(() => expect(api.deliver).toHaveBeenCalledOnce());
    expect(
      await screen.findByText(new RegExp(words.orders.deliveredAt.split('{{')[0])),
    ).toBeTruthy();
  });

  it('drops what a failed start said once the delivery is reported', async () => {
    atWidth('phone');
    open({
      override: (spied: Spied) => spied.moveDeliveryStatus.mockRejectedValue(new ApiError(503)),
    });
    await screen.findByRole('button', { name: START });
    await user.click(screen.getByRole('button', { name: START }));
    await screen.findByText(words.orders.statusMoveFailed);
    await user.upload(screen.getByLabelText(words.myDeliveries.photoField), picture());

    await user.click(await screen.findByRole('button', { name: words.myDeliveries.send }));

    await screen.findByText(new RegExp(words.orders.deliveredAt.split('{{')[0]));
    expect(screen.queryByText(words.orders.statusMoveFailed)).toBeNull();
  });

  it('keeps the start waiting while the report is being sent', async () => {
    atWidth('wide');
    const { api } = open({
      override: (spied: Spied) => spied.askPhotoAddress.mockReturnValue(new Promise(() => {})),
    });
    await screen.findByRole('button', { name: START });
    await user.upload(screen.getByLabelText(words.myDeliveries.photoField), picture());
    await user.click(await screen.findByRole('button', { name: words.myDeliveries.send }));

    await user.click(screen.getByRole('button', { name: START }));

    expect(api.moveDeliveryStatus).not.toHaveBeenCalled();
  });

  it('shows the newer note where someone saved first', async () => {
    atWidth('phone');
    const { api } = open({
      override: (spied: Spied, original: Api) =>
        spied.moveDeliveryStatus.mockImplementationOnce(async (id, request) => {
          // somebody else made the same press first
          const theirs = await original.moveDeliveryStatus(id, request);
          if (theirs.kind !== 'done') throw new Error('their press was made');
          return { kind: 'conflict', current: theirs.doc };
        }),
    });
    await screen.findByRole('button', { name: START });
    await user.click(screen.getByRole('button', { name: START }));

    await user.click(await screen.findByRole('button', { name: words.orders.showTheirs }));

    await waitFor(() => expect(buttons(START)).toHaveLength(0));
    expect(screen.queryByText(words.orders.conflict)).toBeNull();
    photoAtFoot();
    expect(api.moveDeliveryStatus).toHaveBeenCalledOnce();
  });

  it('fills the foot in the app’s own tone where the company gave the start no colour', async () => {
    atWidth('phone');
    const { word, act } = DEFAULT_LINE.left!.note;
    const line = { ...DEFAULT_LINE, left: { ...DEFAULT_LINE.left!, note: { word, act } } };
    open({
      override: (_spied: Spied, original: Api, device: DeviceStore) =>
        void byRoot(device, () => original.saveFlowSetup({ line, version: null })),
    });
    await screen.findByRole('button', { name: START });
    await startAtFoot();
    expect(screen.getByRole('button', { name: START }).getAttribute('data-tone')).toBe('main');
  });

  it('is as it was where the company’s line has no start', async () => {
    atWidth('phone');
    open({ plain: true });
    await screen.findByRole('button', { name: PHOTO });
    photoAtFoot();
  });
});
