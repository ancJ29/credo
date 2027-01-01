import type { DeliveryRequest, OrderCustomer } from '@credo/shared';
import { addDays, customerIdOf, MADE_DAYS } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { daysRead, holdRequests, wholeLine, windowFor } from '../../../tests/deliveries';
import { changeCodes } from '../../../tests/codes';
import { openApp, person } from '../../../tests/open';
import { draw } from '../../../tests/render';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { dayOf, minuteOf } from '../../day';
import { DICTIONARIES } from '../../i18n';
import type { PageProps } from '../../page';
import { DeliverySheet } from '../../parts/DeliverySheet';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const TUNG = person('EMP-0005');
const todays = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY);
const codeOfCustomer = (customer: OrderCustomer): string =>
  'code' in customer ? customer.code : '';

const waiting = todays.find((one) => one.state === 'waiting' && one.driver.id === TUNG.id)!;
const delivered = {
  ...todays.find((one) => one.state === 'delivered' && one.driver.id === TUNG.id)!,
  deliveredAt: Date.UTC(2026, 10, 4, 3, 20),
};
const title = (number: string) => words.orders.requestTitle.replace('{{number}}', number);

/** What only the page has: its way back to the list. The quick view's title reads as the page's, so a test never waits for that. */
const onPage = async () =>
  within(await screen.findByRole('main')).findByRole('link', { name: words.reconcile.back });
/** The link of a note: a table's own number (a tablet's list), or a row's whole line, which holds the number. */
const numberOf = (request: { number: string }) =>
  screen.findByRole('link', { name: new RegExp(request.number) });
/** The press of a card of the driver's own list: the whole row, a link to the page. */
const cardOf = async (request: { number: string }, { dated = false } = {}) => {
  await screen.findAllByTestId('driver-card');
  // a row of an earlier day says its day too, the dot ending the number's piece
  return screen
    .getByText(dated ? `${request.number} ·` : request.number)
    .closest<HTMLElement>('[data-testid="driver-card"]')!;
};
const sheetOf = async (request: { number: string }) =>
  within(await screen.findByRole('dialog', { name: title(request.number) }));
const listing = (...requests: typeof todays) => ({
  override: (spied: ReturnType<typeof openApp>['api']) => holdRequests(spied, requests),
});

beforeEach(hideByWidthNow);

describe('the quick view’s marks', () => {
  it('wears “late” and “urgent” beside the status, as the row does', () => {
    draw(
      <DeliverySheet
        page={{ today: () => DEMO_TODAY } as unknown as PageProps}
        request={{
          ...waiting,
          day: addDays(DEMO_TODAY, -1),
          order: { ...waiting.order, urgent: true },
        }}
        codes={(_kind, kept) => kept.code}
        fields={{ order: [], note: [] }}
        onClose={() => {}}
        onOpen={() => {}}
      />,
      'vi',
    );

    expect(screen.getByText(words.orders.late)).toBeTruthy();
    expect(screen.getByText(words.orders.urgent)).toBeTruthy();
  });

  it('asks the device of no photo where no page is given', () => {
    draw(
      <DeliverySheet
        own
        request={waiting}
        codes={(_kind, kept) => kept.code}
        fields={{ order: [], note: [] }}
        onClose={() => {}}
        onOpen={() => {}}
      />,
      'vi',
    );

    expect(screen.queryByText(words.myDeliveries.notSentMark)).toBeNull();
  });
});

describe('the mark of a photo still on the device', () => {
  it('is drawn only once the device has answered for the note shown, and an answer for another note, come late, is let go', async () => {
    const answers: ((ids: string[]) => void)[] = [];
    const page = {
      today: () => DEMO_TODAY,
      held: { deliveries: () => new Promise<string[]>((answer) => answers.push(answer)) },
    } as unknown as PageProps;
    const view = (request: DeliveryRequest) => (
      <DeliverySheet
        own
        page={page}
        request={request}
        codes={(_kind, kept) => kept.code}
        fields={{ order: [], note: [] }}
        onClose={() => {}}
        onOpen={() => {}}
      />
    );
    const mark = () => screen.queryByText(words.myDeliveries.notSentMark);
    const drawn = draw(view(waiting), 'vi');
    drawn.rerender(view(delivered));
    await act(() => Promise.resolve(answers[1]([delivered.id])));
    expect(mark()).toBeTruthy();

    await act(() => Promise.resolve(answers[0]([])));
    expect(mark()).toBeTruthy();

    drawn.rerender(view(waiting));
    expect(mark()).toBeNull();
    // the device holds none for this one
    await act(() => Promise.resolve(answers[2]([])));
    expect(mark()).toBeNull();
  });
});

