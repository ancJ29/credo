import {
  type Order,
  type OrderDoc,
  type OrderLine,
  type OrderMemo,
  walkInCopyOf,
} from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation, useNavigate } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { menuAct, pressMenuAct } from '../../../tests/orderMenu';
import { changeOrders } from '../../../tests/orders';
import { unhurried } from '../../../tests/taps';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { Api } from '../../api';
import { shownDay } from '../../day';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const sent = DEMO_ORDERS.find(
  (one) => one.day === DEMO_TODAY && one.state === 'confirmed' && one.request !== null,
)!;
const unsent = DEMO_ORDERS.find(
  (one) => one.day === DEMO_TODAY && one.state === 'confirmed' && one.request === null,
)!;
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const at = (order: { id: string }) => `/orders/${order.id}`;
const NOTE = 'Gói riêng từng màu, giao trước 9 giờ.';

/** Ten products, each with its own name and quantity. */
const TEN: OrderLine[] = Array.from({ length: 10 }, (_, n) => ({
  ...sent.lines[0],
  productId: demoId(7000 + n),
  code: `AT-${n}`,
  name: `Áo thử ${n}`,
  unit: 'cái',
  quantity: 101 + n,
  picks: undefined,
}));

const MEMO: OrderMemo = {
  id: demoId(7100),
  at: Date.parse(`${DEMO_TODAY}T09:00:00Z`),
  by: { id: null, code: null, name: 'Lan' },
  text: 'Thiếu 2 áo đen',
};

/** The order `id` read as `change` leaves it. */
const changed =
  (id: string, change: (order: Order) => Order, memos?: OrderMemo[]) =>
  (spied: Spied, original: Api) =>
    changeOrders(spied, original, (doc: OrderDoc) =>
      doc.record.id === id
        ? { ...doc, record: change(doc.record), ...(memos ? { memos } : {}) }
        : doc,
    );

const open = (path: string, options: Parameters<typeof openApp>[1] = {}) =>
  openApp(path, { as: LAN, language: 'vi', ...options });

const heading = (number: string) =>
  screen.findByRole('heading', {
    level: 2,
    name: words.orders.orderTitle.replace('{{number}}', number),
  });

const times = (text: string) => document.body.textContent.split(text).length - 1;
const tabs = () => screen.queryAllByRole('tab').map((one) => one.textContent);
const history = () => screen.queryByRole('dialog', { name: new RegExp(words.history.title) });

/** What the browser's back does, and the address as the router has it. */
function Browser() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return (
    <>
      <button type="button" onClick={() => void navigate(-1)}>
        browser back
      </button>
      <button type="button" onClick={() => void navigate(1)}>
        browser forward
      </button>
      <output data-testid="address">{pathname + search}</output>
    </>
  );
}
const back = () => fireEvent.click(screen.getByText('browser back'));
const address = () => screen.getByTestId('address').textContent;

beforeEach(unhurried);
beforeEach(hideByWidthNow);
beforeEach(() => atWidth('phone'));

