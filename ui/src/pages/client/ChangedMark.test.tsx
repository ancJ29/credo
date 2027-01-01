import type { DeliveryRequest } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { holdRequests } from '../../../tests/deliveries';
import { openApp, person } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { unhurried } from '../../../tests/taps';
import { DICTIONARIES } from '../../i18n';
import type { KeyValue } from '../../copies';
import { memoryKeyValue, queued } from '../../heldPhotos';

// a test presses faster than a hand: a foot's or a bar's second tap is held off
beforeEach(unhurried);

const TUNG = 'EMP-0005';
const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const [first, second] = DEMO_DELIVERIES.filter((one) => one.driver.code === TUNG).map(
  (one): DeliveryRequest => {
    const { status: _status, deliveredAt: _at, cancelReason: _why, ...rest } = one;
    return { ...rest, state: 'waiting', day: DEMO_TODAY };
  },
);
/** A note changed at `at`: its day, its goods or both. */
const changed = (note: DeliveryRequest, at: number, ...parts: ('day' | 'goods')[]) => ({
  ...note,
  corrected: { at, by: 'An', what: Object.fromEntries(parts.map((part) => [part, at])) },
});

/** The app at `path` as the driver, on these notes, the company marking changed ones unless `on` is false. */
function open(
  path: string,
  notes: DeliveryRequest[],
  { on = true, heldStore = memoryKeyValue() }: { on?: boolean; heldStore?: KeyValue | null } = {},
) {
  cleanup();
  return openApp(path, {
    as: TUNG,
    language: 'vi',
    ...(heldStore ? { heldStore } : {}),
    override: (spied, original) => {
      holdRequests(spied, notes);
      spied.getConfig.mockImplementation(async () => {
        const read = await original.getConfig();
        return { ...read, config: { ...read.config, changedMark: on } };
      });
    },
  });
}

const cards = () => screen.findAllByTestId('driver-card');
const marks = (within_: HTMLElement = document.body) =>
  [...within_.querySelectorAll('[data-mark="changed"]')].map((one) => one.textContent);
const back = async () =>
  (
    await within(screen.getByRole('main')).findAllByRole('link', {
      name: words.myDeliveries.back,
    })
  )[0];
const goodsHead = () => screen.findByRole('heading', { name: words.myDeliveries.goods });
/** The day line of a note's page, where the mark of a moved day stands. */
const dayLine = () => screen.getByText(/^Giao hôm nay/);

describe('the mark of a note changed since its driver last opened it', () => {
  it('is on the list until the note is opened, stays on the page until it is left, and is back after a newer change', async () => {
    atWidth('phone');
    const heldStore = memoryKeyValue();
    open('/my-deliveries', [changed(first, 10, 'goods')], { heldStore });
    await waitFor(async () =>
      expect(marks((await cards())[0])).toEqual([words.myDeliveries.changedMark]),
    );

    await user.click((await cards())[0]);

    await goodsHead();
    await waitFor(() => expect(marks()).toEqual([words.myDeliveries.changedMark]));
    expect((await goodsHead()).parentElement!.querySelector('[data-mark="changed"]')).toBeTruthy();
    await user.click(await back());
    await cards();
    await waitFor(() => expect(marks()).toEqual([]));

    open('/my-deliveries', [changed(first, 20, 'day')], { heldStore });
    await waitFor(async () =>
      expect(marks((await cards())[0])).toEqual([words.myDeliveries.changedMark]),
    );
    await user.click((await cards())[0]);
    await goodsHead();
    await waitFor(() => expect(marks()).toEqual([words.myDeliveries.changedMark]));
    expect(dayLine().parentElement!.querySelector('[data-mark="changed"]')).toBeTruthy();
    expect((await goodsHead()).parentElement!.querySelector('[data-mark="changed"]')).toBeNull();
  });

  it('is on the home’s big card and its row', async () => {
    atWidth('phone');
    open('/', [changed(first, 10, 'day'), changed(second, 10, 'goods')]);
    await waitFor(() =>
      expect(marks()).toEqual([words.myDeliveries.changedMark, words.myDeliveries.changedMark]),
    );
  });

  it('is in the quick view until it is closed, which is a seeing too', async () => {
    atWidth('rows');
    open('/my-deliveries', [changed(first, 10, 'day', 'goods')]);
    await waitFor(async () =>
      expect(marks((await cards())[0])).toEqual([words.myDeliveries.changedMark]),
    );

    await user.click((await cards())[0]);

    const sheet = await screen.findByRole('dialog');
    await waitFor(() =>
      expect(marks(sheet)).toEqual([
        words.myDeliveries.changedMark,
        words.myDeliveries.changedMark,
      ]),
    );
    await user.click(within(sheet).getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(marks()).toEqual([]));
  });

  it('is cleared for the visit where the device keeps no store', async () => {
    atWidth('phone');
    open('/my-deliveries', [changed(first, 10, 'goods')], { heldStore: null });
    await waitFor(async () =>
      expect(marks((await cards())[0])).toEqual([words.myDeliveries.changedMark]),
    );
    await user.click((await cards())[0]);
    await waitFor(() => expect(marks()).toEqual([words.myDeliveries.changedMark]));
    await user.click(await back());
    await cards();
    await waitFor(() => expect(marks()).toEqual([]));
  });

  it('stands on every changed note where the device refuses its store', async () => {
    atWidth('phone');
    const refuse = () => Promise.reject(new Error('refused'));
    open('/my-deliveries', [changed(first, 10, 'goods')], {
      heldStore: { get: refuse, set: refuse, del: refuse, keys: refuse },
    });
    await waitFor(async () =>
      expect(marks((await cards())[0])).toEqual([words.myDeliveries.changedMark]),
    );
    await user.click((await cards())[0]);
    await goodsHead();
    await waitFor(() => expect(marks()).toEqual([words.myDeliveries.changedMark]));
    await user.click(await back());
    await waitFor(async () =>
      expect(marks((await cards())[0])).toEqual([words.myDeliveries.changedMark]),
    );
  });

  it('keeps nothing of what was opened on the device after a sign-out', async () => {
    const heldStore = memoryKeyValue();
    const seen = async () => (await heldStore.keys()).filter((key) => key.startsWith('seen|'));
    open('/my-deliveries', [changed(first, 10, 'goods')], { heldStore });
    await waitFor(async () =>
      expect(marks((await cards())[0])).toEqual([words.myDeliveries.changedMark]),
    );
    await user.click((await cards())[0]);
    await waitFor(async () => expect(await seen()).toHaveLength(1));
    const sheet = await screen.findByRole('dialog');
    await user.click(within(sheet).getByRole('button', { name: words.parts.close }));

    await user.click(screen.getByRole('button', { name: person(TUNG).name }));
    await user.click(screen.getByRole('menuitem', { name: words.user.signOut }));

    await waitFor(async () => expect(await seen()).toEqual([]));
  });

  it('is nowhere for a company that turned it off', async () => {
    atWidth('phone');
    const heldStore = memoryKeyValue();
    open('/my-deliveries', [changed(first, 10, 'day', 'goods')], { on: false, heldStore });
    const [card] = await cards();
    // what was opened is read from the device after the list is drawn: the marks would come with it. A turn queued
    // on the same store is answered after that read
    const answered = () => act(() => queued(heldStore, () => Promise.resolve(), undefined));
    await answered();
    expect(marks(card)).toEqual([]);
    await user.click(card);
    await goodsHead();
    await answered();
    expect(marks()).toEqual([]);
  });
});
