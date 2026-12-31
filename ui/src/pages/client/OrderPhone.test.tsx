import { useNavigate } from 'react-router';
import { DEMO_CUSTOMERS, DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { addDays, isWalkIn, normalisePhone, type OrderDoc, phoneShown } from '@credo/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi as vitest } from 'vitest';
import { named } from '../../../tests/choose';
import { openApp, type Spied } from '../../../tests/open';
import { dayPills, pickRow, pressBox } from '../../../tests/pickSheet';
import { changeOrders, holdOrders, orderDaysRead } from '../../../tests/orders';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { Api } from '../../api';
import { shownDay, weekdayDay } from '../../day';
import { DICTIONARIES } from '../../i18n';

const vi = DICTIONARIES.vi;
afterEach(() => vitest.useRealTimers());
const priceMoved = new RegExp(`^${DICTIONARIES.vi.orders.priceMoved.split('{{')[0]}`);
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const draftToday = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const sentToday = DEMO_ORDERS.find((one) => one.request?.day === DEMO_TODAY)!;
const many = DEMO_ORDERS.find(
  (one) => one.lines.length > 1 && one.state === 'confirmed' && one.request !== null,
)!;
const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
const cancelled = DEMO_ORDERS.find((one) => one.state === 'cancelled')!;
const at = (order: { day: string; id: string }) => `/orders/${order.id}`;
/** A demo order's customer, a record of the list (the demo holds no walk-in buyer). */
const customerOf = ({ customer }: OrderDoc['record']) => {
  if (isWalkIn(customer)) throw new Error('a demo order is a customer’s');
  return customer;
};
const heading = (number: string) =>
  screen.findByRole('heading', {
    level: 2,
    name: vi.orders.orderTitle.replace('{{number}}', number),
  });
/** The names of the status row's buttons, in the order they stand (the next move filled, the moves, the cancel last); none where the row is not drawn. */
const moves = () => {
  const group = screen.queryByRole('group', { name: vi.orders.statusMoves });
  return group ? [...group.querySelectorAll('button, a')].map((act) => act.textContent) : [];
};
/** The "⋯" menu's acts, opened (a phone's is a sheet of buttons): the edit of a draft, the copy, the correction, the day and the call, as the person sees them. */
const menu = async () => {
  await user.click(await screen.findByRole('button', { name: vi.person.moreActs }));
  const sheet = within(await screen.findByRole('dialog', { name: vi.person.moreActs }));
  return sheet
    .getAllByRole('button')
    .filter((act) => act.getAttribute('aria-label') !== vi.parts.close)
    .map((act) => act.textContent);
};
/** A press in the ⋯ menu's sheet. */
const inMenu = async (act: string) => {
  await menu();
  await user.click(
    within(await screen.findByRole('dialog', { name: vi.person.moreActs })).getByRole('button', {
      name: act,
    }),
  );
};
/** The cancel: the page's last part, after the tabs, not a button of the status row. */
const cancelPress = () => screen.findByRole('button', { name: vi.orders.cancelOrder });
/** Whether the cancel (by default flow's word, else the legacy one) is drawn after the tabs' open panel, the page's last part. */
const cancelIsLast = (name: string = vi.orders.cancelOrder) =>
  Boolean(
    screen.getByRole('tabpanel').compareDocumentPosition(screen.getByRole('button', { name })) &
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
/** The cancel's last press in its sheet, which says which order it asks about: the press is the act alone. */
const cancelYes = async (number: string) => {
  const sheet = await screen.findByRole('dialog');
  expect(sheet.textContent).toContain(number);
  return within(sheet).getByRole('button', { name: vi.orders.cancelOrder });
};
/** A give's driver, chosen in the sheet its press opens. */
const chooseDriver = (name: string) => pickRow(user, vi.orders.driver, named(name));
/** The customer card's call. */
const callLink = () => screen.findByRole('link', { name: vi.myDeliveries.call });
/** A tab's press, named by its title. */
const tab = (title: string) => screen.findByRole('tab', { name: title });
/** On a phone a section of the information tab is a closed fold: a press on its title opens it (left alone where it is open). */
const openFold = async (name: string) => {
  const press = await screen.findByRole('button', { name });
  if (press.getAttribute('aria-expanded') === 'false') await user.click(press);
};
const panel = () => screen.getByRole('tabpanel');
/** The order read as the api gives it, then changed by `change`. */
const changing = (change: (doc: OrderDoc) => OrderDoc) => (spied: Spied, original: Api) =>
  changeOrders(spied, original, change);
const withoutNumber = (doc: OrderDoc): OrderDoc => ({
  ...doc,
  record: {
    ...doc.record,
    customer: {
      ...doc.record.customer,
      extra: Object.fromEntries(
        Object.entries(doc.record.customer.extra).filter(([key]) => key !== 'phone'),
      ),
    },
  },
});
const MAY_SEE = {
  override: (spied: ReturnType<typeof openApp>['api']) =>
    spied.me.mockResolvedValue({
      user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
    }),
};

// These screens draw both forms of an act (words and icon); the stylesheet hides one, so the test does as well.
beforeEach(hideByWidthNow);

describe('an order on a phone, read', () => {
  it('is a head: the number with the state, the day and the total, the customer as a card under it with their name and phone, and no code', async () => {
    atWidth('phone');
    openApp(at(sentToday), { as: LAN, language: 'vi' });
    const title = await heading(sentToday.number);

    const dockOf = screen.getByTestId('record-dock');
    const backs = screen.queryAllByRole('link', { name: vi.orders.back });
    expect(backs.filter((link) => !dockOf.contains(link))).toEqual([]);
    const dock = within(dockOf);
    expect(dock.getByRole('button', { name: vi.dock.back })).toBeTruthy();
    expect(dock.getByRole('link', { name: vi.nav.orders }).getAttribute('href')).toBe('/orders');
    const head = title.closest('[class*="_head_"]')!.textContent ?? '';
    // a company that sets nothing names a confirmed order's first status "Mới"
    expect(head).toContain('Mới');
    expect(head).not.toContain(customerOf(sentToday).code);
    // the customer and their phone are the card's, under the head
    const card = (await within(panel()).findByText(sentToday.customer.name)).closest(
      '[role="tabpanel"]',
    )!;
    expect(card.textContent).toContain(phoneShown(sentToday.customer.extra['phone'] as string));
  });

  it('is the status row under the head, the next move filled, and the tabs with the cancel last: information first and open, then the products, then the history', async () => {
    atWidth('phone');
    openApp(at(many), { as: LAN, language: 'vi' });
    await heading(many.number);

    // the row holds the next move only: "Chuyển về nháp" is in the ⋯ menu, "Hủy" is the page's last part
    expect(moves()).toEqual(['Xác nhận']);
    expect(cancelIsLast('Hủy')).toBe(true);
    expect(await menu()).toContain('Chuyển về nháp');
    await user.keyboard('{Escape}');
    const tabs = (await screen.findAllByRole('tab')).map((one) => one.textContent);
    expect(tabs).toEqual([vi.orders.tabInfo, vi.orders.lines, vi.history.title]);
    expect((await tab(vi.orders.tabInfo)).getAttribute('aria-selected')).toBe('true');
    expect((await tab(vi.orders.lines)).getAttribute('aria-selected')).toBe('false');
    expect(screen.queryByRole('button', { name: vi.parts.dangerZone })).toBeNull();
  });

  it('opens the information tab to the request, with no block of the customer’s code alone, the products tab to the lines and the total', async () => {
    atWidth('phone');
    openApp(at(sentToday), { as: LAN, language: 'vi' });
    await heading(sentToday.number);

    expect(within(panel()).queryByText(customerOf(sentToday).code)).toBeNull();
    expect(within(panel()).getByText(vi.orders.sentTitle)).toBeTruthy();
    await user.click(await tab(vi.orders.lines));
    expect((await tab(vi.orders.lines)).getAttribute('aria-selected')).toBe('true');
    expect(within(panel()).getByText(sentToday.lines[0].name, { exact: false })).toBeTruthy();
    expect(within(panel()).getByText(vi.orders.total)).toBeTruthy();
  });

  it('opens the request in the information tab with one press on its number, beside its driver and day', async () => {
    atWidth('phone');
    openApp(at(sentToday), { as: LAN, language: 'vi' });
    await heading(sentToday.number);

    await openFold(vi.orders.sentTitle);
    const request = await within(panel()).findByRole('link', {
      name: new RegExp(`^${sentToday.request!.number}`),
    });
    expect(request.textContent).not.toContain(vi.orders.forDay.split('{{')[0]);
    expect(within(panel()).getByText(vi.orders.deliverOn).parentElement!.textContent).toContain(
      shownDay(sentToday.request!.day, 'vi'),
    );
    expect(within(panel()).getByText(sentToday.request!.driver.name)).toBeTruthy();
    await user.click(request);
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: vi.orders.requestTitle.replace('{{number}}', sentToday.request!.number),
      }),
    ).toBeTruthy();
  });

  it('draws no delivery block in the information of a cancelled order that never had a note, and has no step', async () => {
    atWidth('phone');
    openApp(at(cancelled), { as: LAN, language: 'vi' });
    await heading(cancelled.number);

    // the information is drawn: the customer's card
    expect(await within(panel()).findByText(cancelled.customer.name)).toBeTruthy();
    expect(within(panel()).queryByText(vi.orders.sentTitle)).toBeNull();
    expect(within(panel()).queryByText(vi.orders.noRequest)).toBeNull();
    // a cancelled order has no step left
    expect(moves()).toEqual([]);
    expect(screen.queryByRole('button', { name: vi.parts.dangerZone })).toBeNull();
  });

  it('draws one line for one item', async () => {
    atWidth('phone');
    expect(sentToday.lines).toHaveLength(1);
    openApp(at(sentToday), { as: LAN, language: 'vi' });
    await heading(sentToday.number);
    await user.click(await tab(vi.orders.lines));
    expect(within(panel()).getAllByText(sentToday.lines[0].name, { exact: false })).toHaveLength(1);
  });

  it('calls the customer from their card where a number is held, and draws no call where none is', async () => {
    atWidth('phone');
    openApp(at(sentToday), { as: LAN, language: 'vi' });
    await heading(sentToday.number);
    expect((await callLink()).getAttribute('href')).toBe(
      `tel:${normalisePhone(sentToday.customer.extra['phone'] as string)}`,
    );
    cleanup();

    // a draft's card draws the order's own copy of the customer
    openApp(at(draftToday), { as: LAN, language: 'vi', override: changing(withoutNumber) });
    await heading(draftToday.number);
    await within(panel()).findByText(draftToday.customer.name);
    expect(screen.queryByRole('link', { name: vi.myDeliveries.call })).toBeNull();
  });

  it('gives the office a step with no number held, and a reader who may only see no step, no ⋯ menu where nothing is left in it', async () => {
    atWidth('phone');
    openApp(at(unsent), { as: LAN, language: 'vi', override: changing(withoutNumber) });
    await heading(unsent.number);
    expect(moves()).toContain(vi.orders.sendAgain);
    cleanup();

    openApp(at(draftToday), {
      language: 'vi',
      override: (spied, original) => {
        MAY_SEE.override(spied);
        changing(withoutNumber)(spied, original);
      },
    });
    await heading(draftToday.number);
    expect(moves()).toEqual([]);
    expect(screen.queryByRole('button', { name: vi.parts.dangerZone })).toBeNull();
    expect(screen.queryByRole('button', { name: vi.person.moreActs })).toBeNull();
  });

  it('a reader who may only see gets the call and no step', async () => {
    atWidth('phone');
    openApp(at(draftToday), { language: 'vi', ...MAY_SEE });
    await heading(draftToday.number);
    expect(moves()).toEqual([]);
    expect(await callLink()).toBeTruthy();
    expect(screen.queryByRole('button', { name: vi.person.moreActs })).toBeNull();
    expect(screen.queryByRole('button', { name: vi.orders.confirm })).toBeNull();
  });
});