describe('an order on a phone is one page', () => {
  it('shows the customer, the day, the note, every figure of ten products and their sum with nothing pressed, and no tab', async () => {
    open(at(sent), {
      override: changed(sent.id, (one) => ({ ...one, note: NOTE, lines: TEN })),
    });
    await heading(sent.number);
    await screen.findByText(NOTE);
    expect(screen.getByText(sent.customer.name)).toBeTruthy();
    expect(screen.getByText(words.orders.deliverOn).parentElement!.textContent).toContain(
      shownDay(sent.request!.day, 'vi'),
    );
    // each figure in its own line's row
    for (const line of TEN) {
      const link = screen.getByRole('link', { name: new RegExp(`${line.name}$`) });
      const row = link.closest('[role="listitem"]')!;
      expect(
        within(row as HTMLElement).getByText(new RegExp(`^${line.quantity} cái`)),
      ).toBeTruthy();
    }
    // the ten, said as one list of ten
    const goods = screen.getByRole('link', { name: new RegExp(`${TEN[0].name}$`) });
    expect(
      within(goods.closest<HTMLElement>('[role="list"]')!).getAllByRole('listitem'),
    ).toHaveLength(TEN.length);
    expect(screen.getByText('1.055 cái')).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('says one product’s figure once: no sum beside its title', async () => {
    open(at(sent), {
      override: changed(sent.id, (one) => ({ ...one, lines: [TEN[0]] })),
    });
    await heading(sent.number);
    await screen.findByRole('link', { name: new RegExp(`${TEN[0].name}$`) });
    expect(screen.queryByText('101 cái')).toBeNull();
  });

  it('says the total, the day it was placed and the delivery note’s number once each', async () => {
    open(at(sent), { override: changed(sent.id, (one) => ({ ...one, total: 987654321 })) });
    await heading(sent.number);
    const number = await screen.findByRole('link', {
      name: new RegExp(`^${sent.request!.number}`),
    });
    expect(number.getAttribute('href')).toBe(`/deliveries/${sent.request!.id}`);
    expect(times(sent.request!.number)).toBe(1);
    expect(times(sent.request!.driver.name)).toBe(1);
    expect(times('987.654.321')).toBe(1);
    expect(screen.queryByText(words.orders.total)).toBeNull();
    expect(times(words.orders.orderedOnRow.replace('{{day}}', shownDay(sent.day, 'vi')))).toBe(1);
    expect(screen.queryByText(words.orders.day)).toBeNull();
  });

  it('says nothing of a delivery note not made, and says a cancelled one’s sentence', async () => {
    // confirmed with nobody given: no note was ever made
    const first = open(at(unsent), {
      override: changed(unsent.id, (one) => ({ ...one, confirmedOn: DEMO_TODAY })),
    });
    await heading(unsent.number);
    await screen.findByText(words.orders.deliverOn);
    expect(screen.queryByText(words.orders.noRequest)).toBeNull();
    expect(within(screen.getByRole('main')).queryByText(words.orders.sentTitle)).toBeNull();
    first.unmount();

    open(at(unsent), {
      override: changed(unsent.id, (one) => ({
        ...one,
        dropped: { number: 'GH-261231-009', reason: 'xe hỏng' },
      })),
    });
    await heading(unsent.number);
    const said = await screen.findByText(/xe hỏng/);
    expect(said.textContent).toContain('GH-261231-009');
  });

  it('says no note was cancelled of an order that keeps neither the day it was confirmed nor a cancel', async () => {
    open(at(unsent), {
      override: changed(unsent.id, (one) => ({ ...one, confirmedOn: undefined })),
    });
    await heading(unsent.number);
    await screen.findByText(words.orders.deliverOn);
    expect(screen.queryByText(words.orders.notSent)).toBeNull();
    expect(screen.queryByText(words.orders.noRequest)).toBeNull();
    expect(within(screen.getByRole('main')).queryByText(words.orders.sentTitle)).toBeNull();
  });

  it('says a note cancelled with no reason was cancelled', async () => {
    open(at(unsent), {
      override: changed(unsent.id, (one) => ({ ...one, dropped: { number: 'GH-261231-009' } })),
    });
    await heading(unsent.number);
    expect(await screen.findByText(words.orders.notSent)).toBeTruthy();
  });

  it('says the phone of a buyer with no name once', async () => {
    const phone = '0903111001';
    const customer = walkInCopyOf({
      name: 'Khách lẻ · 0903-111-001',
      unnamed: true,
      phone,
      address: '12 Lê Lợi',
    });
    open(at(unsent), { override: changed(unsent.id, (one) => ({ ...one, customer })) });
    await heading(unsent.number);
    await screen.findByText(/12 Lê Lợi/);
    expect(times('0903-111-001')).toBe(1);
    expect(times(words.orders.walkIn)).toBe(1);
  });

  it('draws the note’s first three lines', async () => {
    open(at(sent), { override: changed(sent.id, (one) => ({ ...one, note: NOTE })) });
    await heading(sent.number);
    const note = await screen.findByText(NOTE);
    expect(note.getAttribute('style')).toContain('--text-line-clamp: 3');
  });

  it('draws no price, sum or payment for who may not see prices, and the pieces as for all', async () => {
    open(at(sent), {
      override: (spied, original) => {
        changed(sent.id, (one) => ({ ...one, lines: TEN }))(spied, original);
        spied.me.mockImplementation(async () => {
          const read = await original.me();
          const permissions = { ...read.user.permissions };
          Reflect.set(permissions, 'prices.canView', false);
          return { user: { ...read.user, root: false, permissions } };
        });
      },
    });
    await heading(sent.number);
    await screen.findByText('1.055 cái');
    expect(document.body.textContent).not.toMatch(/\d\sđ(?![a-zà-ỹ])/i);
    expect(screen.queryByRole('button', { name: words.payments.title })).toBeNull();
  });

  it.each([
    ['the company keeps memos', { orderMemos: true, held: false }],
    ['the order holds a memo, the setting off', { orderMemos: false, held: true }],
  ])('has the two tabs where %s, and a memo half typed stays', async (_, { orderMemos, held }) => {
    open(at(sent), {
      override: (spied, original) => {
        changed(sent.id, (one) => one, held ? [MEMO] : undefined)(spied, original);
        spied.getConfig.mockImplementation(async () => {
          const read = await original.getConfig();
          return { ...read, config: { ...read.config, orderMemos } };
        });
      },
    });
    await heading(sent.number);
    const memos = await screen.findByRole('tab', { name: new RegExp(`^${words.memos.tab}`) });
    expect(tabs()).toEqual([words.orders.tabInfo, `${words.memos.tab}${held ? 1 : ''}`]);
    await user.click(memos);
    if (!orderMemos) {
      expect(screen.queryByRole('textbox', { name: words.memos.write })).toBeNull();
      return;
    }
    await user.type(screen.getByRole('textbox', { name: words.memos.write }), 'nửa câu');
    await user.click(screen.getByRole('tab', { name: words.orders.tabInfo }));
    expect(screen.getByText(sent.customer.name)).toBeTruthy();
    await user.click(screen.getByRole('tab', { name: new RegExp(`^${words.memos.tab}`) }));
    expect(
      screen.getByRole<HTMLTextAreaElement>('textbox', { name: words.memos.write }).value,
    ).toBe('nửa câu');
  });
});

describe('an order’s history on a phone', () => {
  const fromList = async () => {
    const app = open('/orders', { beside: <Browser /> });
    await user.click(await screen.findByRole('link', { name: new RegExp(sent.number) }));
    await heading(sent.number);
    return app;
  };

  it('is the last act of "⋯", read as it opens; the browser’s back closes it, and "✕" closes it with the next back the list', async () => {
    const { api } = await fromList();
    expect(api.orderHistory).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: words.person.moreActs }));
    const sheet = await screen.findByRole('dialog', { name: words.person.moreActs });
    const acts = within(sheet)
      .getAllByRole('button')
      .filter((act) => act.getAttribute('aria-label') !== words.parts.close);
    expect(acts.at(-1)!.textContent).toBe(words.history.title);
    await user.click(acts.at(-1)!);
    await waitFor(() => expect(history()).toBeTruthy());
    expect(api.orderHistory).toHaveBeenCalledExactlyOnceWith(sent.id);
    expect(address()).toBe(`${at(sent)}?tab=history`);

    back();
    await waitFor(() => expect(history()).toBeNull());
    expect(address()).toBe(at(sent));

    await pressMenuAct(user, words.history.title);
    await waitFor(() => expect(history()).toBeTruthy());
    await user.click(within(history()!).getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(history()).toBeNull());
    expect(address()).toBe(at(sent));
    back();
    await waitFor(() => expect(address()).toBe('/orders'));
  });

  it('keeps the tab it was opened over', async () => {
    open(`${at(sent)}?tab=memos`, {
      beside: <Browser />,
      override: changed(sent.id, (one) => one, [MEMO]),
    });
    await heading(sent.number);
    await screen.findByText(MEMO.text);
    await pressMenuAct(user, words.history.title);
    await waitFor(() => expect(history()).toBeTruthy());
    expect(screen.getByText(MEMO.text)).toBeTruthy();
    back();
    await waitFor(() => expect(address()).toBe(`${at(sent)}?tab=memos`));
  });

  it('opens over the order from an address kept from the old tab, and "✕" leaves the order at its own address', async () => {
    open(`${at(sent)}?tab=history`, { beside: <Browser /> });
    await waitFor(() => expect(history()).toBeTruthy());
    await user.click(within(history()!).getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(history()).toBeNull());
    expect(address()).toBe(at(sent));
    expect(screen.getByText(sent.customer.name)).toBeTruthy();
  });

  it.each(['lines', 'info', 'memos', 'nonsense'])(
    'opens the page from the address’s old word %s',
    async (tab) => {
      open(`${at(sent)}?tab=${tab}`);
      await heading(sent.number);
      expect(await screen.findByText(sent.customer.name)).toBeTruthy();
      expect(screen.getByText(sent.lines[0].name, { exact: false })).toBeTruthy();
      expect(screen.queryByRole('tab')).toBeNull();
      expect(history()).toBeNull();
    },
  );

  it('leaves the address where the browser’s forward asks for it over a correction', async () => {
    await fromList();
    await pressMenuAct(user, words.history.title);
    await waitFor(() => expect(history()).toBeTruthy());
    back();
    await waitFor(() => expect(history()).toBeNull());
    await pressMenuAct(user, words.orders.correct);
    await screen.findByRole('button', { name: words.orders.correctSave });

    fireEvent.click(screen.getByText('browser forward'));

    await waitFor(() => expect(address()).toBe(at(sent)));
    expect(history()).toBeNull();
    expect(screen.getByRole('button', { name: words.orders.correctSave })).toBeTruthy();
  });

  it('is not offered while a draft is edited or an order corrected, whose form stands in the page’s place', async () => {
    const app = open(at(draft));
    await heading(draft.number);
    await pressMenuAct(user, words.orders.correct);
    await user.type(await screen.findByLabelText(words.orders.note), 'x');
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
    expect(history()).toBeNull();
    app.unmount();

    open(at(sent));
    await heading(sent.number);
    expect(await menuAct(user, words.orders.correct)).toBeTruthy();
    await user.keyboard('{Escape}');
    await pressMenuAct(user, words.orders.correct);
    await screen.findByRole('button', { name: words.orders.correctSave });
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
  });
});

