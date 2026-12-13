import { addDays } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, person } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { dayOf, minuteOf } from '../../day';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const TUNG = person('EMP-0005');
const todays = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY);
const waiting = todays.find((one) => one.state === 'waiting' && one.driver.id === TUNG.id)!;
const delivered = {
  ...todays.find((one) => one.state === 'delivered' && one.driver.id === TUNG.id)!,
  deliveredAt: Date.UTC(2026, 10, 4, 3, 20),
};
const title = (number: string) => words.orders.requestTitle.replace('{{number}}', number);

/** What only the page has: its way back to the list. The quick view's title reads as the page's, so a test never waits for that. */
const onPage = () => screen.findByRole('link', { name: words.reconcile.back });
const numberOf = (request: { number: string }) =>
  screen.findByRole('link', { name: request.number });
const sheetOf = async (request: { number: string }) =>
  within(await screen.findByRole('dialog', { name: title(request.number) }));
const listing = (...requests: typeof todays) => ({
  override: (spied: ReturnType<typeof openApp>['api']) => {
    spied.listDeliveries.mockResolvedValue(requests);
    spied.myDeliveries.mockResolvedValue(requests);
  },
});

beforeEach(hideByWidthNow);

describe('the deliveries’ quick view, from the day’s list', () => {
  it('opens on a plain press on a number with what the list holds and no call of its own, the money to collect said once, as “Tiền cần thu”', async () => {
    const { api } = openApp('/deliveries', { as: LAN, language: 'vi', ...listing(waiting) });
    await user.click(await numberOf(waiting));

    const sheet = await sheetOf(waiting);
    expect(sheet.getByText(words.orders.state.waiting)).toBeTruthy();
    expect(
      sheet.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([words.orders.sentTitle, words.orders.customer, words.orders.lines]);
    expect(sheet.getByText(waiting.order.number)).toBeTruthy();
    expect(sheet.getByText(waiting.customer.code)).toBeTruthy();
    const rows = sheet.getAllByRole('listitem');
    expect(rows).toHaveLength(waiting.lines.length + 1);
    expect(rows.at(-1)!.textContent).toContain(words.orders.collectTotal);
    expect(sheet.queryByText(words.orders.total)).toBeNull();
    expect(sheet.queryByRole('button', { name: words.person.edit })).toBeNull();
    expect(api.getDelivery).not.toHaveBeenCalled();
    expect(api.listCustomers).not.toHaveBeenCalled();
    expect(api.getCustomer).not.toHaveBeenCalled();
  });

  it('says a delivered one with its time, and the foot leads to the page', async () => {
    openApp('/deliveries', { as: LAN, language: 'vi', ...listing(delivered) });
    await user.click(await numberOf(delivered));

    const sheet = await sheetOf(delivered);
    // the state's badge, and the label of the time it was delivered
    expect(sheet.getAllByText(words.orders.state.delivered)).toHaveLength(2);
    expect(
      sheet.getByText(
        `${minuteOf(delivered.deliveredAt, 'vi')}, ${dayOf(delivered.deliveredAt, 'vi')}`,
      ),
    ).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: words.parts.openPage }));
    await onPage();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('leaves a press with Ctrl to the browser: no quick view, the link still holds the page’s address', async () => {
    openApp('/deliveries', { as: LAN, language: 'vi', ...listing(waiting) });
    const link = await numberOf(waiting);

    expect(link.getAttribute('href')).toBe(`/deliveries/${waiting.day}/${waiting.id}`);
    fireEvent.click(link, { ctrlKey: true });
    fireEvent.click(link, { button: 1 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is a panel only from 768: a phone’s press opens the page at once, with no panel', async () => {
    atWidth('phone');
    openApp('/deliveries', { as: LAN, language: 'vi', ...listing(waiting) });
    await user.click(
      (await screen.findAllByRole('button', { name: new RegExp(waiting.number) }))[0],
    );

    await onPage();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the deliveries’ quick view, from a driver’s day', () => {
  const day = `/deliveries/${DEMO_TODAY}/drivers/${TUNG.id}`;

  it('keeps the cash typed while a panel opens and closes, and the save still sends it', async () => {
    const { api } = openApp(day, { as: LAN, language: 'vi' });
    const cash = await screen.findByLabelText<HTMLInputElement>(words.reconcile.cash);
    await user.type(cash, '47380000');

    await user.click(await numberOf(delivered));
    await sheetOf(delivered);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await screen.findByLabelText<HTMLInputElement>(words.reconcile.cash)).value).toBe(
      '47.380.000',
    );

    await user.click(await screen.findByRole('button', { name: words.reconcile.close }));
    await user.click(await screen.findByRole('button', { name: words.reconcile.closeConfirm }));
    expect(api.closeDay).toHaveBeenCalledWith(
      DEMO_TODAY,
      TUNG.id,
      expect.objectContaining({ handedIn: 47_380_000 }),
    );
  });

  it('opens a waiting one from its own table, and closes the confirm of the close as the panel opens', async () => {
    openApp(day, { as: LAN, language: 'vi' });
    await user.type(await screen.findByLabelText(words.reconcile.cash), '47380000');
    await user.click(await screen.findByRole('button', { name: words.reconcile.close }));
    await screen.findByRole('button', { name: words.reconcile.closeConfirm });

    await user.click(await numberOf(waiting));
    await sheetOf(waiting);
    expect(screen.queryByRole('button', { name: words.reconcile.closeConfirm })).toBeNull();
    await user.click((await sheetOf(waiting)).getByRole('button', { name: words.parts.openPage }));
    await onPage();
  });
});

describe('the deliveries’ quick view, from “Giao hàng của tôi”', () => {
  it('opens a waiting card as a panel whose foot leads to the page where the driver delivers', async () => {
    const { api } = openApp('/my-deliveries', { as: 'EMP-0005', language: 'vi' });
    await user.click(await screen.findByRole('link', { name: new RegExp(waiting.number) }));

    const sheet = await sheetOf(waiting);
    expect(sheet.queryByRole('button', { name: words.parts.openPage })).toBeNull();
    expect(api.getDelivery).not.toHaveBeenCalled();
    await user.click(sheet.getByRole('button', { name: words.myDeliveries.open }));
    expect(await screen.findByRole('button', { name: words.myDeliveries.deliver })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('leads a delivered card to its own page by “Mở trang đầy đủ”', async () => {
    openApp('/my-deliveries', { as: 'EMP-0005', language: 'vi' });
    await user.click(await screen.findByRole('link', { name: new RegExp(delivered.number) }));

    const sheet = await sheetOf(delivered);
    expect(sheet.queryByRole('button', { name: words.myDeliveries.open })).toBeNull();
    await user.click(sheet.getByRole('button', { name: words.parts.openPage }));
    expect(await screen.findByText(words.myDeliveries.done)).toBeTruthy();
  });

  it('opens an earlier day’s waiting one on its own day’s page', async () => {
    const old = { ...waiting, day: addDays(DEMO_TODAY, -2) };
    openApp(`/my-deliveries`, {
      as: 'EMP-0005',
      language: 'vi',
      override: (spied) => {
        spied.myDeliveries.mockResolvedValue([old]);
        spied.getDelivery.mockResolvedValue({ request: old, version: 'g1' });
      },
    });
    await user.click(await screen.findByRole('link', { name: new RegExp(old.number) }));
    await user.click((await sheetOf(old)).getByRole('button', { name: words.myDeliveries.open }));

    expect(await screen.findByRole('button', { name: words.myDeliveries.deliver })).toBeTruthy();
  });

  it('opens the page at once on a phone, with no panel', async () => {
    atWidth('phone');
    openApp('/my-deliveries', { as: 'EMP-0005', language: 'vi' });
    await user.click(await screen.findByRole('link', { name: new RegExp(waiting.number) }));

    expect(await screen.findByRole('button', { name: words.myDeliveries.deliver })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