describe('a confirmed order whose goods are held with no delivery', () => {
  it('says for how many days', async () => {
    atWidth('phone');
    openApp(at(unsent), {
      as: LAN,
      language: 'vi',
      override: (spied, original) =>
        changeOrders(spied, original, (doc) =>
          doc.record.id === unsent.id
            ? {
                ...doc,
                record: { ...doc.record, goods: 'held', confirmedOn: addDays(DEMO_TODAY, -4) },
              }
            : doc,
        ),
    });
    expect(await screen.findByText(vi.orders.heldDays.replace('{{count}}', '4'))).toBeTruthy();
  });
});

describe('an order on a phone, its steps', () => {
  it('gives a confirmed order from its quick act: a dialog asks the driver and the day, and the page says it is done', async () => {
    atWidth('phone');
    // the give asks the driver and the day in a dialog
    const drawn = openApp(at(draftToday), { as: LAN, language: 'vi', confirmed: true });
    await heading(draftToday.number);
    expect(moves()).toEqual([vi.orders.confirm, vi.orders.outside]);
    expect(cancelIsLast()).toBe(true);

    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    const submit = within(dialog).getByRole('button', { name: vi.orders.confirmSubmit });
    await waitFor(() => expect(submit.hasAttribute('disabled')).toBe(true));
    await chooseDriver('Đặng Hoài Nam');
    expect(submit.hasAttribute('disabled')).toBe(false);
    await user.click(submit);

    expect(drawn.api.sendOrder).toHaveBeenCalledOnce();
    expect((await screen.findByRole('status')).textContent).toContain('GH-');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(
      screen.getAllByText(vi.orders.state.confirmed).some((one) => one.closest('[data-status]')),
    ).toBe(true);
  });

  it('draws the newer order a pull brings after the page itself wrote one', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftToday), { as: LAN, language: 'vi', confirmed: true });
    await heading(draftToday.number);
    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    await chooseDriver('Đặng Hoài Nam');
    await user.click(within(dialog).getByRole('button', { name: vi.orders.confirmSubmit }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(
      screen.getAllByText(vi.orders.state.confirmed).some((one) => one.closest('[data-status]')),
    ).toBe(true);
    // someone else cancels it, and the pull reads theirs
    holdOrders(drawn.api, [{ ...draftToday, state: 'cancelled' }]);

    fireEvent.touchStart(document, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(document, { touches: [{ clientY: 300 }] });
    fireEvent.touchEnd(document);

    expect(await screen.findByText(vi.orders.state.cancelled)).toBeTruthy();
  });

  it('says a confirm failed inside the dialog, which stays, and forgets it when the dialog is closed', async () => {
    atWidth('phone');
    openApp(at(draftToday), {
      as: LAN,
      language: 'vi',
      confirmed: true,
      cue: 'sendOrder:503',
    });
    await heading(draftToday.number);
    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    await chooseDriver('Đặng Hoài Nam');
    await user.click(within(dialog).getByRole('button', { name: vi.orders.confirmSubmit }));

    expect((await within(dialog).findByRole('alert')).textContent).toContain(vi.orders.stepFailed);
    await user.click(within(dialog).getByRole('button', { name: vi.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const again = await screen.findByRole('dialog');
    expect(within(again).queryByRole('alert')).toBeNull();
  });

  it('says a failed confirm once on the whole page, not in the dialog and again under it', async () => {
    atWidth('phone');
    openApp(at(draftToday), {
      as: LAN,
      language: 'vi',
      confirmed: true,
      cue: 'sendOrder:503',
    });
    await heading(draftToday.number);
    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    await chooseDriver('Đặng Hoài Nam');
    await user.click(within(dialog).getByRole('button', { name: vi.orders.confirmSubmit }));

    await within(dialog).findByRole('alert');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('keeps a failed cancel’s message out of the confirm’s dialog and on the page after that dialog closes', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftToday), {
      as: LAN,
      language: 'vi',
      confirmed: true,
      cue: 'cancelOrder:503',
    });
    await heading(draftToday.number);
    await user.click(await cancelPress());
    await user.click(await screen.findByRole('radio', { name: vi.orders.reasonChangedMind }));
    await user.click(await cancelYes(draftToday.number));
    await screen.findByRole('alert');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('alert')).toBeNull();
    // a confirm that runs does not bring the failed cancel's sheet up again
    drawn.api.sendOrder.mockImplementation(() => new Promise(() => undefined));
    await chooseDriver('Đặng Hoài Nam');
    await user.click(within(dialog).getByRole('button', { name: vi.orders.confirmSubmit }));
    expect(drawn.api.sendOrder).toHaveBeenCalledOnce();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);

    await user.click(within(dialog).getByRole('button', { name: vi.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await screen.findByRole('alert')).textContent).toContain(vi.orders.stepFailed);
  });

  it('says there is no one to send to when no one may deliver', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi', confirmed: true, noDrivers: true });
    await heading(draftToday.number);
    await user.click(await screen.findByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    expect((await within(dialog).findByRole('alert')).textContent).toContain(vi.orders.noDrivers);
    expect(within(dialog).queryByRole('button', { name: vi.orders.confirmSubmit })).toBeNull();
  });

  it('sends an order again from its quick act once its request is gone, and the act leaves with it', async () => {
    atWidth('phone');
    const drawn = openApp(at(unsent), { as: LAN, language: 'vi', confirmed: true });
    await heading(unsent.number);
    expect(moves()).toContain(vi.orders.sendAgain);
    expect(moves()).not.toContain(vi.orders.cancelOrder);
    expect(cancelIsLast()).toBe(true);

    await user.click(screen.getByRole('button', { name: vi.orders.sendAgain }));
    const dialog = await screen.findByRole('dialog');
    await chooseDriver('Đặng Hoài Nam');
    await user.click(within(dialog).getByRole('button', { name: vi.orders.sendAgainSubmit }));

    expect(drawn.api.sendOrder).toHaveBeenCalledOnce();
    expect((await screen.findByRole('status')).textContent).toContain('GH-');
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: vi.orders.sendAgain })).toBeNull(),
    );
  });

  it('offers theirs when a step meets a newer order, and draws that order', async () => {
    atWidth('phone');
    openApp(at(unsent), { as: LAN, language: 'vi', cue: 'sendOrder:409' });
    await heading(unsent.number);
    await user.click(screen.getByRole('button', { name: vi.orders.sendAgain }));
    const dialog = await screen.findByRole('dialog');
    await chooseDriver('Đặng Hoài Nam');
    await user.click(within(dialog).getByRole('button', { name: vi.orders.sendAgainSubmit }));

    expect((await within(dialog).findByRole('alert')).textContent).toContain(vi.orders.conflict);
    await user.click(within(dialog).getByRole('button', { name: vi.orders.showTheirs }));
    // the window stays with what was chosen, the refusal gone: the act is still offered
    await waitFor(() => expect(within(dialog).queryByRole('alert')).toBeNull());
    expect((await pressBox(vi.orders.driver)).textContent).toBe('Đặng Hoài Nam');
  });

  it('cancels from the status row’s last button, asked once in a sheet', async () => {
    atWidth('phone');
    const drawn = openApp(at(sentToday), { as: LAN, language: 'vi', confirmed: true });
    await heading(sentToday.number);

    await user.click(await cancelPress());
    await user.click(await screen.findByRole('radio', { name: vi.orders.reasonChangedMind }));
    await user.click(await cancelYes(sentToday.number));
    expect(drawn.api.cancelOrder).toHaveBeenCalledOnce();
    expect(
      await screen.findByText(
        vi.orders.cancelledWhy.replace('{{reason}}', vi.orders.reasonChangedMind),
      ),
    ).toBeTruthy();
    expect(screen.getByText(vi.orders.state.cancelled).closest('[data-status]')).toBeTruthy();
  });

  it('lets the sheet go with its close, nothing cancelled', async () => {
    atWidth('phone');
    const drawn = openApp(at(sentToday), { as: LAN, language: 'vi', confirmed: true });
    await heading(sentToday.number);

    await user.click(await cancelPress());
    const sheet = await screen.findByRole('dialog');
    await user.click(within(sheet).getByRole('button', { name: vi.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.cancelOrder).not.toHaveBeenCalled();
  });

  it('says a cancel failed above the tabs, and keeps the draft read under its head', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi', confirmed: true, cue: 'cancelOrder:503' });
    await heading(draftToday.number);

    await user.click(await cancelPress());
    await user.click(await screen.findByRole('radio', { name: vi.orders.reasonChangedMind }));
    await user.click(await cancelYes(draftToday.number));
    expect((await screen.findByRole('alert')).textContent).toContain(vi.orders.stepFailed);
    expect(screen.queryByRole('button', { name: vi.orders.saveDraft })).toBeNull();
  });

  it('says a cancel the server refuses is not allowed, in the cancel’s words', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi', confirmed: true, cue: 'cancelOrder:403' });
    await heading(draftToday.number);

    await user.click(await cancelPress());
    await user.click(await screen.findByRole('radio', { name: vi.orders.reasonChangedMind }));
    await user.click(await cancelYes(draftToday.number));
    const text = (await screen.findByRole('alert')).textContent;
    expect(text).toContain(vi.orders.cancelOrderForbidden);
    expect(text).not.toContain(vi.orders.sendForbidden);
  });
});

