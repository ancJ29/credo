import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { changeCopy, openApp, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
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
const box = () => screen.findByRole<HTMLInputElement>('combobox', { name: words.orders.driver });
const turnTo = (width: 'wide' | 'phone') => {
  act(() => {
    atWidth(width);
  });
};

describe('the window that gives an order on a phone, with one person who can deliver', () => {
  it('holds her name in the box, opens with the focus on "Giao" and no list open', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      override: only('EMP-0005'),
    });

    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));
    const submit = dialog.getByRole('button', { name: words.orders.confirmSubmit });

    expect((await box()).value).toBe(DRIVER);
    await waitFor(() => expect(document.activeElement).toBe(submit));
    expect(submit.hasAttribute('disabled')).toBe(false);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('with two, the box is empty, "Giao" waits and the focus is in the box as it was', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      override: only('EMP-0005', 'EMP-0006'),
    });

    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));

    expect((await box()).value).toBe('');
    const driver = await box();
    await waitFor(() => expect(document.activeElement).toBe(driver));
    expect(
      dialog.getByRole('button', { name: words.orders.confirmSubmit }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('with nobody who can deliver, says so', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', noDrivers: true });

    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));

    expect(await screen.findByText(words.orders.noDrivers)).toBeTruthy();
  });

  it('is let go by hand once the held name is typed over, and "Giao" waits', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', override: only('EMP-0005') });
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

  it('holds the same person for "Giao lại đơn này"', async () => {
    atWidth('phone');
    openApp(`/orders/${unsent.id}`, { as: LAN, language: 'vi', override: only('EMP-0005') });

    await user.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
    await screen.findByRole('dialog');

    expect((await box()).value).toBe(DRIVER);
  });
});

describe('the card of an order from 768, with one person who can deliver', () => {
  it('holds her name in the box and "Giao" ready, and takes no focus', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', override: only('EMP-0005') });

    const driver = await box();

    expect(driver.value).toBe(DRIVER);
    expect(
      screen.getByRole('button', { name: words.orders.confirmSubmit }).hasAttribute('disabled'),
    ).toBe(false);
    expect(document.activeElement).not.toBe(driver);
  });

  it('keeps the same person across a turn of the window over 768, untouched and chosen', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', override: only('EMP-0005') });
    expect((await box()).value).toBe(DRIVER);

    turnTo('phone');
    turnTo('wide');

    expect((await box()).value).toBe(DRIVER);
  });

  it('keeps a choice made among two across the same turn', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      override: only('EMP-0005', 'EMP-0006'),
    });
    await user.click(await box());
    await user.click(await screen.findByRole('option', { name: new RegExp(`^${DRIVER}`) }));

    turnTo('phone');
    turnTo('wide');

    expect((await box()).value).toBe(DRIVER);
  });
});
