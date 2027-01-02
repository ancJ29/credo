import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { named } from '../../../tests/choose';
import { changeCopy, openApp, type Spied } from '../../../tests/open';
import { dayPills, pickRow, pressBox } from '../../../tests/pickSheet';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { unhurried } from '../../../tests/taps';

const words = DICTIONARIES.vi;

/** The give window is titled by the act and the order it is for, so its name is read by its start. */
const giveTitle = new RegExp(`^${words.orders.confirm}`);

/** The give window's own press: the page's press under it has the same name, so it is read inside the window. */
const giveSubmit = () =>
  within(screen.getByRole('dialog', { name: giveTitle })).getByRole<HTMLButtonElement>('button', {
    name: words.orders.confirmSubmit,
  });
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const DRIVER = 'Võ Thanh Tùng';
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;

/** The company's staff as the page reads it, cut to the people named by code. */
const only =
  (...codes: string[]) =>
  (spied: Spied, original: Api) =>
    changeCopy(spied, original, (data) => ({
      ...data,
      people: data.people.filter(({ employee }) => codes.includes(employee.code)),
    }));
const pressConfirm = async () =>
  user.click(await screen.findByRole('button', { name: words.orders.confirm }));
const box = () => screen.findByRole<HTMLInputElement>('combobox', { name: words.orders.driver });
/** The give window opens below 1024 with no box and no act focused (`quiet`): no box's list over the day, no keyboard. The window's own cross may hold the focus. */
const nothingFocused = () => {
  const window = screen.getByRole('dialog');
  const on = document.activeElement;
  return (
    !on ||
    on === window ||
    !window.contains(on) ||
    on === within(window).getByRole('button', { name: words.parts.close })
  );
};

/** The driver's box of a phone, pressed and never typed: its sheet is its list. */
const press = () => pressBox(words.orders.driver);
const sheetShut = () =>
  expect(screen.queryByRole('dialog', { name: words.orders.driver })).toBeNull();

const turnTo = (width: 'wide' | 'phone') => {
  act(() => {
    atWidth(width);
  });
};

// a test presses faster than a hand: a foot's second tap is held off
beforeEach(unhurried);

