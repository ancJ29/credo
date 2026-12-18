import { DEMO_CUSTOMERS, DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { addDays, type OrderDoc, phoneShown } from '@credo/shared';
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
const heading = (number: string) =>
  screen.findByRole('heading', {
    level: 2,
    name: vi.orders.orderTitle.replace('{{number}}', number),
  });
/** The names of the quick acts under the card, in the order they stand: the page's filled button (the step) over the row, then the row's; none where neither is drawn. */
const acts = () => {
  const row = screen.queryByRole('group', { name: vi.orders.acts });
  const main = [...document.querySelectorAll('[data-meaning="main"]')].map(
    (act) => act.textContent,
  );
  return [
    ...main,
    ...(row ? [...row.querySelectorAll('button, a')].map((act) => act.textContent) : []),
  ];
};
/** A folded row's press, named by its title. */
const row = (title: string) => screen.findByRole('button', { name: title });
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
  it('is a card: the way back to the orders, the number with its state, the customer as its line and no code', async () => {
    atWidth('phone');
    openApp(at(sentToday), { as: LAN, language: 'vi' });
    const title = await heading(sentToday.number);

    expect(screen.queryByRole('link', { name: vi.orders.back })).toBeNull();
    const dock = within(screen.getByTestId('record-dock'));
    expect(dock.getByRole('button', { name: vi.dock.back })).toBeTruthy();
    expect(dock.getByRole('link', { name: vi.nav.orders }).getAttribute('href')).toBe('/orders');
    const card = title.parentElement!.parentElement!.textContent ?? '';
    expect(card).toContain(vi.orders.state.confirmed);
    expect(card).toContain(sentToday.customer.name);
    expect(card).not.toContain(sentToday.customer.code);
  });

  it('is a register of three folded rows, each with its grey line, and the danger row last', async () => {
    atWidth('phone');
    openApp(at(many), { as: LAN, language: 'vi' });
    await heading(many.number);

    const details = await row(vi.orders.details);
    expect(details.getAttribute('aria-expanded')).toBe('false');
    expect(details.textContent).toContain('/');
    const goods = await row(vi.orders.lines);
    expect(goods.textContent).toContain(
      vi.orders.linesHeld.replace('{{count}}', String(many.lines.length)).split('{{total}}')[0],
    );
    const sent = await row(vi.orders.sentTitle);
    expect(sent.textContent).toContain(
      vi.orders.byDriver.replace('{{name}}', many.request!.driver.name),
    );
    const names = screen.getAllByRole('button', { expanded: false }).map((one) => one.textContent);
    expect(names.at(-1)).toContain(vi.parts.dangerZone);
  });

  it('opens the details row to the day and the customer with the number, the goods row to the lines and the total', async () => {
    atWidth('phone');
    openApp(at(sentToday), { as: LAN, language: 'vi' });
    await heading(sentToday.number);

    await user.click(await row(vi.orders.details));
    expect((await row(vi.orders.details)).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(vi.orders.day)).toBeTruthy();
    expect(screen.getByText(phoneShown(sentToday.customer.extra['phone'] as string))).toBeTruthy();
    await user.click(await row(vi.orders.lines));
    expect(screen.getByText(sentToday.lines[0].name, { exact: false })).toBeTruthy();
    expect(screen.getByText(vi.orders.total)).toBeTruthy();
  });

  it('opens the request row to one press with its number and driver, which opens the request', async () => {
    atWidth('phone');
    openApp(at(sentToday), { as: LAN, language: 'vi' });
    await heading(sentToday.number);

    await user.click(await row(vi.orders.sentTitle));
    await user.click(
      await screen.findByRole('link', {
        name: new RegExp(`^${sentToday.request!.number}`),
      }),
    );
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: vi.orders.requestTitle.replace('{{number}}', sentToday.request!.number),
      }),
    ).toBeTruthy();
  });

  it('says in its row that an unsent order has no request, whole when it is opened', async () => {
    atWidth('phone');
    openApp(at(cancelled), { as: LAN, language: 'vi' });
    await heading(cancelled.number);

    expect((await row(vi.orders.sentTitle)).textContent).toContain(vi.orders.noRequest);
    await user.click(await row(vi.orders.sentTitle));
    expect(screen.getAllByText(vi.orders.noRequest)).toHaveLength(2);
    // a cancelled order has no step: no quick act but the call, no danger row
    expect(screen.queryByRole('button', { name: vi.parts.dangerZone })).toBeNull();
  });

  it('draws one line for one item', async () => {
    atWidth('phone');
    expect(sentToday.lines).toHaveLength(1);
    openApp(at(sentToday), { as: LAN, language: 'vi' });
    await heading(sentToday.number);
    expect((await row(vi.orders.lines)).textContent).toContain(
      vi.orders.linesHeldOne.replace('{{count}}', '1').split('{{total}}')[0],
    );
  });

  it('calls the customer where a number is held, and draws no call where none is', async () => {
    atWidth('phone');
    openApp(at(sentToday), { as: LAN, language: 'vi' });
    await heading(sentToday.number);
    expect(acts()).toEqual([vi.staff.call]);
    expect(screen.getByRole('link', { name: vi.staff.call }).getAttribute('href')).toBe(
      `tel:${(sentToday.customer.extra['phone'] as string).replace(/\D/g, '')}`,
    );
  });

  it('draws no call where no number is held: a reader who may only see has no quick act at all, and the office only its step', async () => {
    atWidth('phone');
    openApp(at(unsent), { as: LAN, language: 'vi', override: changing(withoutNumber) });
    await heading(unsent.number);
    expect(acts()).toEqual([vi.orders.sendAgain]);
    cleanup();

    openApp(at(draftToday), {
      language: 'vi',
      override: (spied, original) => {
        MAY_SEE.override(spied);
        changing(withoutNumber)(spied, original);
      },
    });
    await heading(draftToday.number);
    expect(screen.queryByRole('group', { name: vi.orders.acts })).toBeNull();
    expect(screen.queryByRole('button', { name: vi.parts.dangerZone })).toBeNull();
  });

  it('a reader who may only see gets the call and no step', async () => {
    atWidth('phone');
    openApp(at(draftToday), { language: 'vi', ...MAY_SEE });
    await heading(draftToday.number);
    expect(acts()).toEqual([vi.staff.call]);
    expect(screen.queryByRole('button', { name: vi.orders.confirm })).toBeNull();
  });
});

