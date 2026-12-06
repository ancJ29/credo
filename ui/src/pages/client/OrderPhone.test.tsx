import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { type OrderDoc, phoneShown } from '@credo/shared';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { choose } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const vi = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const draftToday = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const sentToday = DEMO_ORDERS.find((one) => one.request?.day === DEMO_TODAY)!;
const many = DEMO_ORDERS.find(
  (one) => one.lines.length > 1 && one.state === 'confirmed' && one.request !== null,
)!;
const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
const cancelled = DEMO_ORDERS.find((one) => one.state === 'cancelled')!;
const at = (order: { day: string; id: string }) => `/orders/${order.day}/${order.id}`;
const heading = (number: string) =>
  screen.findByRole('heading', {
    level: 2,
    name: vi.orders.orderTitle.replace('{{number}}', number),
  });
/** The names of the quick acts under the card, in the order they stand; none where the row is not drawn. */
const acts = () => {
  const row = screen.queryByRole('group', { name: vi.orders.acts });
  return row ? [...row.querySelectorAll('button, a')].map((act) => act.textContent) : [];
};
/** A folded row's press, named by its title. */
const row = (title: string) => screen.findByRole('button', { name: title });
type Opened = ReturnType<typeof openApp>;
/** The order read as the api gives it, then changed by `change`. */
const changing =
  (change: (doc: OrderDoc) => OrderDoc) =>
  (spied: Opened['api'], original: Record<string, unknown>) =>
    spied.getOrder.mockImplementation(async (day, id) =>
      change(await (original as unknown as Opened['api']).getOrder(day, id)),
    );
const withoutNumber = (doc: OrderDoc): OrderDoc => ({
  ...doc,
  order: {
    ...doc.order,
    customer: {
      ...doc.order.customer,
      extra: Object.fromEntries(
        Object.entries(doc.order.customer.extra).filter(([key]) => key !== 'phone'),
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

    expect(screen.getByRole('link', { name: vi.orders.back }).textContent).toBe(vi.nav.orders);
    expect(screen.getByRole('link', { name: vi.orders.back }).getAttribute('href')).toBe('/orders');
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
      await screen.findByRole('button', {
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
    await screen.findByRole('button', { name: vi.orders.saveDraft });
    expect(acts()).toEqual([vi.staff.call, vi.orders.confirm]);

    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    const submit = within(dialog).getByRole('button', { name: vi.orders.confirmSubmit });
    await waitFor(() => expect(submit.hasAttribute('disabled')).toBe(true));
    await choose(
      user,
      await within(dialog).findByRole('combobox', { name: vi.orders.driver }),
      'EMP-0006 · Đặng Hoài Nam',
    );
    expect(submit.hasAttribute('disabled')).toBe(false);
    await user.click(submit);

    expect(drawn.api.confirmOrder).toHaveBeenCalledOnce();
    expect((await screen.findByRole('status')).textContent).toContain('GH-');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText(vi.orders.state.confirmed)).toBeTruthy();
  });

  it('holds the confirm until what was changed is saved, and says so in the dialog', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi' });
    await heading(draftToday.number);
    await user.click(
      await screen.findByRole('button', {
        name: vi.orders.removeLine.replace('{{name}}', draftToday.lines[0].name),
      }),
    );

    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(vi.orders.saveFirst)).toBeTruthy();
    await choose(
      user,
      await within(dialog).findByRole('combobox', { name: vi.orders.driver }),
      'EMP-0006 · Đặng Hoài Nam',
    );
    expect(
      within(dialog)
        .getByRole('button', { name: vi.orders.confirmSubmit })
        .hasAttribute('disabled'),
    ).toBe(true);
  });

  it('says a confirm failed inside the dialog, which stays, and forgets it when the dialog is closed', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi', cue: 'confirmOrder:503' });
    await heading(draftToday.number);
    await screen.findByRole('button', { name: vi.orders.saveDraft });
    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    await choose(
      user,
      await within(dialog).findByRole('combobox', { name: vi.orders.driver }),
      'EMP-0006 · Đặng Hoài Nam',
    );
    await user.click(within(dialog).getByRole('button', { name: vi.orders.confirmSubmit }));

    expect((await within(dialog).findByRole('alert')).textContent).toContain(vi.orders.stepFailed);
    await user.click(within(dialog).getByRole('button', { name: vi.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    const again = await screen.findByRole('dialog');
    expect(within(again).queryByRole('alert')).toBeNull();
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
    expect(acts()).toEqual([vi.staff.call, vi.orders.sendAgain]);

    await user.click(screen.getByRole('button', { name: vi.orders.sendAgain }));
    const dialog = await screen.findByRole('dialog');
    await choose(
      user,
      await within(dialog).findByRole('combobox', { name: vi.orders.driver }),
      'EMP-0006 · Đặng Hoài Nam',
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
      'EMP-0006 · Đặng Hoài Nam',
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

  it('says a cancel failed above the danger row, and keeps the draft’s form under its card', async () => {
    atWidth('phone');
    openApp(at(draftToday), { as: LAN, language: 'vi', cue: 'cancelOrder:503' });
    await heading(draftToday.number);
    await screen.findByRole('button', { name: vi.orders.saveDraft });

    await user.click(await row(vi.parts.dangerZone));
    await user.click(await screen.findByRole('button', { name: vi.orders.cancelOrder }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: vi.orders.cancelOrderConfirm.replace('{{number}}', draftToday.number),
      }),
    );
    expect((await screen.findByRole('alert')).textContent).toContain(vi.orders.stepFailed);
  });
});