describe('the window that gives an order on a phone, with one person who can deliver', () => {
  it('holds her name in the box, opens with nothing focused and no list open', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      confirmed: true,
      override: only('EMP-0005'),
    });

    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));
    const submit = await dialog.findByRole('button', { name: words.orders.confirmSubmit });

    expect((await press()).textContent).toBe(DRIVER);
    expect(nothingFocused()).toBe(true);
    expect(submit.hasAttribute('disabled')).toBe(false);
    sheetShut();
  });

  it('with two, the box is empty, "Giao" waits and nothing is focused, so no list opens', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      confirmed: true,
      override: only('EMP-0005', 'EMP-0006'),
    });

    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));

    expect((await press()).textContent).toBe(words.orders.chooseDriver);
    expect(nothingFocused()).toBe(true);
    sheetShut();
    expect(
      dialog.getByRole('button', { name: words.orders.confirmSubmit }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('with nobody who can deliver, says so', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', confirmed: true, noDrivers: true });

    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));

    expect(await screen.findByText(words.orders.noDrivers)).toBeTruthy();
  });

  it('"Giao" pressed with the answer held back, then refused: no list opens over the day and the focus is not in the driver\'s box', async () => {
    atWidth('phone');
    const answer: { release?: () => void } = {};
    const drawn = openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      confirmed: true,
      cue: 'sendOrder:503',
      override: (spied, original) => {
        only('EMP-0005')(spied, original);
        spied.sendOrder.mockImplementationOnce(async (...call) => {
          await new Promise<void>((release) => (answer.release = release));
          return await original.sendOrder(...call);
        });
      },
    });
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));
    const submit = await dialog.findByRole('button', { name: words.orders.confirmSubmit });
    expect(nothingFocused()).toBe(true);

    await user.click(submit);

    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    await waitFor(() => expect(submit.hasAttribute('disabled')).toBe(true));
    sheetShut();
    expect(document.activeElement).not.toBe(await press());
    answer.release!();
    expect((await dialog.findByRole('alert')).textContent).toContain(words.orders.stepFailed);
    sheetShut();
    expect(document.activeElement).not.toBe(await press());
  });

  it('the day, which must be given, is not emptied by its pill, and the focus stays in the day with the list of drivers shut', async () => {
    // the phone's near days are read from the clock: it stands at the data's day
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${DEMO_TODAY}T10:00:00`) });
    onTestFinished(() => void vi.useRealTimers());
    atWidth('phone');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      confirmed: true,
      override: only('EMP-0005'),
    });
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(nothingFocused()).toBe(true);
    const day = await dayPills(words.orders.sendDay);
    expect(dialog.queryByRole('button', { name: words.fields.dayClear })).toBeNull();
    const today = day.getByRole('button', { name: words.fields.presetToday });
    await user.click(today);
    await user.click(today);

    expect(day.filled()).toBe(words.fields.presetToday);
    expect(
      dialog.getByRole('button', { name: words.orders.confirmSubmit }).hasAttribute('disabled'),
    ).toBe(false);
    expect(document.activeElement).not.toBe(await press());
    sheetShut();
  });

  it('with two, the driver chosen is dropped with the closed window: opened again the box is empty, nothing focused, no list over the day', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      confirmed: true,
      override: only('EMP-0005', 'EMP-0006'),
    });
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const first = within(await screen.findByRole('dialog'));
    await pickRow(user, words.orders.driver, named(DRIVER));
    await user.click(first.getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));

    const again = within(await screen.findByRole('dialog'));
    const submit = again.getByRole('button', { name: words.orders.confirmSubmit });
    expect((await press()).textContent).toBe(words.orders.chooseDriver);
    expect(submit.hasAttribute('disabled')).toBe(true);
    expect(nothingFocused()).toBe(true);
    sheetShut();
  });

  it('holds the same person for "Giao lại đơn này"', async () => {
    atWidth('phone');
    openApp(`/orders/${unsent.id}`, {
      as: LAN,
      language: 'vi',
      confirmed: true,
      override: only('EMP-0005'),
    });

    await user.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
    await screen.findByRole('dialog');

    expect((await press()).textContent).toBe(DRIVER);
  });
});

describe('the dialog of an order from 768, with one person who can deliver', () => {
  it('is let go by hand once the held name is typed over, and "Giao" waits', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      confirmed: true,
      override: only('EMP-0005'),
    });
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));
    const driver = await box();

    await user.type(driver, 'x');

    expect(driver.value).toBe(`${DRIVER}x`);
    await waitFor(() =>
      expect(
        dialog.getByRole('button', { name: words.orders.confirmSubmit }).hasAttribute('disabled'),
      ).toBe(true),
    );
  });

  it('holds her name in the box and "Giao" ready, the focus on "Giao" and not in the box', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      confirmed: true,
      override: only('EMP-0005'),
    });
    await pressConfirm();

    const driver = await box();

    expect(driver.value).toBe(DRIVER);
    expect(giveSubmit().hasAttribute('disabled')).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(giveSubmit()));
    expect(document.activeElement).not.toBe(driver);
  });

  it('keeps the same person across a turn of the window over 768, untouched and chosen', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      confirmed: true,
      override: only('EMP-0005'),
    });
    await pressConfirm();
    expect((await box()).value).toBe(DRIVER);

    // a turn of the window keeps the dialog open, with the person held
    turnTo('phone');
    turnTo('wide');

    expect((await box()).value).toBe(DRIVER);
  });

  it('keeps a choice made among two across the same turn', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      confirmed: true,
      override: only('EMP-0005', 'EMP-0006'),
    });
    await pressConfirm();
    await user.click(await box());
    await user.click(await screen.findByRole('option', { name: new RegExp(`^${DRIVER}`) }));

    turnTo('phone');
    turnTo('wide');

    expect((await box()).value).toBe(DRIVER);
  });
});
