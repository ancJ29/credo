import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { isWalkIn, ORDER_LIST_DAYS, phoneShown } from '@credo/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { changeCodes } from '../../../tests/codes';
import { openApp, type Spied } from '../../../tests/open';
import { holdOrders } from '../../../tests/orders';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const textOf = (value: unknown) => (typeof value === 'string' ? value : '');

const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const sent = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.request !== null)!;
const unsent = DEMO_ORDERS.find(
  (one) => one.day === DEMO_TODAY && one.state === 'confirmed' && one.request === null,
);
const cancelled = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'cancelled');
const delivered = DEMO_ORDERS.find((one) => one.state === 'fulfilled')!;
/** The customer of a demo order, which is never a walk-in buyer. */
const customerOf = (order: { customer: (typeof DEMO_ORDERS)[number]['customer'] }) => {
  if (isWalkIn(order.customer)) throw new Error('a walk-in buyer');
  return order.customer;
};
const orderTitle = (number: string) => words.orders.orderTitle.replace('{{number}}', number);

/** What only the order's page has: its way back to the list. The quick view's title reads as the page's, so a test never waits for that. */
const onPage = () =>
  waitFor(() => within(screen.getByRole('main')).getByRole('link', { name: words.orders.back }));
const numberOf = (order: { number: string }) => screen.findByRole('link', { name: order.number });
const sheetOf = async (order: { number: string }) =>
  within(await screen.findByRole('dialog', { name: orderTitle(order.number) }));
/** The list as the orders read: these orders alone, whatever weeks are asked. */
const listing =
  (...orders: typeof DEMO_ORDERS) =>
  (spied: Spied) =>
    holdOrders(spied, orders);
const reading = (spied: Spied) =>
  spied.me.mockResolvedValue({
    user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
  });

beforeEach(hideByWidthNow);