const draftYesterday = DEMO_ORDERS.find(
  (one) => one.day === addDays(DEMO_TODAY, -1) && one.state === 'draft',
)!;
/** The edit of a draft is the first act of the ⋯ menu: pressed, the boxes open. */
const pencil = async () => {
  await inMenu(vi.orders.correct);
  for (const title of [vi.orders.details, vi.orders.lines]) {
    const folds = await screen.findAllByRole('button', { name: named(title) });
    const fold = folds.find((one) => one.hasAttribute('aria-expanded'))!;
    if (fold.getAttribute('aria-expanded') === 'false') await user.click(fold);
  }
};

describe('a draft on a phone', () => {
  it('is read first: the status row with "Mới", the three tabs, the cancel last, the edit in the ⋯ menu, and no box', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);

    // a company that sets nothing confirms a draft with one press, its first status's act
    expect(moves()).toEqual(['Chốt đơn']);
    expect(cancelIsLast('Hủy')).toBe(true);
    // the phone's menu holds the urgent mark too (the page's other presses have none for it)
    expect(await menu()).toEqual([vi.orders.correct, vi.orders.urgentOn, vi.orders.copy]);
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: vi.orders.saveDraft })).toBeNull();
  });

  it('is read without the edit by whoever may only see', async () => {
    atWidth('phone');
    openApp(at(draftToday), { language: 'vi', ...MAY_SEE });
    await heading(draftToday.number);

    // nothing to hold in a menu, and no press of the edit anywhere
    expect(screen.queryByRole('button', { name: vi.person.moreActs })).toBeNull();
    expect(screen.queryByRole('button', { name: vi.orders.correct })).toBeNull();
  });

  it('opens every box behind the edit: the customer, the product with its quantity and add, each line with its removal, the save full width at the foot, and the way out in the title row', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);
    await pencil();

    expect(await pressBox(vi.orders.customer)).toBeTruthy();
    // the product's press, not the fold of the same word
    expect(await productBox()).toBeTruthy();
    // the quantity and the add stand only once a product is chosen
    const quantity = () =>
      screen.queryByRole('textbox', { name: new RegExp(`^${vi.orders.quantity}`) });
    expect(quantity()).toBeNull();
    expect(screen.queryByRole('button', { name: vi.orders.addLine })).toBeNull();
    await chooseProduct(new RegExp(DEMO_PRODUCTS[1].name));
    await waitFor(() => expect(quantity()).toBeTruthy());
    expect(screen.getByRole('button', { name: vi.orders.addLine })).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: vi.orders.removeLine.replace('{{name}}', draftToday.lines[0].name),
      }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: vi.orders.saveDraft }).style.width).toBe('100%');
    expect(screen.getAllByRole('button', { name: vi.person.stopEdit }).length).toBeGreaterThan(0);
    // the form is drawn in place of the tabs, and a draft not saved waits its confirm
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('reads a moved price under its line in the products tab, before the confirm, and no word of it where nothing moved', async () => {
    atWidth('phone');
    openApp(at(draftYesterday), { as: LAN, language: 'vi' });
    await heading(draftYesterday.number);

    await user.click(await tab(vi.orders.lines));
    expect(await screen.findAllByText(priceMoved)).toHaveLength(1);
    cleanup();

    openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);
    await user.click(await tab(vi.orders.lines));
    expect(within(panel()).getByText(vi.orders.total)).toBeTruthy();
    expect(screen.queryAllByText(priceMoved)).toHaveLength(0);
  });

  it('says a moved price under the line’s grey line, and a press of its removal takes the line off, Hủy dropping it', async () => {
    atWidth('phone');
    openApp(at(draftYesterday), { as: LAN, language: 'vi' });
    await heading(draftYesterday.number);
    await pencil();

    expect(await screen.findAllByText(priceMoved)).toHaveLength(1);
    const first = draftYesterday.lines[0];
    await user.click(
      await screen.findByRole('button', {
        name: vi.orders.removeLine.replace('{{name}}', first.name),
      }),
    );
    expect(screen.queryAllByText(priceMoved)).toHaveLength(0);

    // the way out is the title row's, "Hủy"; the status row's cancel is another button of the same word
    await user.click(screen.getAllByRole('button', { name: vi.person.stopEdit })[0]);
    // the line is back in the products tab
    await user.click(await tab(vi.orders.lines));
    expect(within(panel()).getByText(first.name, { exact: false })).toBeTruthy();
  });

  it('saves with Lưu nháp and reads again, the tabs back with the information first', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftYesterday), { as: LAN, language: 'vi' });
    await heading(draftYesterday.number);
    await pencil();
    await user.click(await screen.findByRole('button', { name: vi.orders.saveDraft }));

    expect(drawn.api.saveOrder).toHaveBeenCalledOnce();
    expect((await screen.findByRole('status')).textContent).toBe(vi.orders.done.saved);
    expect(screen.queryByRole('button', { name: vi.orders.saveDraft })).toBeNull();
    expect((await tab(vi.orders.tabInfo)).getAttribute('aria-selected')).toBe('true');
    // a moved price applied: the note is gone with the form
    await user.click(await tab(vi.orders.lines));
    expect(screen.queryAllByText(priceMoved)).toHaveLength(0);
  });

  it('reads at once after a save of typed changes: the form is not drawn one more time', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);
    await pencil();
    const other = DEMO_CUSTOMERS.find((one) => one.id !== customerOf(draftToday).id)!;
    await pickRow(user, vi.orders.customer, named(other.name));
    const redrawn: string[] = [];
    const watch = new MutationObserver((records) => {
      for (const added of records.flatMap((one) => [...one.addedNodes])) {
        if (added instanceof Element && added.querySelector('input, textarea') !== null) {
          redrawn.push(added.tagName);
        }
      }
    });
    watch.observe(document.body, { childList: true, subtree: true });

    await user.click(screen.getByRole('button', { name: vi.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.saveOrder).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: vi.orders.saveDraft })).toBeNull(),
    );
    watch.disconnect();

    expect(redrawn).toEqual([]);
  });

  it('names the customer changed in the head once saved, the information tab open', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);
    await pencil();
    const other = DEMO_CUSTOMERS.find((one) => one.id !== customerOf(draftToday).id)!;
    await pickRow(user, vi.orders.customer, named(other.name));
    await user.click(screen.getByRole('button', { name: vi.orders.saveDraft }));

    await waitFor(() => expect(drawn.api.saveOrder).toHaveBeenCalledOnce());
    // the head's card names them, once: the information tab does not say them again
    expect(
      (await screen.findAllByRole('link', { name: new RegExp(`^${other.name}`) })).length,
    ).toBe(1);
    expect((await tab(vi.orders.tabInfo)).getAttribute('aria-selected')).toBe('true');
  });

  it('says a save over someone else’s newer order, keeps what was typed and saves it at the next press', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftToday), {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        // somebody else saves every quantity one higher between the form's read and its save
        spied.saveOrder.mockImplementationOnce(async (id, request) => {
          await original.saveOrder(id, {
            ...request,
            lines: draftToday.lines.map(({ productId, quantity }) => ({
              productId,
              quantity: quantity + 1,
            })),
          });
          return original.saveOrder(id, request);
        });
      },
    });
    await heading(draftToday.number);
    await pencil();
    const removed = vi.orders.removeLine.replace('{{name}}', draftToday.lines[0].name);
    await user.click(await screen.findByRole('button', { name: removed }));
    await chooseProduct(new RegExp(DEMO_PRODUCTS[1].name));
    await user.click(screen.getByRole('button', { name: vi.orders.addLine }));
    const reads = orderDaysRead(drawn.api).length;
    await user.click(screen.getByRole('button', { name: vi.orders.saveDraft }));

    expect(await screen.findByText(vi.orders.moved)).toBeTruthy();
    await waitFor(() => expect(orderDaysRead(drawn.api).length).toBeGreaterThan(reads));
    // the line taken off stays off, the one added stays
    expect(screen.queryByRole('button', { name: removed })).toBeNull();
    const added = vi.orders.removeLine.replace('{{name}}', DEMO_PRODUCTS[1].name);
    expect(screen.getByRole('button', { name: added })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: vi.orders.saveDraft }));
    expect((await screen.findByRole('status')).textContent).toBe(vi.orders.done.saved);
    const sent = drawn.api.saveOrder.mock.calls.at(-1)![1];
    expect(sent.lines.map(({ productId }) => productId)).not.toContain(
      draftToday.lines[0].productId,
    );
    expect(sent.lines.map(({ productId }) => productId)).toContain(DEMO_PRODUCTS[1].id);
  });

  it('says a save that was refused for the person', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi', cue: 'saveOrder:403' });
    await heading(draftToday.number);
    await pencil();
    const other = DEMO_CUSTOMERS.find((one) => one.id !== customerOf(draftToday).id)!;
    await pickRow(user, vi.orders.customer, named(other.name));
    await user.click(screen.getByRole('button', { name: vi.orders.saveDraft }));

    expect((await screen.findByRole('alert')).textContent).toContain(vi.orders.saveForbidden);
  });
});

