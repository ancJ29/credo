// Every kind of shop's settings on the order's form and page: the net under the reshaping of the order's code (plan
// order-reshape, piece 2). The mixes of the settings that meet are `OrderMixes.on.test.tsx`. What a case says a
// shop sees is typed from what the settings mean, never read off the code under test.
import { type TenantConfig } from '@credo/shared';
import { demoId } from '@credo/shared/demo';
import { DEMO_KINDS } from '@credo/shared/demo-kinds';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import {
  BUYER,
  company,
  customerBox,
  headings,
  LATE,
  PAST,
  PRICE,
  readyNumbers,
  saves,
  written,
} from '../../../tests/orderMixes';
import { SLOW } from '../../../tests/wait';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const SIDE_PLACE = { id: demoId(950), address: '2 Kho Phụ' };

beforeEach(hideByWidthNow);

const namesOf = (role: 'switch' | 'textbox' | 'combobox', root = document.body) =>
  within(root)
    .queryAllByRole<HTMLInputElement>(role)
    .map((box) => box.getAttribute('aria-label') ?? box.labels?.[0]?.textContent);
const buttons = (names: readonly string[], root = document.body) =>
  within(root)
    .queryAllByRole('button')
    .map((button) => button.textContent)
    .filter((name) => names.includes(name));
const deliveryBox = () =>
  screen.getByRole<HTMLInputElement>('textbox', { name: words.orders.deliverOn }).value;
const addProductLine = async (name: string) => {
  await choose(user, screen.getByRole('combobox', { name: words.orders.product }), named(name));
  await user.click(screen.getByRole('button', { name: words.orders.addLine }));
};
// ---- a kind of shop a row -------------------------------------------------------------------------------

type Row = {
  switches: string[];
  /** The ready numbers beside the quantity box. */
  picks: string[];
  /** What a new order's delivery day opens with. */
  delivery: string;
  /** The box of what the customer sent, open over the products. */
  message: boolean;
  /** A line of a product with no price: whether it says so, under a price column. */
  priceAsked: boolean;
  /** A confirmed order planned for yesterday with no driver. */
  late: boolean;
  /** What the cancel's question offers. */
  reasons: string[];
  /** The addresses the give's window lists for a customer with a usual one, and the one chosen. */
  places: [string[], string];
};

const PLAIN = [words.orders.urgentSwitch, words.orders.walkIn];
const STANDARD_REASONS = ['Khách đổi ý', 'Khách không nhận', 'Hết hàng'];
const OWN_FIRST: Row['places'] = [['1 Đường Chính', '2 Kho Phụ'], '1 Đường Chính'];
const BARE: Omit<Row, 'priceAsked'> = {
  switches: PLAIN,
  picks: [],
  delivery: '',
  message: false,
  late: false,
  reasons: STANDARD_REASONS,
  places: OWN_FIRST,
};

const KINDS: Record<string, Row> = {
  demo: { ...BARE, priceAsked: true },
  cloth: { ...BARE, priceAsked: false },
  flowers: { ...BARE, priceAsked: true },
  hardware: { ...BARE, priceAsked: true },
  sportswear: {
    switches: PLAIN,
    picks: ['10', '20', '50', '100', '1000'],
    delivery: '05/11/2026',
    message: true,
    priceAsked: false,
    late: true,
    reasons: ['Khách đổi ý', 'Đặt trùng đơn', 'Khách hết vốn, hẹn đợt sau', 'Hết mẫu khách cần'],
    places: [['2 Kho Phụ', '1 Đường Chính'], '2 Kho Phụ'],
  },
};

it('the table has a row for every kind of shop, and no other', () => {
  expect(Object.keys(KINDS), 'a new kind of shop takes a row of KINDS, typed by hand').toEqual(
    DEMO_KINDS.map(({ key }) => key),
  );
});

/** The demo company under a kind's settings, holding a product with no price and a customer with two addresses. */
async function ofKind(settings: Partial<TenantConfig>) {
  const shop = company();
  // only a company that requires no price may add a product with none
  await saves(shop, { prices: false });
  await shop.api.addProduct({ name: 'Hàng chưa giá', unit: 'cái', stocked: false, extra: {} });
  const buyer = await shop.api.addCustomer({
    name: 'Khách hai chỗ',
    extra: { address: '1 Đường Chính', addresses: [SIDE_PLACE], usualPlace: SIDE_PLACE.id },
  });
  if (buyer.kind !== 'added') throw new Error(`customer ${buyer.kind}`);
  await saves(shop, settings);
  return { shop, customerId: buyer.doc.record.id };
}

describe.each(DEMO_KINDS)('the settings of the $key shop', ({ key, settings }) => {
  const row = KINDS[key];

  it('a new order’s form from 768', async () => {
    const { shop } = await ofKind(settings);
    atWidth('wide');
    shop.draw('/orders/new');
    await choose(user, await customerBox(), named(BUYER.name));
    expect(namesOf('switch')).toEqual(row.switches);
    expect(namesOf('textbox')).toEqual([
      words.orders.day,
      words.orders.deliverOn,
      ...(row.message ? [words.orders.message] : []),
      words.orders.quantity,
      words.orders.note,
    ]);
    expect(deliveryBox()).toBe(row.delivery);
    expect(readyNumbers()).toEqual(row.picks);
    expect(screen.queryAllByRole('button', { name: words.orders.message })).toHaveLength(0);
    expect(buttons([words.orders.saveDraft, words.orders.saveOrder])).toEqual([
      words.orders.saveDraft,
      words.orders.saveOrder,
    ]);
    await addProductLine('Hàng chưa giá');
    expect(headings().includes(PRICE)).toBe(row.priceAsked);
    expect(screen.queryAllByText(words.lists.products.noPrice)).toHaveLength(
      row.priceAsked ? 1 : 0,
    );
  }, 30_000);

  it('a confirmed order’s page from 768', async () => {
    const { shop, customerId } = await ofKind(settings);
    const { id } = await written(shop, { customerId, ...PAST }, true);
    atWidth('wide');
    shop.draw(`/orders/${id}`);
    await screen.findByRole('button', { name: words.person.moreActs }, SLOW);
    const presses = [
      'Xác nhận',
      words.orders.confirm,
      words.orders.outside,
      words.orders.urgentOn,
      words.parts.cancel,
    ];
    expect(buttons(presses)).toEqual(presses);
    expect(headings()).toContain(PRICE);
    expect(screen.queryAllByText(LATE)).toHaveLength(row.late ? 1 : 0);

    await user.click(screen.getByRole('button', { name: words.person.moreActs }));
    expect((await screen.findAllByRole('menuitem')).map((item) => item.textContent)).toEqual([
      words.orders.correct,
      words.orders.copy,
      words.flow.button.order.reopen,
    ]);
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    const cancel = await screen.findByRole('dialog');
    const offered = [...new Set([...row.reasons, ...STANDARD_REASONS])].filter(
      (reason) => within(cancel).queryByText(reason) !== null,
    );
    expect(offered).toEqual(row.reasons);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: words.orders.confirm }));
    const give = within(await screen.findByRole('dialog'));
    await give.findAllByRole('radio', {}, SLOW);
    const [listed, chosen] = row.places;
    const address = (name: string) =>
      give.findByRole('radio', { name: (said) => said.startsWith(name) }, SLOW);
    const [first, second] = [await address(listed[0]), await address(listed[1])];
    expect(first.compareDocumentPosition(second)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await waitFor(async () =>
      expect((await address(chosen)).getAttribute('aria-checked')).toBe('true'),
    );
  }, 30_000);
});