describe('an order from 768', () => {
  it.each(['rows', 'wide'] as const)(
    'at %s keeps its tabs, the history one of them and not in "⋯"',
    async (width) => {
      atWidth(width);
      open(`${at(sent)}?tab=history`);
      await heading(sent.number);
      await waitFor(() => expect(tabs()).toEqual([words.orders.lines, words.history.title]));
      expect(
        screen.getByRole('tab', { name: words.history.title }).getAttribute('aria-selected'),
      ).toBe('true');
      expect(history()).toBeNull();
      const more = screen.queryByRole('button', { name: words.person.moreActs });
      if (more) expect(await menuAct(user, words.history.title)).toBeNull();
    },
  );

  it.each(['rows', 'wide'] as const)(
    'at %s draws the facts’ card and the goods’ total row as before',
    async (width) => {
      atWidth(width);
      open(at(sent));
      await heading(sent.number);
      expect(await screen.findByText(sent.customer.name)).toBeTruthy();
      expect(screen.getByText(words.orders.deliverOn)).toBeTruthy();
      const rows = within(await screen.findByRole('table')).getAllByRole('row');
      expect(rows).toHaveLength(sent.lines.length + 2);
      expect(rows.at(-1)!.textContent).toContain(words.orders.total);
    },
  );
});