/** The browser's own Back, beside the app. */
function Back() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => void navigate(-1)}>
      browser back
    </button>
  );
}

const FIRST = DEMO_CUSTOMERS[0];
const PRODUCT = DEMO_PRODUCTS[0];
const stage = (n: number) =>
  new RegExp(`^${vi.orders.stepHead.replace('{{n}}', String(n)).replace('{{count}}', '2')}`);
/** The step's way on, whichever it is: at the last one it asks for the preview. */
const next = () =>
  screen.findByRole<HTMLButtonElement>('button', {
    name: new RegExp(`^(${vi.orders.stepNext}$|${vi.orders.toPreview}( · |$))`),
  });
const back = () => screen.getByRole('button', { name: vi.dock.back });
/** The preview opened from step 2. */
const preview = async () => {
  await user.click(await next());
  return within(await screen.findByRole('dialog', { name: vi.orders.preview }));
};
/** "Lưu nháp", pressed in the preview. */
const keepFromPreview = async () =>
  user.click((await preview()).getByRole('button', { name: vi.orders.saveDraft }));
const customerBox = () => pressBox(vi.orders.customer);
/** The product's press, told from the fold of the same word: it opens a sheet. */
const productBox = async () =>
  (await screen.findAllByRole<HTMLButtonElement>('button', { name: named(vi.orders.lines) })).find(
    (one) => one.getAttribute('aria-haspopup') === 'dialog',
  )!;
