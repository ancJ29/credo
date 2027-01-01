import { DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { addDays, customerIdOf, DAY_CLOSED, isWalkIn, type OrderCustomer } from '@credo/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { useNavigate } from 'react-router';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { changeCodes } from '../../../tests/codes';
import { changeRequests } from '../../../tests/deliveries';
import { openApp, type Spied } from '../../../tests/open';
import { dayPills, pressBox } from '../../../tests/pickSheet';
import { refusedWith } from '../../../tests/refused';
import { boxDay, typeDay } from '../../../tests/typeDay';
import { atWidth } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import { weekdayDay } from '../../day';
import { DICTIONARIES } from '../../i18n';

afterEach(() => {
  vi.useRealTimers();
});

const words = DICTIONARIES.vi;

/** The give window is titled by the act and the order it is for, so its name is read by its start. */
const giveTitle = new RegExp(`^${words.orders.confirm}`);

/** The give window's own press: the page's press under it has the same name, so it is read inside the window. */
const giveSubmit = () =>
  within(screen.getByRole('dialog', { name: giveTitle })).getByRole<HTMLButtonElement>('button', {
    name: words.orders.confirmSubmit,
  });
const DRIVER = 'Võ Thanh Tùng';
const LAN = 'EMP-0001';
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
const at = (order: { day: string; id: string }) => `/orders/${order.id}`;
const user = userEvent.setup({ delay: null });
/** An order's customer, who is on the customers' list (the data set's orders all are). */
const buyerOf = (order: { customer: OrderCustomer }) => {
  const { customer } = order;
  if (isWalkIn(customer)) throw new Error('the data set holds no walk-in');
  return customer;
};

const driverBox = () =>
  screen.findByRole<HTMLInputElement>('combobox', { name: words.orders.driver });
const dayBox = () => screen.getByLabelText<HTMLInputElement>(words.orders.sendDay);
const confirm = () => giveSubmit();
const turnTo = (width: 'wide' | 'phone') => {
  act(() => {
    atWidth(width);
  });
};
/** The clock held from here on: what the page timed after this point runs when the clock is moved past it. */
const holdClock = () =>
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    shouldAdvanceTime: true,
  });
const pause = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const tomorrow = addDays(DEMO_TODAY, 1);

/** The order is open at a computer's width, its confirm's (or give again's) dialog open, a driver chosen and the day moved to tomorrow. */
async function chosen(path = at(draft), options: Parameters<typeof openApp>[1] = {}) {
  atWidth('wide');
  const drawn = openApp(path, { as: LAN, language: 'vi', confirmed: true, ...options });
  // the confirm and the give open one dialog at every width
  const press = path === at(draft) ? words.orders.confirm : words.orders.sendAgain;
  await user.click(await screen.findByRole('button', { name: press }));
  await choose(user, await driverBox(), named(DRIVER));
  typeDay(dayBox(), tomorrow);
  return drawn;
}

/** What the card shows: the driver, the day, and whether Confirm may be pressed. */
const shown = () => ({
  driver: screen.getByRole<HTMLInputElement>('combobox', { name: words.orders.driver }).value,
  day: dayBox().value,
  confirm: confirm().hasAttribute('disabled') ? 'off' : 'on',
});
const KEPT = { driver: DRIVER, day: boxDay(tomorrow), confirm: 'on' };

