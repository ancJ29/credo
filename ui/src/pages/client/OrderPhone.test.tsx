import { DEMO_CUSTOMERS, DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { addDays, isWalkIn, type OrderDoc, phoneShown } from '@credo/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders, holdOrders, orderDaysRead } from '../../../tests/orders';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const vi = DICTIONARIES.vi;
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
  it('is a head: the number with the state, the day and the total, the customer as a card with their name and phone, and no code', async () => {
    atWidth('phone');
    openApp(at(sentToday), { as: LAN, language: 'vi' });
    const title = await heading(sentToday.number);

    expect(screen.queryByRole('link', { name: vi.orders.back })).toBeNull();
    const dock = within(screen.getByTestId('record-dock'));
    expect(dock.getByRole('button', { name: vi.dock.back })).toBeTruthy();
    expect(dock.getByRole('link', { name: vi.nav.orders }).getAttribute('href')).toBe('/orders');
    const head = title.closest('[class*="_head_"]')!.textContent ?? '';
    // a company that sets nothing names a confirmed order's first status "Mới"
    expect(head).toContain('Mới');
    expect(head).toContain(sentToday.customer.name);
    expect(head).toContain(phoneShown(sentToday.customer.extra['phone'] as string));
    expect(head).not.toContain(customerOf(sentToday).code);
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
    expect(request.textContent).toContain(vi.orders.forDay.split('{{')[0]);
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

    expect(await within(panel()).findByText(vi.orders.daysTitle)).toBeTruthy();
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

  it('calls the customer from the ⋯ menu where a number is held, and draws no call where none is', async () => {
    atWidth('phone');
    openApp(at(sentToday), { as: LAN, language: 'vi' });
    await heading(sentToday.number);
    expect(await menu()).toContain(vi.staff.call);
    cleanup();

    openApp(at(unsent), { as: LAN, language: 'vi', override: changing(withoutNumber) });
    await heading(unsent.number);
    expect(await menu()).not.toContain(vi.staff.call);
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
    expect(await menu()).toEqual([vi.staff.call]);
    expect(screen.queryByRole('button', { name: vi.orders.confirm })).toBeNull();
  });
});

describe('an order on a phone, its steps', () => {
  it('confirms a draft from its quick act: a dialog asks the driver and the day, and the page says it is done', async () => {
    atWidth('phone');
    // a company on credo's own press: the confirm asks the driver and the day in a dialog
    const drawn = openApp(at(draftToday), { as: LAN, language: 'vi', bareFlow: true });
    await heading(draftToday.number);
    expect(moves()).toEqual([vi.orders.confirm]);
    expect(cancelIsLast()).toBe(true);

    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    const submit = within(dialog).getByRole('button', { name: vi.orders.confirmSubmit });
    await waitFor(() => expect(submit.hasAttribute('disabled')).toBe(true));
    await choose(
      user,
      await within(dialog).findByRole('combobox', { name: vi.orders.driver }),
      named('Đặng Hoài Nam'),
    );
    expect(submit.hasAttribute('disabled')).toBe(false);
    await user.click(submit);

    expect(drawn.api.confirmOrder).toHaveBeenCalledOnce();
    expect((await screen.findByRole('status')).textContent).toContain('GH-');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(
      screen.getAllByText(vi.orders.state.confirmed).some((one) => one.closest('[data-status]')),
    ).toBe(true);
  });

  it('draws the newer order a pull brings after the page itself wrote one', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftToday), { as: LAN, language: 'vi', bareFlow: true });
    await heading(draftToday.number);
    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    await choose(
      user,
      await within(dialog).findByRole('combobox', { name: vi.orders.driver }),
      named('Đặng Hoài Nam'),
    );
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
      bareFlow: true,
      cue: 'confirmOrder:503',
    });
    await heading(draftToday.number);
    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    await choose(
      user,
      await within(dialog).findByRole('combobox', { name: vi.orders.driver }),
      named('Đặng Hoài Nam'),
    );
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
      bareFlow: true,
      cue: 'confirmOrder:503',
    });
    await heading(draftToday.number);
    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    await choose(
      user,
      await within(dialog).findByRole('combobox', { name: vi.orders.driver }),
      named('Đặng Hoài Nam'),
    );
    await user.click(within(dialog).getByRole('button', { name: vi.orders.confirmSubmit }));

    await within(dialog).findByRole('alert');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('keeps a failed cancel’s message out of the confirm’s dialog and on the page after that dialog closes', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftToday), {
      as: LAN,
      language: 'vi',
      bareFlow: true,
      cue: 'cancelOrder:503',
    });
    await heading(draftToday.number);
    await user.click(await cancelPress());
    await user.click(await screen.findByRole('radio', { name: vi.orders.reasonChangedMind }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: vi.orders.cancelOrderConfirm.replace('{{number}}', draftToday.number),
      }),
    );
    await screen.findByRole('alert');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('alert')).toBeNull();
    // a confirm that runs does not bring the failed cancel's sheet up again
    drawn.api.confirmOrder.mockImplementation(() => new Promise(() => undefined));
    await choose(
      user,
      await within(dialog).findByRole('combobox', { name: vi.orders.driver }),
      named('Đặng Hoài Nam'),
    );
    await user.click(within(dialog).getByRole('button', { name: vi.orders.confirmSubmit }));
    expect(drawn.api.confirmOrder).toHaveBeenCalledOnce();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);

    await user.click(within(dialog).getByRole('button', { name: vi.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await screen.findByRole('alert')).textContent).toContain(vi.orders.stepFailed);
  });

  it('says there is no one to send to when no one may deliver', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi', bareFlow: true, noDrivers: true });
    await heading(draftToday.number);
    await user.click(await screen.findByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    expect((await within(dialog).findByRole('alert')).textContent).toContain(vi.orders.noDrivers);
    expect(within(dialog).queryByRole('button', { name: vi.orders.confirmSubmit })).toBeNull();
  });

  it('sends an order again from its quick act once its request is gone, and the act leaves with it', async () => {
    atWidth('phone');
    const drawn = openApp(at(unsent), { as: LAN, language: 'vi', bareFlow: true });
    await heading(unsent.number);
    expect(moves()).toContain(vi.orders.sendAgain);
    expect(moves()).not.toContain(vi.orders.cancelOrder);
    expect(cancelIsLast()).toBe(true);

    await user.click(screen.getByRole('button', { name: vi.orders.sendAgain }));
    const dialog = await screen.findByRole('dialog');
    await choose(
      user,
      await within(dialog).findByRole('combobox', { name: vi.orders.driver }),
      named('Đặng Hoài Nam'),
    );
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
    await choose(
      user,
      await within(dialog).findByRole('combobox', { name: vi.orders.driver }),
      named('Đặng Hoài Nam'),
    );
    await user.click(within(dialog).getByRole('button', { name: vi.orders.sendAgainSubmit }));

    expect((await within(dialog).findByRole('alert')).textContent).toContain(vi.orders.conflict);
    await user.click(within(dialog).getByRole('button', { name: vi.orders.showTheirs }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('cancels from the status row’s last button, asked once in a sheet', async () => {
    atWidth('phone');
    const drawn = openApp(at(sentToday), { as: LAN, language: 'vi', bareFlow: true });
    await heading(sentToday.number);

    await user.click(await cancelPress());
    await user.click(await screen.findByRole('radio', { name: vi.orders.reasonChangedMind }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: vi.orders.cancelOrderConfirm.replace('{{number}}', sentToday.number),
      }),
    );
    expect(drawn.api.cancelOrder).toHaveBeenCalledOnce();
    expect((await screen.findByRole('status')).textContent).toBe(vi.orders.done.cancelled);
  });

  it('lets the sheet go with its close, nothing cancelled', async () => {
    atWidth('phone');
    const drawn = openApp(at(sentToday), { as: LAN, language: 'vi', bareFlow: true });
    await heading(sentToday.number);

    await user.click(await cancelPress());
    const sheet = await screen.findByRole('dialog');
    await user.click(within(sheet).getByRole('button', { name: vi.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.cancelOrder).not.toHaveBeenCalled();
  });

  it('says a cancel failed above the tabs, and keeps the draft read under its head', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi', bareFlow: true, cue: 'cancelOrder:503' });
    await heading(draftToday.number);

    await user.click(await cancelPress());
    await user.click(await screen.findByRole('radio', { name: vi.orders.reasonChangedMind }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: vi.orders.cancelOrderConfirm.replace('{{number}}', draftToday.number),
      }),
    );
    expect((await screen.findByRole('alert')).textContent).toContain(vi.orders.stepFailed);
    expect(screen.queryByRole('button', { name: vi.orders.saveDraft })).toBeNull();
  });

  it('says a cancel the server refuses is not allowed, in the cancel’s words', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi', bareFlow: true, cue: 'cancelOrder:403' });
    await heading(draftToday.number);

    await user.click(await cancelPress());
    await user.click(await screen.findByRole('radio', { name: vi.orders.reasonChangedMind }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: vi.orders.cancelOrderConfirm.replace('{{number}}', draftToday.number),
      }),
    );
    const text = (await screen.findByRole('alert')).textContent;
    expect(text).toContain(vi.orders.cancelOrderForbidden);
    expect(text).not.toContain(vi.orders.sendForbidden);
  });
});