const chooseProduct = async (row: RegExp) => {
  await user.click(await productBox());
  const sheet = within(await screen.findByRole('dialog', { name: vi.orders.product }));
  await user.click(await sheet.findByRole('radio', { name: row }));
};
const chooseCustomer = (name: string) => pickRow(user, vi.orders.customer, named(name));
const textBox = (name: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^${name}`) });

describe('a new order on a phone, in two steps', () => {
  it('goes a step at a time, "Tiếp" waiting for what its step needs, "‹" going back with what was typed kept', async () => {
    // the pills count from the device's day: the data set's
    vitest.useFakeTimers({ toFake: ['Date'] });
    vitest.setSystemTime(new Date(`${DEMO_TODAY}T09:00:00`));
    atWidth('phone');
    const drawn = openApp('/orders/new', { as: LAN, language: 'vi' });

    // the customer and the days first: nothing to go on with while nobody is chosen
    expect(await screen.findByText(stage(1))).toBeTruthy();
    expect(screen.getByRole('heading', { name: vi.orders.newTitle })).toBeTruthy();
    expect((await next()).disabled).toBe(true);
    expect((await dayPills(vi.orders.day)).filled()).toBe(vi.fields.presetToday);
    expect((await dayPills(vi.orders.deliverOn)).filled()).toBeNull();
    await chooseCustomer(FIRST.name);
    expect((await next()).disabled).toBe(false);
    await user.click(await next());

    // what is ordered: nothing to go on with until a line or a product in hand, and none while the quantity is no number
    expect(await screen.findByText(stage(2))).toBeTruthy();
    expect(screen.getByText(FIRST.name)).toBeTruthy();
    expect(screen.getByText(vi.orders.noDeliverDay)).toBeTruthy();
    expect(screen.getByRole('textbox', { name: vi.orders.note })).toBeTruthy();
    expect((await next()).disabled).toBe(true);
    expect(screen.queryByLabelText(vi.orders.quantity)).toBeNull();
    await chooseProduct(named(PRODUCT.name));
    await waitFor(async () => expect((await next()).disabled).toBe(false));
    const quantity = screen.getByLabelText<HTMLInputElement>(vi.orders.quantity);
    await user.type(quantity, 'abc');
    expect((await next()).disabled).toBe(true);
    await user.clear(quantity);
    await user.type(quantity, '3');
    await user.click(screen.getByRole('button', { name: vi.orders.addLine }));

    // back is the history's: the lines and the customer are as they were left
    await user.click(back());
    expect(await screen.findByText(stage(1))).toBeTruthy();
    expect((await customerBox()).textContent).toBe(FIRST.name);
    await user.click(await next());
    expect(screen.getAllByText(PRODUCT.name, { exact: false }).length).toBeGreaterThan(0);
    // "Sửa" in the head leads back too
    await user.click(screen.getByRole('button', { name: vi.person.edit }));
    expect(await screen.findByText(stage(1))).toBeTruthy();
    await user.click(await next());
    await keepFromPreview();

    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0]?.[0]).toMatchObject({
      customerId: FIRST.id,
      lines: [{ productId: PRODUCT.id, quantity: 3 }],
    });
  });

  it('shows the first step whose earlier one is not finished, whatever the address asks', async () => {
    atWidth('phone');
    // an old address's third or fourth stage, a step past the last and a word, on an empty form
    for (const step of ['3', '4', '9', 'two']) {
      openApp(`/orders/new?step=${step}`, { as: LAN, language: 'vi' });
      expect(await screen.findByText(stage(1))).toBeTruthy();
      cleanup();
    }
  });

  it('is opened at step 2 by its address where step 1 is done, an old address’s later stage too, and "‹" there steps back by address', async () => {
    atWidth('phone');
    for (const step of ['3', '4']) {
      openApp(`/orders/new?copy=${sentToday.id}&step=${step}`, { as: LAN, language: 'vi' });
      expect(await screen.findByText(stage(2))).toBeTruthy();
      await user.click(back());
      expect(await screen.findByText(stage(1))).toBeTruthy();
      expect((await customerBox()).textContent).toBe(sentToday.customer.name);
      cleanup();
    }
  });

  it('takes a walk-in buyer in place of a customer: the name first, the phone and the map link checked, the buyer read back and sent', async () => {
    atWidth('phone');
    const drawn = openApp('/orders/new', { as: LAN, language: 'vi' });
    await user.click(await screen.findByRole('switch', { name: vi.orders.walkIn }));

    expect(screen.queryByRole('button', { name: named(vi.orders.customer) })).toBeNull();
    expect((await next()).disabled).toBe(true);
    await user.type(textBox(vi.orders.walkInName), 'Anh Bảy');
    expect((await next()).disabled).toBe(false);
    await user.type(textBox(vi.lists.columns.phone), '123');
    expect((await next()).disabled).toBe(true);
    await user.clear(textBox(vi.lists.columns.phone));
    await user.type(textBox(vi.lists.columns.phone), '0909123456');
    await user.type(textBox(vi.lists.columns.address), '12 Lê Lợi');
    await user.click(screen.getByRole('button', { name: vi.places.addLink }));
    await user.type(textBox(vi.places.link), 'not a link');
    expect((await next()).disabled).toBe(true);
    await user.clear(textBox(vi.places.link));
    await user.type(textBox(vi.places.link), 'https://maps.app.goo.gl/abc');
    expect((await next()).disabled).toBe(false);

    // the switch off and on again keeps what was typed
    await user.click(screen.getByRole('switch', { name: vi.orders.walkIn }));
    expect(await customerBox()).toBeTruthy();
    expect((await next()).disabled).toBe(true);
    await user.click(screen.getByRole('switch', { name: vi.orders.walkIn }));
    expect(textBox(vi.orders.walkInName).value).toBe('Anh Bảy');

    await user.click(await next());
    await chooseProduct(named(PRODUCT.name));
    const sheet = await preview();
    expect(sheet.getByText('Anh Bảy')).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: vi.orders.saveDraft }));

    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0]?.[0]).toMatchObject({
      walkIn: {
        name: 'Anh Bảy',
        phone: '0909123456',
        address: '12 Lê Lợi',
        mapUrl: 'https://maps.app.goo.gl/abc',
      },
      lines: [{ productId: PRODUCT.id, quantity: 1 }],
    });
    expect(drawn.api.createOrder.mock.calls[0]?.[0]).not.toHaveProperty('customerId');
  });

  it('draws no quantity with no product chosen: what was typed counts for nothing until a product is chosen again', async () => {
    atWidth('phone');
    openApp('/orders/new', { as: LAN, language: 'vi' });
    await chooseCustomer(FIRST.name);
    await user.click(await next());
    await chooseProduct(named(PRODUCT.name));
    await user.click(screen.getByRole('button', { name: vi.orders.addLine }));
    const quantity = () => screen.queryByLabelText<HTMLInputElement>(vi.orders.quantity);
    expect(quantity()).toBeNull();

    await chooseProduct(named(DEMO_PRODUCTS[1].name));
    await user.type(quantity()!, 'abc');
    expect((await next()).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: vi.parts.unpick }));

    expect(quantity()).toBeNull();
    expect((await next()).disabled).toBe(false);
    await chooseProduct(named(DEMO_PRODUCTS[1].name));
    expect(quantity()!.value).toBe('abc');
  });

  it('closes "Tiếp" and, on a computer, "Lưu nháp" alike for a quantity that is no number', async () => {
    atWidth('phone');
    openApp('/orders/new', { as: LAN, language: 'vi' });
    await chooseCustomer(FIRST.name);
    await user.click(await next());
    await chooseProduct(named(PRODUCT.name));
    const quantity = () => screen.getByLabelText<HTMLInputElement>(vi.orders.quantity);
    await user.type(quantity(), 'abc');
    expect((await next()).disabled).toBe(true);

    atWidth('wide');
    const keep = () =>
      screen.findByRole<HTMLButtonElement>('button', { name: vi.orders.saveDraft });
    expect((await keep()).disabled).toBe(true);
    await user.clear(quantity());
    await user.type(quantity(), '3');
    expect((await keep()).disabled).toBe(false);
  });

  it('says back in the preview the planned day, the urgent mark, the lines and the note, the product in hand counted', async () => {
    vitest.useFakeTimers({ toFake: ['Date'] });
    vitest.setSystemTime(new Date(`${DEMO_TODAY}T09:00:00`));
    atWidth('phone');
    const drawn = openApp('/orders/new', { as: LAN, language: 'vi' });
    await chooseCustomer(FIRST.name);
    const planned = await dayPills(vi.orders.deliverOn);
    await user.click(planned.getByRole('button', { name: vi.fields.presetTomorrow }));
    await user.click(screen.getByRole('switch', { name: vi.orders.urgentSwitch }));
    await user.click(await next());
    expect(screen.getByRole('heading', { name: vi.orders.newTitle })).toBeTruthy();
    const day = weekdayDay(addDays(DEMO_TODAY, 1), 'vi');
    expect(screen.getByText(vi.orders.deliversOn.replace('{{day}}', day))).toBeTruthy();
    expect(screen.getByText(vi.orders.urgent)).toBeTruthy();
    await chooseProduct(named(PRODUCT.name));
    await user.type(screen.getByLabelText(vi.orders.quantity), '3');
    await user.type(screen.getByRole('textbox', { name: vi.orders.note }), 'gọi trước');
    const sheet = await preview();

    const summary = () => screen.getByRole('dialog').textContent;
    expect(summary()).toContain(shownDay(addDays(DEMO_TODAY, 1), 'vi'));
    expect(sheet.getByText(vi.orders.urgent)).toBeTruthy();
    expect(summary()).toContain(`3 ${PRODUCT.unit}`);
    expect(sheet.getByText('gọi trước')).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: vi.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0]?.[0]).toMatchObject({
      deliverOn: addDays(DEMO_TODAY, 1),
      urgent: true,
      note: 'gọi trước',
      lines: [{ productId: PRODUCT.id, quantity: 3 }],
    });
  });

  it('closes the preview at its ✕ and at the phone’s back, the order as it was', async () => {
    atWidth('phone');
    openApp('/orders/new', {
      as: LAN,
      language: 'vi',
      beside: <Back />,
    });
    await chooseCustomer(FIRST.name);
    await user.click(await next());
    await chooseProduct(named(PRODUCT.name));

    await user.click((await preview()).getByRole('button', { name: vi.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText(stage(2))).toBeTruthy();

    await preview();
    await user.click(screen.getByText('browser back'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText(stage(2))).toBeTruthy();
    expect(screen.getByText(FIRST.name)).toBeTruthy();
  });

  it('keeps all that was typed where the save is refused, the preview shut and the refusal said', async () => {
    atWidth('phone');
    openApp('/orders/new', { as: LAN, language: 'vi', cue: 'createOrder:403' });
    await chooseCustomer(FIRST.name);
    await user.click(await next());
    await chooseProduct(named(PRODUCT.name));
    await keepFromPreview();

    expect((await screen.findByRole('alert')).textContent).toContain(vi.orders.saveForbidden);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText(stage(2))).toBeTruthy();
    expect(screen.getByText(FIRST.name)).toBeTruthy();
    expect(screen.getByText(PRODUCT.name, { exact: false })).toBeTruthy();
    // and the preview opens again
    await preview();
  });
});