describe('the deliveries’ quick view, from the day’s list', () => {
  it('opens on a plain press on a number with what the list holds and no call of its own, the money to collect said once, as “Tiền cần thu”', async () => {
    const { api } = openApp('/deliveries', { as: LAN, language: 'vi', ...listing(waiting) });
    await user.click(await numberOf(waiting));

    const sheet = await sheetOf(waiting);
    expect(sheet.getByText(words.orders.state.waiting)).toBeTruthy();
    expect(
      sheet.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([words.orders.tabInfo, words.orders.customer, words.orders.lines]);
    expect(sheet.getByText(waiting.order.number)).toBeTruthy();
    expect(sheet.getByText(codeOfCustomer(waiting.customer))).toBeTruthy();
    expect(sheet.getByText(waiting.driver.name)).toBeTruthy();
    // the goods' rows: those beside the total's
    const rows = [
      ...sheet.getByText(words.orders.collectTotal).closest('div')!.parentElement!.children,
    ];
    expect(rows).toHaveLength(waiting.lines.length + 1);
    expect(rows.at(-1)!.textContent).toContain(words.orders.collectTotal);
    expect(sheet.queryByText(words.orders.total)).toBeNull();
    expect(sheet.queryByRole('button', { name: words.person.edit })).toBeNull();
    expect(daysRead(api).sort()).toEqual(windowFor(DEMO_TODAY));
  });

  it('says a delivered one with its time, and the foot leads to the page', async () => {
    openApp('/deliveries', { as: LAN, language: 'vi', ...listing(delivered) });
    await user.click(await numberOf(delivered));

    const sheet = await sheetOf(delivered);
    // the state's badge, and the label of the time it was delivered
    expect(sheet.getAllByText(words.orders.state.delivered)).toHaveLength(2);
    expect(
      sheet.getByText(
        `${minuteOf(delivered.deliveredAt, 'vi')} · ${dayOf(delivered.deliveredAt, 'vi')}`,
      ),
    ).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: words.parts.openPage }));
    await onPage();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('leaves a press with Ctrl to the browser: no quick view, the link still holds the page’s address', async () => {
    openApp('/deliveries', { as: LAN, language: 'vi', ...listing(waiting) });
    const link = await numberOf(waiting);

    expect(link.getAttribute('href')).toBe(`/deliveries/${waiting.id}`);
    fireEvent.click(link, { ctrlKey: true });
    fireEvent.click(link, { button: 1 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is a panel only from 768: a phone’s press opens the page at once, with no panel', async () => {
    atWidth('phone');
    openApp('/deliveries', { as: LAN, language: 'vi', ...listing(waiting) });
    await user.click(await numberOf(waiting));

    // a phone's record page draws the top row, whose way back is its way out
    await screen.findByTestId('record-top');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('a driver’s day, whose rows open the page and no panel', () => {
  const day = `/deliveries/${DEMO_TODAY}/drivers/${TUNG.id}`;

  it('draws each note as a row that leads to its page, and the cash typed still goes with the close', async () => {
    const { api } = openApp(day, { as: LAN, language: 'vi' });
    const cash = await screen.findByLabelText<HTMLInputElement>(words.reconcile.cash);
    await user.type(cash, '47380000');

    expect((await numberOf(delivered)).getAttribute('href')).toBe(`/deliveries/${delivered.id}`);
    expect((await numberOf(waiting)).getAttribute('href')).toBe(`/deliveries/${waiting.id}`);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await screen.findByLabelText<HTMLInputElement>(words.reconcile.cash)).value).toBe(
      '47.380.000 đ',
    );

    await user.click(await screen.findByRole('button', { name: words.reconcile.close }));
    await user.click(await screen.findByRole('button', { name: words.reconcile.closeConfirm }));
    expect(api.closeDay).toHaveBeenCalledWith(
      DEMO_TODAY,
      TUNG.id,
      expect.objectContaining({ handedIn: 47_380_000 }),
    );
  });

  it('opens a waiting one on its own page by a press on its row, with no panel', async () => {
    openApp(day, { as: LAN, language: 'vi' });
    await user.type(await screen.findByLabelText(words.reconcile.cash), '47380000');
    await user.click(await screen.findByRole('button', { name: words.reconcile.close }));
    await screen.findByRole('button', { name: words.reconcile.closeConfirm });

    await user.click(await numberOf(waiting));
    await onPage();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: words.reconcile.closeConfirm })).toBeNull();
  });
});

describe('the deliveries’ quick view, from “Giao hàng của tôi”', () => {
  it('opens a waiting card as a panel whose foot leads to the page where the driver delivers', async () => {
    // a tablet: it has the panel, and the driver’s page too (a PC is told it is a phone’s)
    atWidth('rows');
    const { api } = openApp('/my-deliveries', { as: 'EMP-0005', language: 'vi' });
    await user.click(await cardOf(waiting));

    const sheet = await sheetOf(waiting);
    expect(sheet.queryByRole('button', { name: words.parts.openPage })).toBeNull();
    await wholeLine('vi');
    expect(api.deliveriesCopy).toHaveBeenCalledTimes(MADE_DAYS);
    await user.click(sheet.getByRole('button', { name: words.myDeliveries.open }));
    expect(await screen.findByRole('button', { name: words.myDeliveries.deliver })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('leads a delivered card to its own page by “Mở trang đầy đủ”', async () => {
    atWidth('rows');
    openApp('/my-deliveries?tab=delivered', { as: 'EMP-0005', language: 'vi' });
    await user.click(await cardOf(delivered));

    const sheet = await sheetOf(delivered);
    expect(sheet.queryByRole('button', { name: words.myDeliveries.open })).toBeNull();
    await user.click(sheet.getByRole('button', { name: words.parts.openPage }));
    expect(
      await screen.findByText(new RegExp(words.orders.deliveredAt.split('{{')[0])),
    ).toBeTruthy();
  });

  it('opens an earlier day’s waiting one on its own day’s page', async () => {
    // a tablet: it has the panel, and the driver’s page too (a PC is told it is a phone’s)
    atWidth('rows');
    const old = { ...waiting, day: addDays(DEMO_TODAY, -2) };
    openApp(`/my-deliveries`, {
      as: 'EMP-0005',
      language: 'vi',
      override: (spied) => holdRequests(spied, [old]),
    });
    await user.click(await cardOf(old, { dated: true }));
    await user.click((await sheetOf(old)).getByRole('button', { name: words.myDeliveries.open }));

    expect(await screen.findByRole('button', { name: words.myDeliveries.deliver })).toBeTruthy();
  });

  it('has no press at its foot on a PC, where the driver’s page is refused', async () => {
    openApp('/my-deliveries', { as: 'EMP-0005', language: 'vi' });
    await user.click(await cardOf(waiting));

    const sheet = await sheetOf(waiting);
    expect(sheet.queryByRole('button', { name: words.myDeliveries.open })).toBeNull();
    expect(sheet.queryByRole('button', { name: words.parts.openPage })).toBeNull();
  });

  it('opens the page at once on a phone, with no panel', async () => {
    atWidth('phone');
    openApp('/my-deliveries', { as: 'EMP-0005', language: 'vi' });
    await user.click(await cardOf(waiting));

    expect(await screen.findByRole('button', { name: words.myDeliveries.deliver })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the deliveries’ quick view, codes of today', () => {
  it('says the customer’s and the goods’ code as they are now', async () => {
    const item = waiting.lines[0];
    openApp('/deliveries', {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        holdRequests(spied, [waiting]);
        changeCodes(spied, original, {
          customers: { [customerIdOf(waiting.customer)!]: 'KH-7001' },
          products: { [item.productId]: 'SP-7001' },
        });
      },
    });
    await user.click(await numberOf(waiting));

    const sheet = await sheetOf(waiting);
    expect(await sheet.findByText('KH-7001')).toBeTruthy();
    expect(sheet.getByText(`SP-7001 · ${item.name}`)).toBeTruthy();
    expect(sheet.queryByText(codeOfCustomer(waiting.customer))).toBeNull();
  });
});