describe('what a person chose or typed on an order stays when the window’s width changes', () => {
  it('keeps the driver and the day through a turn to a phone’s width and straight back', async () => {
    await chosen();
    expect(shown()).toEqual(KEPT);

    turnTo('phone');
    turnTo('wide');

    expect(await driverBox()).toBeTruthy();
    expect(shown()).toEqual(KEPT);
  });

  it('keeps the dialog itself open through the turn, with no press to open it again', async () => {
    await chosen();

    turnTo('phone');
    expect(screen.getByRole('dialog', { name: giveTitle })).toBeTruthy();
    turnTo('wide');

    expect(screen.getByRole('dialog', { name: giveTitle })).toBeTruthy();
    expect(shown()).toEqual(KEPT);
  });

  it('keeps them when the width stays a phone’s for a while', async () => {
    await chosen();
    holdClock();

    turnTo('phone');
    await pause(150);
    turnTo('wide');

    expect(await driverBox()).toBeTruthy();
    expect(shown()).toEqual(KEPT);
  });

  it('keeps a failed confirm’s message and the driver', async () => {
    await chosen(at(draft), {
      override: (spied) => spied.sendOrder.mockRejectedValue(new ApiError(500)),
    });
    await user.click(confirm());
    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.stepFailed);

    turnTo('phone');
    turnTo('wide');

    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.stepFailed);
    expect(shown()).toEqual(KEPT);
  });

  it('says a closed day in its words for a confirm and for a send, the real api keeping the refusal’s mark', async () => {
    const closed = refusedWith(DAY_CLOSED);
    await chosen(at(draft), {
      override: (spied) => spied.sendOrder.mockImplementation((...ask) => closed.sendOrder(...ask)),
    });
    await user.click(confirm());
    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.moveClosed);
    document.body.innerHTML = '';

    await chosen(at(unsent), {
      override: (spied) => spied.sendOrder.mockImplementation((...ask) => closed.sendOrder(...ask)),
    });
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: words.orders.sendAgainSubmit,
      }),
    );
    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.moveClosed);
  });

  it('keeps a send again’s driver on a confirmed order whose request is gone', async () => {
    await chosen(at(unsent));

    turnTo('phone');
    turnTo('wide');

    expect(await driverBox()).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(words.orders.sendDay).value).toBe(
      boxDay(tomorrow),
    );
    expect(
      screen.getByRole<HTMLInputElement>('combobox', { name: words.orders.driver }).value,
    ).toBe(DRIVER);
  });

  it('keeps a draft’s unsaved line: at a phone’s width the form is still there with its Hủy, and back wide the line is still there', async () => {
    atWidth('wide');
    openApp(at(draft), { as: LAN, language: 'vi', plain: true });
    const added = DEMO_PRODUCTS.find(
      (one) => !draft.lines.some((line) => line.productId === one.id),
    )!;
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named(added.name),
    );
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    expect(screen.getAllByText(added.name, { exact: false }).length).toBeGreaterThan(0);

    turnTo('phone');

    expect(screen.getByRole('button', { name: words.person.stopEdit })).toBeTruthy();
    expect(screen.getAllByText(added.name, { exact: false }).length).toBeGreaterThan(0);

    turnTo('wide');

    expect(screen.getAllByText(added.name, { exact: false }).length).toBeGreaterThan(0);
    expect(
      screen.getByRole('button', { name: words.orders.saveDraft }).hasAttribute('disabled'),
    ).toBe(false);
  });

  it('keeps a product chosen and a quantity typed in the add row, not added, through a phone’s width and back', async () => {
    atWidth('wide');
    openApp(at(draft), { as: LAN, language: 'vi', plain: true });
    const added = DEMO_PRODUCTS.find(
      (one) => !draft.lines.some((line) => line.productId === one.id),
    )!;
    const label = named(added.name);
    const productBox = () =>
      screen.getByRole<HTMLInputElement>('combobox', { name: words.orders.product });
    const quantityBox = () => screen.getByLabelText<HTMLInputElement>(words.orders.quantity);
    await choose(user, await screen.findByRole('combobox', { name: words.orders.product }), label);
    await user.clear(quantityBox());
    await user.type(quantityBox(), '7');

    turnTo('phone');
    turnTo('wide');

    expect(productBox().value).toBe(added.name);
    expect(quantityBox().value).toBe('7');
  });

  it('keeps the line, the customer, the note and the days through a phone’s width and back, and gives the product box back empty of a half-typed name', async () => {
    atWidth('wide');
    openApp(at(draft), { as: LAN, language: 'vi', plain: true });
    const added = DEMO_PRODUCTS.find(
      (one) => !draft.lines.some((line) => line.productId === one.id),
    )!;
    const box = (name: string) => screen.getByRole<HTMLInputElement>('combobox', { name });
    const noteBox = () =>
      screen.getByRole<HTMLTextAreaElement>('textbox', { name: words.orders.note });
    const dayOf = (name: string) =>
      screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^${name}`) });
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named(added.name),
    );
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    await user.type(noteBox(), 'giao buổi sáng');
    typeDay(dayOf(words.orders.deliverOn), tomorrow);
    const customer = box(words.orders.customer).value;
    expect(customer).not.toBe('');
    await user.type(box(words.orders.product), 'zzz');

    turnTo('phone');
    // a phone's box is pressed, never typed, so it holds no name: the half-typed search word is no typed work
    turnTo('wide');

    expect(box(words.orders.product).value).toBe('');
    expect(screen.getAllByText(added.name, { exact: false }).length).toBeGreaterThan(0);
    expect(box(words.orders.customer).value).toBe(customer);
    expect(noteBox().value).toContain('giao buổi sáng');
    expect(dayOf(words.orders.deliverOn).value).toBe(boxDay(tomorrow));
    expect(
      screen.getByRole('button', { name: words.orders.saveDraft }).hasAttribute('disabled'),
    ).toBe(false);
  });

  it('opens the confirm’s dialog at a phone’s width with the driver and the day chosen wide', async () => {
    // the pills count from the device's day: the data set's
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${DEMO_TODAY}T09:00:00`));
    await chosen();

    // the dialog is the page's: it is still open on a phone's width, with no press; a phone's boxes are presses
    turnTo('phone');

    expect((await pressBox(words.orders.driver)).textContent).toBe(DRIVER);
    const day = await dayPills(words.orders.sendDay);
    expect(day.filled()).toBe(words.fields.presetTomorrow);
    expect(day.says()).toContain(weekdayDay(tomorrow, 'vi'));
    expect(confirm().hasAttribute('disabled')).toBe(false);
  });

  it('keeps what was chosen over “show theirs”', async () => {
    await chosen(at(draft), { cue: 'sendOrder:409' });
    await user.click(confirm());
    await user.click(await screen.findByRole('button', { name: words.orders.showTheirs }));

    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(shown()).toEqual(KEPT);
  });
});