const draftYesterday = DEMO_ORDERS.find(
  (one) => one.day === addDays(DEMO_TODAY, -1) && one.state === 'draft',
)!;
/** The edit of a draft is the first act of the ⋯ menu: pressed, the boxes open. */
const pencil = () => inMenu(vi.orders.correct);

describe('a draft on a phone', () => {
  it('is read first: the status row with "Mới", the three tabs, the cancel last, the edit in the ⋯ menu, and no box', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);

    // a company that sets nothing confirms a draft with one press, its first status's act
    expect(moves()).toEqual(['Chốt đơn']);
    expect(cancelIsLast('Hủy')).toBe(true);
    // the phone's menu holds the urgent mark too (the page's other presses have none for it)
    expect(await menu()).toEqual([
      vi.orders.correct,
      vi.orders.urgentOn,
      vi.orders.copy,
      vi.staff.call,
    ]);
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: vi.orders.saveDraft })).toBeNull();
  });

  it('is read without the edit by whoever may only see', async () => {
    atWidth('phone');
    openApp(at(draftToday), { language: 'vi', ...MAY_SEE });
    await heading(draftToday.number);

    expect(await menu()).not.toContain(vi.orders.correct);
  });

  it('opens every box behind the edit: the customer, the product with its quantity and add, each line with its removal, the save full width at the foot, and the way out in the title row', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);
    await pencil();

    expect(
      await screen.findByRole('combobox', { name: new RegExp(`^${vi.orders.customer}`) }),
    ).toBeTruthy();
    expect(screen.getByRole('combobox', { name: vi.orders.product })).toBeTruthy();
    expect(
      screen.getByRole('textbox', { name: new RegExp(`^${vi.orders.quantity}`) }),
    ).toBeTruthy();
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
      screen.getByRole('button', { name: vi.orders.removeLine.replace('{{name}}', first.name) }),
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
    await choose(
      user,
      await screen.findByRole('combobox', { name: new RegExp(`^${vi.orders.customer}`) }),
      named(other.name),
    );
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
    await choose(
      user,
      await screen.findByRole('combobox', { name: new RegExp(`^${vi.orders.customer}`) }),
      named(other.name),
    );
    await user.click(screen.getByRole('button', { name: vi.orders.saveDraft }));

    await waitFor(() => expect(drawn.api.saveOrder).toHaveBeenCalledOnce());
    // the head's card names them, once: the information tab does not say them again
    expect(
      (await screen.findAllByRole('link', { name: new RegExp(`^${other.name}`) })).length,
    ).toBe(1);
    expect((await tab(vi.orders.tabInfo)).getAttribute('aria-selected')).toBe('true');
  });

  it('says a save over someone else’s newer order, keeps what was typed and reads theirs again on the act', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftToday), { as: LAN, language: 'vi', cue: 'saveOrder:409' });
    await heading(draftToday.number);
    await pencil();
    await user.click(
      await screen.findByRole('button', {
        name: vi.orders.removeLine.replace('{{name}}', draftToday.lines[0].name),
      }),
    );
    await choose(
      user,
      screen.getByRole('combobox', { name: vi.orders.product }),
      new RegExp(DEMO_PRODUCTS[1].name),
    );
    await user.click(screen.getByRole('button', { name: vi.orders.addLine }));
    await user.click(screen.getByRole('button', { name: vi.orders.saveDraft }));

    expect((await screen.findByRole('alert')).textContent).toContain(vi.orders.conflict);
    const reads = orderDaysRead(drawn.api).length;
    await user.click(screen.getByRole('button', { name: vi.orders.showTheirs }));
    await waitFor(() => expect(orderDaysRead(drawn.api).length).toBe(reads + 1));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(
      screen.getByRole('button', {
        name: vi.orders.removeLine.replace('{{name}}', draftToday.lines[0].name),
      }),
    ).toBeTruthy();
  });

  it('says a save that was refused for the person', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi', cue: 'saveOrder:403' });
    await heading(draftToday.number);
    await pencil();
    const other = DEMO_CUSTOMERS.find((one) => one.id !== customerOf(draftToday).id)!;
    await choose(
      user,
      await screen.findByRole('combobox', { name: new RegExp(`^${vi.orders.customer}`) }),
      named(other.name),
    );
    await user.click(screen.getByRole('button', { name: vi.orders.saveDraft }));

    expect((await screen.findByRole('alert')).textContent).toContain(vi.orders.saveForbidden);
  });
});

