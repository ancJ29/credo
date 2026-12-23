import { DEMO_DELIVERIES, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp, person, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

/** What the screens say where payments by hand lowered what a driver collects. The data set holds three: one note with
 * half left (1,890,000 of 3,780,000), one with nothing left, and one with two thirds left. */
const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const money = (amount: number) =>
  words.orders.money.replace('{{amount}}', new Intl.NumberFormat('en').format(amount));
const NOTHING = words.myDeliveries.noCollect;
const LAN = 'EMP-0001';
const TUNG = 'EMP-0005';
const NAM = 'EMP-0006';
const noteOf = (number: string) => DEMO_DELIVERIES.find((one) => one.number === number)!;
const half = noteOf('GH-261103-002');
const none = noteOf('GH-261104-002');
const delivered = noteOf('GH-261104-001');
const cardOf = (number: string) =>
  screen.getByText(number).closest<HTMLElement>('[data-testid="driver-card"]')!;

/** Takes a payment by hand on the delivered note's order before the app draws, so much of it left. */
const leaving = (left: number) => (_: Spied, original: Api) => {
  void original.recordPayment(delivered.order.id, {
    id: demoId(8800),
    amount: delivered.total! - left,
    day: DEMO_TODAY,
    method: 'transfer',
  });
};

describe('a driver is shown what is left to collect', () => {
  it('on the card and on the note: half of one, and nothing of one paid whole', async () => {
    atWidth('phone');
    const tung = openApp('/my-deliveries', { as: TUNG });
    await screen.findByText(half.number);
    expect(within(cardOf(half.number)).getByText(money(1_890_000))).toBeTruthy();
    tung.unmount();

    openApp(`/my-deliveries/${none.id}`, { as: NAM });
    expect(await screen.findByText(NOTHING)).toBeTruthy();
    expect(screen.queryByText(money(none.total!))).toBeNull();
  });

  it('on the home: the next note and the rows after it', async () => {
    atWidth('phone');
    openApp('/', { as: NAM });
    await screen.findByText(words.nav.myDeliveries, { selector: 'h2, h3' });
    expect(await screen.findAllByText(new RegExp(`${NOTHING}|${money(5_166_667)}`))).not.toEqual(
      [],
    );
    expect(screen.queryByText(money(none.total!))).toBeNull();
  });
});

describe('the office is shown what is left to collect', () => {
  it('in the notes’ tables under their own heading, and in the quick view', async () => {
    atWidth('wide');
    openApp('/deliveries', { as: LAN, override: leaving(0) });
    const tung = await screen.findByRole('region', { name: 'Võ Thanh Tùng' });
    expect(
      within(tung).getByRole('columnheader', { name: words.orders.collectTotal }),
    ).toBeTruthy();
    expect(within(tung).getByText(money(1_890_000))).toBeTruthy();
    expect(within(tung).getByText(NOTHING)).toBeTruthy();
    await user.click(within(tung).getByRole('link', { name: delivered.number }));
    const sheet = await screen.findByRole('dialog');
    expect(await within(sheet).findByText(NOTHING)).toBeTruthy();
  });

  it('on the note’s page', async () => {
    openApp(`/deliveries/${none.id}`, { as: LAN });
    expect(await screen.findByText(NOTHING)).toBeTruthy();
  });

  it('in the phone’s rows', async () => {
    atWidth('phone');
    openApp('/deliveries', { as: LAN, override: leaving(0) });
    const tung = await screen.findByRole('region', { name: 'Võ Thanh Tùng' });
    expect(within(tung).getByText(NOTHING)).toBeTruthy();
    expect(within(tung).getByText(money(1_890_000))).toBeTruthy();
  });

  it('at the close: the driver hands in what is left, and a note with nothing left records no payment', async () => {
    const day = `/deliveries/${DEMO_TODAY}/drivers/${person(TUNG).id}`;
    const some = openApp(day, { as: LAN, override: leaving(1_000_000) });
    expect(await screen.findAllByText(money(1_000_000))).not.toEqual([]);
    some.unmount();

    openApp(day, { as: LAN, override: leaving(0) });
    expect(await screen.findByText(NOTHING)).toBeTruthy();
    const box = await screen.findByLabelText(words.reconcile.cash);
    await user.type(box, '0');
    await user.click(await screen.findByRole('button', { name: words.reconcile.close }));
    await screen.findByRole('dialog');
    await user.click(screen.getByRole('button', { name: words.reconcile.closeConfirm }));
    expect(
      await screen.findByText(words.reconcile.cashRecorded.replace('{{n}}', '0')),
    ).toBeTruthy();
  });
});