describe('an order on a phone, its steps', () => {
  it('confirms a draft from its quick act: a dialog asks the driver and the day, and the page says it is done', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);
    expect(acts()).toEqual([vi.orders.confirm, vi.staff.call]);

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
    const drawn = openApp(at(draftToday), { as: LAN, language: 'vi' });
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
    openApp(at(draftToday), { as: LAN, language: 'vi', cue: 'confirmOrder:503' });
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
    openApp(at(draftToday), { as: LAN, language: 'vi', cue: 'confirmOrder:503' });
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
    const drawn = openApp(at(draftToday), { as: LAN, language: 'vi', cue: 'cancelOrder:503' });
    await heading(draftToday.number);
    await user.click(await row(vi.parts.dangerZone));
    await user.click(await screen.findByRole('button', { name: vi.orders.cancelOrder }));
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
    openApp(at(draftToday), { as: LAN, language: 'vi', noDrivers: true });
    await heading(draftToday.number);
    await user.click(await screen.findByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    expect((await within(dialog).findByRole('alert')).textContent).toContain(vi.orders.noDrivers);
    expect(within(dialog).queryByRole('button', { name: vi.orders.confirmSubmit })).toBeNull();
  });

  it('sends an order again from its quick act once its request is gone, and the act leaves with it', async () => {
    atWidth('phone');
    const drawn = openApp(at(unsent), { as: LAN, language: 'vi' });
    await heading(unsent.number);
    expect(acts()).toEqual([vi.orders.sendAgain, vi.staff.call]);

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

  it('cancels from the danger row of the register, asked once in a sheet', async () => {
    atWidth('phone');
    const drawn = openApp(at(sentToday), { as: LAN, language: 'vi' });
    await heading(sentToday.number);

    await user.click(await row(vi.parts.dangerZone));
    await user.click(await screen.findByRole('button', { name: vi.orders.cancelOrder }));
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
    const drawn = openApp(at(sentToday), { as: LAN, language: 'vi' });
    await heading(sentToday.number);

    await user.click(await row(vi.parts.dangerZone));
    await user.click(await screen.findByRole('button', { name: vi.orders.cancelOrder }));
    const sheet = await screen.findByRole('dialog');
    await user.click(within(sheet).getByRole('button', { name: vi.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.cancelOrder).not.toHaveBeenCalled();
  });

  it('says a cancel failed above the danger row, and keeps the draft read under its card', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi', cue: 'cancelOrder:503' });
    await heading(draftToday.number);

    await user.click(await row(vi.parts.dangerZone));
    await user.click(await screen.findByRole('button', { name: vi.orders.cancelOrder }));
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
    openApp(at(draftToday), { as: LAN, language: 'vi', cue: 'cancelOrder:403' });
    await heading(draftToday.number);

    await user.click(await row(vi.parts.dangerZone));
    await user.click(await screen.findByRole('button', { name: vi.orders.cancelOrder }));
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
/** The pencil of the card. */
const pencil = () => screen.findByRole('button', { name: vi.person.edit });
/** The goods row's grey line and its state, read by the row's press. */
const folded = (title: string) => screen.getByRole('button', { name: title, expanded: false });

describe('a draft on a phone', () => {
  it('is read first: the pencil in the card, the call and Confirm under it, the three rows folded, the danger row last, and no box', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);

    expect(await pencil()).toBeTruthy();
    expect(acts()).toEqual([vi.orders.confirm, vi.staff.call]);
    for (const title of [vi.orders.details, vi.orders.lines, vi.orders.sentTitle]) {
      expect(folded(title)).toBeTruthy();
    }
    const names = screen.getAllByRole('button', { expanded: false }).map((one) => one.textContent);
    expect(names.at(-1)).toContain(vi.parts.dangerZone);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: vi.orders.saveDraft })).toBeNull();
  });

  it('is read without the pencil by whoever may only see', async () => {
    atWidth('phone');
    openApp(at(draftToday), { language: 'vi', ...MAY_SEE });
    await heading(draftToday.number);

    expect(screen.queryByRole('button', { name: vi.person.edit })).toBeNull();
  });

  it('opens every box behind the pencil: the customer, the product with its quantity and add, each line with its removal, the save full width at the foot, and no quick act or danger row', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);
    await user.click(await pencil());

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
    expect(screen.getByRole('button', { name: vi.person.stopEdit })).toBeTruthy();
    expect(screen.queryByRole('group', { name: vi.orders.acts })).toBeNull();
    expect(screen.queryByRole('button', { name: vi.parts.dangerZone })).toBeNull();
    expect(screen.queryByRole('button', { name: vi.orders.details })).toBeNull();
  });

  it('reads a moved price under its line with the goods row open, before the confirm, and no word of it where nothing moved', async () => {
    atWidth('phone');
    openApp(at(draftYesterday), { as: LAN, language: 'vi' });
    await heading(draftYesterday.number);

    expect(
      await screen.findByRole('button', { name: vi.orders.lines, expanded: true }),
    ).toBeTruthy();
    expect(screen.getAllByText(priceMoved)).toHaveLength(1);
    expect(folded(vi.orders.details)).toBeTruthy();
    cleanup();

    openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);
    expect(await row(vi.orders.lines)).toBeTruthy();
    expect(folded(vi.orders.lines)).toBeTruthy();
    expect(screen.queryAllByText(priceMoved)).toHaveLength(0);
  });

  it('says a moved price under the line’s grey line, and a press of its removal takes the line off, Hủy dropping it', async () => {
    atWidth('phone');
    openApp(at(draftYesterday), { as: LAN, language: 'vi' });
    await heading(draftYesterday.number);
    await user.click(await pencil());

    expect(await screen.findAllByText(priceMoved)).toHaveLength(1);
    const first = draftYesterday.lines[0];
    await user.click(
      screen.getByRole('button', { name: vi.orders.removeLine.replace('{{name}}', first.name) }),
    );
    expect(screen.queryAllByText(priceMoved)).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: vi.person.stopEdit }));
    // the goods row is open where a price moved
    expect(screen.getByRole('button', { name: vi.orders.lines, expanded: true })).toBeTruthy();
    expect(screen.getByText(first.name, { exact: false })).toBeTruthy();
  });

  it('saves with Lưu nháp and reads again with the row it changed open and the other closed', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftYesterday), { as: LAN, language: 'vi' });
    await heading(draftYesterday.number);
    await user.click(await pencil());
    await user.click(await screen.findByRole('button', { name: vi.orders.saveDraft }));

    expect(drawn.api.saveOrder).toHaveBeenCalledOnce();
    expect((await screen.findByRole('status')).textContent).toBe(vi.orders.done.saved);
    expect(screen.queryByRole('button', { name: vi.orders.saveDraft })).toBeNull();
    expect(screen.getByRole('button', { name: vi.orders.lines, expanded: true })).toBeTruthy();
    expect(folded(vi.orders.details)).toBeTruthy();
    // a moved price applied: the note is gone with the form
    expect(screen.queryAllByText(priceMoved)).toHaveLength(0);
  });

  it('reads at once after a save of typed changes: the form is not drawn one more time', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);
    await user.click(await pencil());
    const other = DEMO_CUSTOMERS.find((one) => one.id !== draftToday.customer.id)!;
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

  it('opens the details row when the customer was changed', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);
    await user.click(await pencil());
    const other = DEMO_CUSTOMERS.find((one) => one.id !== draftToday.customer.id)!;
    await choose(
      user,
      await screen.findByRole('combobox', { name: new RegExp(`^${vi.orders.customer}`) }),
      named(other.name),
    );
    await user.click(screen.getByRole('button', { name: vi.orders.saveDraft }));

    await waitFor(() => expect(drawn.api.saveOrder).toHaveBeenCalledOnce());
    expect(
      await screen.findByRole('button', { name: vi.orders.details, expanded: true }),
    ).toBeTruthy();
    expect(folded(vi.orders.lines)).toBeTruthy();
  });

  it('says a save over someone else’s newer order, keeps what was typed and reads theirs again on the act', async () => {
    atWidth('phone');
    const drawn = openApp(at(draftToday), { as: LAN, language: 'vi', cue: 'saveOrder:409' });
    await heading(draftToday.number);
    await user.click(await pencil());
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
    await user.click(await pencil());
    const other = DEMO_CUSTOMERS.find((one) => one.id !== draftToday.customer.id)!;
    await choose(
      user,
      await screen.findByRole('combobox', { name: new RegExp(`^${vi.orders.customer}`) }),
      named(other.name),
    );
    await user.click(screen.getByRole('button', { name: vi.orders.saveDraft }));

    expect((await screen.findByRole('alert')).textContent).toContain(vi.orders.saveForbidden);
  });
});