const FIRST = DEMO_CUSTOMERS[0];
const PRODUCT = DEMO_PRODUCTS[0];
const stage = (n: number) =>
  vi.orders.stepHead.replace('{{n}}', String(n)).replace('{{count}}', '4');
const next = () => screen.findByRole<HTMLButtonElement>('button', { name: vi.orders.stepNext });
const back = () => screen.getByRole('button', { name: vi.orders.stepBack });
const customerBox = () =>
  screen.findByRole<HTMLInputElement>('combobox', {
    name: new RegExp(`^${vi.orders.customer}`),
  });
const productBox = () =>
  screen.findByRole<HTMLInputElement>('combobox', { name: vi.orders.product });
const textBox = (name: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^${name}`) });

describe('a new order on a phone, in four stages', () => {
  it('goes a stage at a time, "Tiếp" waiting for what its stage needs, "Quay lại" going back with what was typed kept', async () => {
    atWidth('phone');
    const drawn = openApp('/orders/new', { as: LAN, language: 'vi' });

    // the customer first: nothing to go back to, and nothing to go on with
    expect(await screen.findByText(stage(1))).toBeTruthy();
    expect(screen.getByRole('heading', { name: vi.orders.stage1 })).toBeTruthy();
    expect((await next()).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: vi.orders.stepBack })).toBeNull();
    await choose(user, await customerBox(), named(FIRST.name));
    expect((await next()).disabled).toBe(false);
    await user.click(await next());

    // the day: both boxes are valid as they start
    expect(await screen.findByText(stage(2))).toBeTruthy();
    expect(screen.getByRole('heading', { name: vi.orders.stage2 })).toBeTruthy();
    expect(textBox(vi.orders.day)).toBeTruthy();
    expect(textBox(vi.orders.deliverOn).value).toBe('');
    await user.click(await next());

    // the products: nothing to go on with until a line or a product in hand, and none while the quantity is no number
    expect(await screen.findByText(stage(3))).toBeTruthy();
    expect((await next()).disabled).toBe(true);
    await choose(user, await productBox(), named(PRODUCT.name));
    await waitFor(async () => expect((await next()).disabled).toBe(false));
    const quantity = screen.getByLabelText<HTMLInputElement>(vi.orders.quantity);
    await user.type(quantity, 'abc');
    expect((await next()).disabled).toBe(true);
    await user.clear(quantity);
    await user.type(quantity, '3');
    await user.click(screen.getByRole('button', { name: vi.orders.addLine }));
    await user.click(await next());

    // the note, with the order read back, and the save
    expect(await screen.findByText(stage(4))).toBeTruthy();
    expect(screen.getByRole('heading', { name: vi.orders.stage4 })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: vi.orders.note })).toBeTruthy();
    expect(screen.getByText(FIRST.name)).toBeTruthy();
    expect(screen.queryByRole('button', { name: vi.orders.stepNext })).toBeNull();

    // back is the history's: the lines and the customer are as they were left
    await user.click(back());
    expect(await screen.findByText(stage(3))).toBeTruthy();
    expect(screen.getAllByText(PRODUCT.name, { exact: false }).length).toBeGreaterThan(0);
    await user.click(back());
    await user.click(back());
    expect(await screen.findByText(stage(1))).toBeTruthy();
    expect((await customerBox()).value).toBe(FIRST.name);
    await user.click(await next());
    await user.click(await next());
    await user.click(await next());
    await user.click(screen.getByRole('button', { name: vi.orders.saveDraft }));

    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0]?.[0]).toMatchObject({
      customerId: FIRST.id,
      lines: [{ productId: PRODUCT.id, quantity: 3 }],
    });
  });

  it('shows the first stage whose earlier ones are not finished, whatever the address asks', async () => {
    atWidth('phone');
    openApp('/orders/new?step=3', { as: LAN, language: 'vi' });
    expect(await screen.findByText(stage(1))).toBeTruthy();
    cleanup();

    // a step that is no stage reads as the first
    openApp('/orders/new?step=9', { as: LAN, language: 'vi' });
    expect(await screen.findByText(stage(1))).toBeTruthy();
    cleanup();
    openApp('/orders/new?step=two', { as: LAN, language: 'vi' });
    expect(await screen.findByText(stage(1))).toBeTruthy();
  });

  it('is opened at a stage by its address where the stages before it are done, and "Quay lại" there steps back by address', async () => {
    atWidth('phone');
    openApp(`/orders/new?copy=${sentToday.id}&step=2`, { as: LAN, language: 'vi' });

    expect(await screen.findByText(stage(2))).toBeTruthy();
    await user.click(back());
    expect(await screen.findByText(stage(1))).toBeTruthy();
    expect((await customerBox()).value).toBe(sentToday.customer.name);
  });

  it('takes a walk-in buyer in place of a customer: the name first, the phone and the map link checked, the buyer read back and sent', async () => {
    atWidth('phone');
    const drawn = openApp('/orders/new', { as: LAN, language: 'vi' });
    await user.click(await screen.findByRole('switch', { name: vi.orders.walkIn }));

    expect(
      screen.queryByRole('combobox', { name: new RegExp(`^${vi.orders.customer}`) }),
    ).toBeNull();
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
    await user.click(await next());
    await choose(user, await productBox(), named(PRODUCT.name));
    await user.click(await next());
    expect(await screen.findByText('Anh Bảy')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: vi.orders.saveDraft }));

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
});