describe('the orders’ quick view', () => {
  it('opens on a plain press on a number, with what the list holds and no call of its own, and leaves the list drawn behind it', async () => {
    const { api } = openApp('/orders', { as: LAN, language: 'vi', override: listing(draft) });
    await user.click(await numberOf(draft));

    const sheet = await sheetOf(draft);
    expect(sheet.getByText(words.orders.state.draft)).toBeTruthy();
    expect(sheet.getByText(customerOf(draft).code)).toBeTruthy();
    expect(sheet.getByText(draft.lines[0].name, { exact: false })).toBeTruthy();
    expect(
      sheet.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([words.orders.customer, words.orders.lines, words.orders.sentTitle]);
    expect(sheet.getByText(words.orders.noRequest)).toBeTruthy();
    // the list's own reads alone (the first week reads tomorrow's too), none added by the quick view
    expect(api.ordersCopy).toHaveBeenCalledTimes(ORDER_LIST_DAYS + 1);
    expect(screen.getByRole('table')).toBeTruthy();
  });

  it('draws the goods as rows at 768 and over, the total last, never a table or a block inside a paragraph', async () => {
    openApp('/orders', { as: LAN, language: 'vi', override: listing(sent) });
    await user.click(await numberOf(sent));

    const panel = await screen.findByRole('dialog');
    expect(within(panel).queryByRole('table')).toBeNull();
    // the goods' rows: those beside the total's
    const rows = [
      ...within(panel).getByText(words.orders.total).closest('div')!.parentElement!.children,
    ];
    expect(rows).toHaveLength(sent.lines.length + 1);
    expect(rows.at(-1)!.textContent).toContain(words.orders.total);
    for (const row of rows) expect(row.closest('p')).toBeNull();
  });

  it('says a quantity with its part of a unit, 2,5 as 2,5', async () => {
    const parted = {
      ...draft,
      lines: [{ ...draft.lines[0], quantity: 2.5 }, ...draft.lines.slice(1)],
    };
    openApp('/orders', { as: LAN, language: 'vi', override: listing(parted) });
    await user.click(await numberOf(parted));

    expect((await sheetOf(parted)).getAllByText(/\b2,5\b/).length).toBeGreaterThan(0);
  });

  it('heads with the status, “Gấp” and the payment state, then the day and the total; its customer part, with no name of its own, starts with the code, then the phone', async () => {
    if (!unsent) throw new Error('no such order in the data set');
    const urgent = { ...unsent, urgent: true as const };
    openApp('/orders', { as: LAN, language: 'vi', override: listing(urgent) });
    await user.click(await numberOf(urgent));

    const sheet = await sheetOf(urgent);
    expect(sheet.getByText(words.payments.state.unpaid)).toBeTruthy();
    expect(sheet.getAllByText(words.orders.urgent).length).toBeGreaterThan(0);
    // the head's line and the goods' last row both say it
    expect(
      sheet.getAllByText(new RegExp(urgent.total!.toLocaleString('vi-VN'))).length,
    ).toBeGreaterThan(1);
    const text =
      (await screen.findByRole('dialog', { name: orderTitle(urgent.number) })).textContent ?? '';
    const part = text.slice(text.indexOf(words.orders.customer));
    const at = (label: string) => part.indexOf(label);
    // the head's line names the customer already
    expect(at(words.lists.columns.name)).toBe(-1);
    expect(at(words.lists.columns.phone)).toBeGreaterThan(-1);
    expect(at(words.lists.columns.code)).toBeGreaterThan(-1);
    expect(at(words.lists.columns.code)).toBeLessThan(at(words.lists.columns.phone));
  });

  it('says goods held since four days, after “Gấp”, as the order’s row does', async () => {
    if (!unsent) throw new Error('no such order in the data set');
    const held = {
      ...unsent,
      urgent: true as const,
      goods: 'held' as const,
      confirmedOn: new Date(Date.parse(DEMO_TODAY) - 4 * 86_400_000).toISOString().slice(0, 10),
    };
    openApp('/orders', { as: LAN, language: 'vi', override: listing(held) });
    await user.click(await numberOf(held));

    const sheet = await sheetOf(held);
    const tag = sheet.getByText(words.orders.heldDays.replace('{{count}}', '4'));
    const urgent = sheet.getAllByText(words.orders.urgent)[0];
    expect(urgent.compareDocumentPosition(tag) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('a person who sees no prices reads no total in the head', async () => {
    if (!unsent) throw new Error('no such order in the data set');
    openApp('/orders', {
      as: LAN,
      language: 'vi',
      override: (spied) => {
        listing(unsent)(spied);
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
        });
      },
    });
    await user.click(await numberOf(unsent));
    const sheet = await sheetOf(unsent);
    expect(sheet.queryByText(new RegExp(unsent.total!.toLocaleString('vi-VN')))).toBeNull();
  });

  it('says a sent order’s request, its driver and day, and the phone and address as the order kept them', async () => {
    openApp('/orders', { as: LAN, language: 'vi', override: listing(sent) });
    await user.click(await numberOf(sent));

    const sheet = await sheetOf(sent);
    const { request } = sent;
    const note = sheet.getByRole('link', { name: request!.number });
    expect(note.getAttribute('href')).toBe(`/deliveries/${request!.id}`);
    // the delivery's line, a part a span: the number, then the driver
    expect(note.closest('p')!.textContent).toContain(`${request!.number} · `);
    expect(sheet.getByRole('link', { name: request!.driver.name }).getAttribute('href')).toBe(
      `/staff/${request!.driver.id}`,
    );
    for (const line of sent.lines) {
      expect(sheet.getByRole('link', { name: new RegExp(line.name) }).getAttribute('href')).toBe(
        `/products/${line.productId}`,
      );
    }
    const phone = textOf(sent.customer.extra['phone']);
    if (phone) expect(sheet.getByText(phoneShown(phone))).toBeTruthy();
  });

  it('says the request, its driver and the goods as words to whoever may open none of their pages', async () => {
    openApp('/orders', {
      as: LAN,
      language: 'vi',
      override: (spied) => {
        listing(sent)(spied);
        reading(spied);
      },
    });
    await user.click(await numberOf(sent));

    const sheet = await sheetOf(sent);
    expect(
      sheet.getByText(
        (_, one) =>
          one?.tagName === 'P' && one.textContent.startsWith(`${sent.request!.number} · `),
      ),
    ).toBeTruthy();
    expect(sheet.getByText(new RegExp(sent.request!.driver.name))).toBeTruthy();
    // no link to a page of the app: the one link is the address's way to the map
    expect(
      sheet.queryAllByRole('link').map((link) => link.getAttribute('href')!.split('?')[0]),
    ).toEqual(['https://www.google.com/maps/search/']);
  });

  it('says an order confirmed with no request as the page does', async () => {
    if (!unsent) throw new Error('no such order in the data set');
    openApp('/orders', { as: LAN, language: 'vi', override: listing(unsent) });
    await user.click(await numberOf(unsent));

    const sheet = await sheetOf(unsent);
    // no note was ever made of it, whatever day it was confirmed on
    expect(sheet.getByText(words.orders.noRequest)).toBeTruthy();
    expect(sheet.queryByText(words.orders.notSent)).toBeNull();
  });

  it('says the planned day of an order with no request and not done, the rest’s of one delivered in parts, and none otherwise; a walk-in buyer’s order wears its tag', async () => {
    if (!unsent) throw new Error('no such order in the data set');
    const planned = { ...unsent, deliverOn: '2027-01-15' };
    const part = {
      id: sent.request!.id,
      number: sent.request!.number,
      day: sent.request!.day,
      lines: sent.lines,
    };
    const walkIn = { ...draft, customer: { walkIn: true as const, name: 'Anh Ba', extra: {} } };
    const cases = [
      { order: planned, said: true },
      { order: { ...planned, delivered: [part] }, said: true },
      { order: { ...planned, state: 'fulfilled' as const }, said: false },
      // with a carrier no day is planned any more, as on the order's page
      {
        order: {
          ...planned,
          state: 'confirmed' as const,
          outside: { how: 'carrier' as const, carrier: 'Xe Phương Trang' },
        },
        said: false,
      },
    ];
    for (const { order, said } of cases) {
      const { unmount } = openApp('/orders', { as: LAN, language: 'vi', override: listing(order) });
      await user.click(await numberOf(order));
      const sheet = await sheetOf(order);
      expect(!!sheet.queryByText(new RegExp(`${words.orders.deliverOn}: `))).toBe(said);
      expect(sheet.queryByText(words.orders.walkIn)).toBeNull();
      unmount();
    }
    openApp('/orders', { as: LAN, language: 'vi', override: listing(walkIn) });
    await user.click(await numberOf(walkIn));
    expect((await sheetOf(walkIn)).getByText(words.orders.walkIn)).toBeTruthy();
  });

  it('offers “Sửa” on a draft to whoever may edit, and on no other order', async () => {
    const orders = [draft, sent, ...(cancelled ? [cancelled] : [])];
    openApp('/orders', { as: LAN, language: 'vi', override: listing(...orders) });
    for (const order of orders) {
      await user.click(await numberOf(order));
      const sheet = await sheetOf(order);
      expect(!!sheet.queryByRole('button', { name: words.orders.correct })).toBe(order === draft);
      expect(sheet.getByRole('button', { name: words.parts.openPage })).toBeTruthy();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });

  it('draws a delivered order with no “Sửa”', async () => {
    openApp('/orders', { as: LAN, language: 'vi', override: listing(delivered) });
    await user.click(await numberOf(delivered));

    const sheet = await sheetOf(delivered);
    // a company that sets nothing says it as the legacy app did
    expect(sheet.getByText('Đã giao')).toBeTruthy();
    expect(sheet.queryByRole('button', { name: words.orders.correct })).toBeNull();
  });

  it('has no “Sửa” on a draft for one who may only read, the foot still leading to the page', async () => {
    openApp('/orders', {
      language: 'vi',
      override: (spied) => {
        listing(draft)(spied);
        reading(spied);
      },
    });
    await user.click(await numberOf(draft));

    const sheet = await sheetOf(draft);
    expect(sheet.queryByRole('button', { name: words.orders.correct })).toBeNull();
    await user.click(sheet.getByRole('button', { name: words.parts.openPage }));
    await onPage();
  });

  it('leads to the page by its foot, and “Sửa” leads to the draft’s page', async () => {
    openApp('/orders', { as: LAN, language: 'vi', override: listing(draft) });
    await user.click(await numberOf(draft));
    await user.click((await sheetOf(draft)).getByRole('button', { name: words.parts.openPage }));
    expect(await screen.findByRole('button', { name: words.orders.saveDraft })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens a draft’s page from “Sửa”, closing the panel first', async () => {
    openApp('/orders', { as: LAN, language: 'vi', override: listing(draft) });
    await user.click(await numberOf(draft));
    await user.click((await sheetOf(draft)).getByRole('button', { name: words.orders.correct }));

    expect(await screen.findByRole('button', { name: words.orders.saveDraft })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('leaves a press with Ctrl, Cmd, Shift or Alt, and a middle press, to the browser: no quick view, and the link still holds the page’s address', async () => {
    openApp('/orders', { as: LAN, language: 'vi', override: listing(draft) });
    const link = await numberOf(draft);

    expect(link.getAttribute('href')).toBe(`/orders/${draft.id}`);
    for (const keys of [
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
      { altKey: true },
    ]) {
      fireEvent.click(link, keys);
    }
    fireEvent.click(link, { button: 1 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps itself over a search typed behind it, which only narrows the list', async () => {
    openApp('/orders', { as: LAN, language: 'vi', override: listing(draft, sent) });
    await user.click(await numberOf(draft));
    await sheetOf(draft);

    const box = screen.getByRole('textbox', { hidden: true });
    fireEvent.change(box, { target: { value: sent.number } });
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => expect(screen.queryByRole('link', { name: draft.number })).toBeNull());

    expect(await sheetOf(draft)).toBeTruthy();
  });

  it('is a panel only from 768: a phone’s press opens the page at once, with no panel', async () => {
    atWidth('phone');
    openApp('/orders', { as: LAN, language: 'vi', override: listing(draft) });
    await user.click((await screen.findAllByRole('link', { name: new RegExp(draft.number) }))[0]);

    // a phone's record page draws the top row, whose way back is its way out
    expect(await screen.findByTestId('record-top')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is a panel from 1200 only: a tablet’s press on a row opens the page at once, with no panel', async () => {
    atWidth('rows');
    openApp('/orders', { as: LAN, language: 'vi', override: listing(draft) });
    await user.click((await screen.findAllByRole('link', { name: new RegExp(draft.number) }))[0]);

    expect(await onPage()).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the orders’ quick view, codes of today', () => {
  it('says the customer’s and the goods’ code as they are now, and the kept ones for an order whose lists the person may not see, asking for none', async () => {
    const item = sent.lines[0];
    const moved = (spied: Spied, original: Parameters<typeof changeCodes>[1]) => {
      holdOrders(spied, [sent]);
      changeCodes(spied, original, {
        customers: { [customerOf(sent).id]: 'KH-7001' },
        products: { [item.productId]: 'SP-7001' },
      });
    };
    const drawn = openApp('/orders', { as: LAN, language: 'vi', override: moved });
    await user.click(await numberOf(sent));

    const sheet = await sheetOf(sent);
    expect(await sheet.findByText('KH-7001')).toBeTruthy();
    expect(sheet.getByText(`SP-7001 · ${item.name}`)).toBeTruthy();
    expect(sheet.queryByText(customerOf(sent).code)).toBeNull();
    drawn.unmount();

    const read = openApp('/orders', {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        moved(spied, original);
        reading(spied);
      },
    });
    await user.click(await numberOf(sent));

    const kept = await sheetOf(sent);
    expect(kept.getByText(customerOf(sent).code)).toBeTruthy();
    expect(kept.getByText(`${item.code} · ${item.name}`)).toBeTruthy();
    expect(read.api.customersCopy).not.toHaveBeenCalled();
    expect(read.api.productsCopy).not.toHaveBeenCalled();
    expect(read.api.staffCopy).not.toHaveBeenCalled();
  });
});

describe('the quick view of an order whose day said has passed, or that was cancelled', () => {
  it('marks it late where the company counts what it owes, and says a cancelled one’s reason first, with no delivery it never had', async () => {
    const owed = { ...draft, state: 'confirmed' as const, request: null, deliverOn: '2026-01-05' };
    const late = openApp('/orders', {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        listing(owed)(spied);
        spied.getConfig.mockImplementation(async () => {
          const doc = await original.getConfig();
          return { ...doc, config: { ...doc.config, owedLate: true } };
        });
      },
    });
    await user.click(await numberOf(owed));
    expect((await sheetOf(owed)).getByText(words.orders.late)).toBeTruthy();
    late.unmount();

    const stopped = {
      ...draft,
      state: 'cancelled' as const,
      request: null,
      cancelReason: 'Khách đổi ý',
    };
    openApp('/orders', { as: LAN, language: 'vi', override: listing(stopped) });
    await user.click(await numberOf(stopped));
    const sheet = await sheetOf(stopped);
    expect(sheet.getByText('Khách đổi ý')).toBeTruthy();
    expect(sheet.queryByRole('heading', { name: words.orders.sentTitle })).toBeNull();
  });
});

describe('the quick view of an order delivered in part', () => {
  it('says under a picked line which of its figures are still to go', async () => {
    const [line] = draft.lines;
    const cell = (size: string, quantity: number) => ({ of: { size }, quantity });
    const parted = {
      ...draft,
      state: 'confirmed' as const,
      request: null,
      lines: [
        {
          ...line,
          quantity: 5,
          picks: {
            fields: [{ key: 'size', label: { vi: 'Cỡ', en: 'Size' } }],
            cells: [cell('M', 3), cell('L', 2)],
          },
        },
      ],
      delivered: [
        {
          id: sent.request!.id,
          number: sent.request!.number,
          day: sent.request!.day,
          lines: [
            {
              ...line,
              quantity: 3,
              picks: {
                fields: [{ key: 'size', label: { vi: 'Cỡ', en: 'Size' } }],
                cells: [cell('M', 3)],
              },
            },
          ],
        },
      ],
    };
    openApp('/orders', { as: LAN, language: 'vi', override: listing(parted) });
    await user.click(await numberOf(parted));

    const [left] = words.orders.pickLeft.split('{{');
    expect((await sheetOf(parted)).getByText((text) => text.includes(left.trim()))).toBeTruthy();
  });
});