describe('an order’s page starts fresh when the address goes straight to another order', () => {
  it('shows the second draft’s own customer, without the first one’s “saved” outcome', async () => {
    const other = DEMO_ORDERS.find(
      (one) => one.state === 'draft' && customerIdOf(one.customer) !== customerIdOf(draft.customer),
    )!;
    function Go() {
      const navigate = useNavigate();
      return <button onClick={() => void navigate(at(other))}>go to the other order</button>;
    }
    atWidth('wide');
    openApp(at(draft), { as: LAN, language: 'vi', plain: true, beside: <Go /> });
    const added = DEMO_PRODUCTS.find(
      (one) => !draft.lines.some((line) => line.productId === one.id),
    )!;
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named(added.name),
    );
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    expect(await screen.findByText(words.orders.done.saved)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'go to the other order' }));

    await waitFor(() =>
      expect(
        screen.getByRole<HTMLInputElement>('combobox', { name: words.orders.customer }).value,
      ).toBe(other.customer.name),
    );
    expect(screen.queryByText(words.orders.done.saved)).toBeNull();
  });
});

describe('an old order shows the codes of today, and the kept ones where today’s cannot be read', () => {
  const sent = DEMO_ORDERS.find((one) => one.state === 'fulfilled' && one.lines.length > 0)!;
  const sentBuyer = buyerOf(sent);
  const product = sent.lines[0];
  const now = { customer: 'KH-7001', product: 'SP-7001' };
  /** The information draws the customer's block, and so their code, only where it says more than the head: here the delivery's copy holds a map link. */
  const mapped = (spied: Spied, original: Api) =>
    changeRequests(spied, original, (request) => ({
      ...request,
      customer: {
        ...request.customer,
        extra: { ...request.customer.extra, mapUrl: 'https://maps.app.goo.gl/abc' },
      },
    }));
  /** The goods are the page's second tab; the first holds the customer. */
  const openLines = async () =>
    user.click(await screen.findByRole('tab', { name: words.orders.lines }));
  const moved = {
    override: (spied: Spied, original: Api) => {
      mapped(spied, original);
      changeCodes(spied, original, {
        customers: { [sentBuyer.id]: now.customer },
        products: { [product.productId]: now.product },
      });
    },
  };

  /** The order's quick view, which says the customer's code; the page says the goods' alone. */
  const sheetOfSent = async () => {
    await user.click(await screen.findByRole('link', { name: sent.number }));
    return within(
      await screen.findByRole('dialog', {
        name: words.orders.orderTitle.replace('{{number}}', sent.number),
      }),
    );
  };

  it('reads the customer’s and the goods’ code as they are now, never the ones written', async () => {
    atWidth('wide');
    const listed = openApp('/orders', { as: LAN, language: 'vi', ...moved });
    const sheet = await sheetOfSent();
    expect(await sheet.findByText(now.customer)).toBeTruthy();
    expect(sheet.queryByText(sentBuyer.code)).toBeNull();
    listed.unmount();

    openApp(at(sent), { as: LAN, language: 'vi', ...moved });
    await openLines();
    expect(await screen.findByText(`${now.product} · ${product.name}`)).toBeTruthy();
    expect(screen.queryByText(`${product.code} · ${product.name}`)).toBeNull();
  });

  it('draws the kept codes at once, while the lists are not held, and the names as written', async () => {
    atWidth('wide');
    const listed = openApp('/orders', {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        mapped(spied, original);
        spied.customersCopy.mockImplementation(() => new Promise(() => undefined));
        spied.productsCopy.mockImplementation(() => new Promise(() => undefined));
      },
    });
    expect((await sheetOfSent()).getByText(sentBuyer.code)).toBeTruthy();
    listed.unmount();

    openApp(at(sent), {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        mapped(spied, original);
        spied.customersCopy.mockImplementation(() => new Promise(() => undefined));
        spied.productsCopy.mockImplementation(() => new Promise(() => undefined));
      },
    });
    await openLines();
    expect(await screen.findByText(`${product.code} · ${product.name}`)).toBeTruthy();
  });

  it('keeps the written codes where a list cannot be read', async () => {
    atWidth('wide');
    const listed = openApp('/orders', {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        mapped(spied, original);
        spied.customersCopy.mockRejectedValue(new ApiError(500));
        spied.productsCopy.mockRejectedValue(new ApiError(500));
      },
    });
    expect((await sheetOfSent()).getByText(sentBuyer.code)).toBeTruthy();
    listed.unmount();

    openApp(at(sent), {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        mapped(spied, original);
        spied.customersCopy.mockRejectedValue(new ApiError(500));
        spied.productsCopy.mockRejectedValue(new ApiError(500));
      },
    });
    await openLines();
    expect(await screen.findByText(`${product.code} · ${product.name}`)).toBeTruthy();
  });

  it('does not take the code of whoever holds a deleted customer’s old code now, but shows the one written', async () => {
    atWidth('wide');
    openApp('/orders', {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        spied.customersCopy.mockImplementation(async (version) => {
          const read = await original.customersCopy(version);
          if (!read.changed) return read;
          // The order's customer is deleted; another customer now holds their code.
          const records = read.data.records
            .filter(({ record }) => record.id !== sentBuyer.id)
            .map((doc, at) =>
              at === 0 ? { ...doc, record: { ...doc.record, code: sentBuyer.code } } : doc,
            );
          return { ...read, data: { ...read.data, records } };
        });
      },
    });

    const sheet = await sheetOfSent();
    expect(await sheet.findAllByText(sentBuyer.code)).toHaveLength(1);
    await waitFor(() => expect(sheet.getAllByText(sentBuyer.name).length).toBeGreaterThan(0));
  });
});

describe('what a press came to stays where it was read when the width changes', () => {
  it.each([
    ['wide', false],
    ['phone', true],
  ] as const)(
    'brings the message into view as it appears on a %s width, and never for a width changed after',
    async (width, reveals) => {
      // jsdom has no scrolling: what is brought into view is counted
      const brought = vi.spyOn(Element.prototype, 'scrollIntoView');
      atWidth(width);
      openApp(at(draft), { as: LAN, language: 'vi', ownStatuses: 'warehouse' });
      await user.click(await screen.findByRole('button', { name: words.orders.confirmAlone }));
      const said = await screen.findByText(
        new RegExp(words.orders.done.confirmedAlone.split('{{')[0]),
      );
      expect(brought.mock.contexts.some((one) => (one as Element).contains(said))).toBe(reveals);
      brought.mockClear();

      turnTo('wide');
      turnTo('phone');

      expect(brought).not.toHaveBeenCalled();
      brought.mockRestore();
    },
  );
});
