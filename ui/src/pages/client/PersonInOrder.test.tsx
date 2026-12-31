import { addDays } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PageProps } from '../../page';
import { useSendChoice } from '../../parts/OrderSend';
import { choose } from '../../../tests/choose';
import { changeSetup, openApp, person, type Spied } from '../../../tests/open';
import { orderDocsOn } from '../../../tests/orders';
import { answerPrices } from '../../../tests/pricesAsk';
import { boxDay, typeDay } from '../../../tests/typeDay';
import { dayPills } from '../../../tests/pickSheet';
import { atWidth, type Width } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import { CHECK_EVERY_MS } from '../../copies';
import { weekdayDay } from '../../day';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;

/** The give window is titled by the act and the order it is for, so its name is read by its start. */
const giveTitle = new RegExp(`^${words.orders.confirm}`);

/** The give window's own press: the page's press under it has the same name, so it is read inside the window. */
const giveSubmitLater = async () =>
  within(await screen.findByRole('dialog', { name: giveTitle })).getByRole<HTMLButtonElement>(
    'button',
    { name: words.orders.confirmSubmit },
  );
const user = userEvent.setup({ delay: null });
const OWNER = 'Nguyễn Thị Hoa';
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const adds = (text: string) => words.lists.addTyped.replace('{{name}}', text);

/** A box of a list by its label: typed into from 768; on a phone a press, which opens a sheet. */
const boxOf = (label: string) =>
  waitFor(() => {
    const typed = screen.queryByRole<HTMLInputElement>('combobox', { name: starting(label) });
    return typed ?? screen.getByRole<HTMLButtonElement>('button', { name: starting(label) });
  });
/** What a box holds: a typed box's text, a pressed box's value. */
const held = (box: HTMLElement) =>
  box instanceof HTMLInputElement
    ? box.value
    : (box.querySelector('[id$="-value"]')?.textContent ?? '');
const driverBox = () => boxOf(words.orders.driver);
const driver = async () => held(await driverBox());
/** A row of the list that is open: the drop-down's option, or the sheet's radio. */
const optionNamed = async (name: string | RegExp) =>
  await waitFor(() => {
    const listed = screen.queryByRole('listbox');
    return listed
      ? within(listed).getByRole('option', { name })
      : screen.getByRole('radio', { name });
  });
const dialogOf = async (title: string) =>
  within(await screen.findByRole('dialog', { name: starting(title) }));
const give = () => giveSubmitLater();
/** A draft's one press: credo's words for a plain company, the default line's otherwise. */
const CONFIRMS = new RegExp(`^(${words.orders.confirmAlone}|Chốt đơn)$`);

type Options = { override?: (spied: Spied, original: Api) => void };

/** The step's way on: at step 2 it opens the preview. */
const next = () =>
  user.click(
    screen.getByRole('button', {
      name: new RegExp(`^(${words.orders.stepNext}$|${words.orders.toPreview}( · |$))`),
    }),
  );

/** A new owner who went straight to her first order and saved it as a draft: alone in her company, her order read. At every width she confirms it and "Giao đơn này" opens the window that asks the driver. On a phone the new order is filled in two steps. */
async function draft(width: Width, { override }: Options = {}) {
  atWidth(width);
  const drawn = openApp('/orders', {
    firstSetup: 'open',
    language: 'vi',
    confirmed: true,
    override,
  });
  await user.click(
    await screen.findByRole('button', { name: words.firstSetup.toOrder }, { timeout: 10_000 }),
  );
  await answerPrices(user);
  await screen.findByRole('button', {
    name: width === 'phone' ? words.orders.stepNext : words.orders.saveDraft,
  });
  /** Picks the row that adds: with the typed words from 768, the bare one at the sheet's foot on a phone. */
  const addFrom = async (label: string, typed: string, bare: string) => {
    const box = await boxOf(label);
    if (width === 'phone') {
      await user.click(box);
      await user.click(await screen.findByRole('button', { name: bare }));
    } else {
      await user.type(box, typed);
      await user.click(await optionNamed(adds(typed)));
    }
  };
  const nameOnPhone = async (window: Awaited<ReturnType<typeof dialogOf>>, typed: string) => {
    if (width !== 'phone') return;
    await user.type(window.getAllByRole('textbox', { name: /^Tên/ })[0], typed);
  };
  await addFrom(words.orders.customer, 'Hưng Thịnh', words.lists.customers.newButton);
  const customer = await dialogOf(words.lists.customers.newTitle);
  await nameOnPhone(customer, 'Hưng Thịnh');
  await user.click(customer.getByRole('button', { name: words.lists.customers.create }));
  await waitFor(async () => expect(held(await boxOf(words.orders.customer))).toBe('Hưng Thịnh'));
  if (width === 'phone') await next();
  await addFrom(words.orders.product, 'Xi măng', words.lists.products.newButton);
  const product = await dialogOf(words.lists.products.newTitle);
  await nameOnPhone(product, 'Xi măng');
  await user.type(
    product.getByRole('textbox', { name: starting(words.lists.columns.price) }),
    '95000',
  );
  await user.click(product.getByRole('button', { name: words.lists.products.create }));
  // from 768 the new product's quantity takes the focus; on a phone the focus goes back to the pressed box, so the
  // quantity is pressed (the order's own tests hold where its focus goes)
  const quantity = () => screen.getByLabelText<HTMLInputElement>(words.orders.quantity);
  if (width === 'phone') await user.click(await waitFor(quantity));
  else await waitFor(() => expect(quantity()).toBe(document.activeElement));
  await user.keyboard('40');
  if (width === 'phone') await next();
  await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
  await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
  // saved, then confirmed, then given: the give's window asks the driver
  await user.click(await screen.findByRole('button', { name: CONFIRMS }));
  await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
  await screen.findByRole('dialog');
  await driverBox();
  return drawn;
}

/** The row that adds, pressed with nothing typed or with `typed`, and the window it opens. A phone's sheet of a
 * few people has no search, so there the words are typed in the window. */
async function openAdd(typed?: string) {
  const box = await driverBox();
  await user.click(box);
  const typedHere = typed !== undefined && box instanceof HTMLInputElement;
  if (typedHere) {
    await user.clear(box);
    await user.type(box, typed);
  }
  await user.click(
    box instanceof HTMLInputElement
      ? await optionNamed(typedHere ? adds(typed) : words.staff.add)
      : await screen.findByRole('button', { name: words.staff.add }),
  );
  const window = await dialogOf(words.addPerson.title);
  if (typed !== undefined && !typedHere) await user.type(nameIn(window), typed);
  return window;
}
const addButton = (window: Awaited<ReturnType<typeof dialogOf>>) =>
  window.getByRole('button', { name: words.addPerson.submit });
const nameIn = (window: Awaited<ReturnType<typeof dialogOf>>) =>
  window.getByRole<HTMLInputElement>('textbox', { name: starting(words.addPerson.name) });

describe.each(['phone', 'wide'] as const)(
  'adding a person while giving an order, at %s',
  (width) => {
    it('adds Hùng from the row, sends the message, goes back with Hùng chosen and the day kept, the focus on "Giao", and the order names Hùng', async () => {
      const drawn = await draft(width);
      expect(await driver()).toBe(OWNER);

      // the row with nothing typed: an empty name box; the day picked is kept through it all
      const adding = await openAdd();
      expect(nameIn(adding).value).toBe('');
      await user.type(nameIn(adding), 'Hùng');
      await user.click(addButton(adding));
      expect(await screen.findByRole('dialog', { name: starting('Đã thêm Hùng') })).toBeTruthy();
      await waitFor(async () => expect(await driver()).toBe('Hùng'));

      await user.click(await screen.findByRole('button', { name: words.orders.toOrder }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: /Đã thêm/ })).toBeNull());
      await waitFor(async () => expect(document.activeElement).toBe(await give()));
      expect(await driver()).toBe('Hùng');
      await user.click(await give());
      await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
      const request = drawn.api.sendOrder.mock.calls[0][1];
      const added = drawn.api.addEmployee.mock.calls[0][0];
      expect(request.driverId).toBe(added.id);
      expect(added.name).toBe('Hùng');
      expect(drawn.api.sendOrder).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ driverId: added.id }),
      );
    });

    it('"Hủy" goes back with her own name still in the box and "Giao" ready', async () => {
      await draft(width);

      const adding = await openAdd();
      await user.click(adding.getByRole('button', { name: words.parts.cancel }));

      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: /Thêm nhân viên/ })).toBeNull(),
      );
      await waitFor(async () => expect(await driver()).toBe(OWNER));
      expect((await give()).hasAttribute('disabled')).toBe(false);
      await waitFor(async () => expect(document.activeElement).toBe(await give()));
    });

    it('chooses the person added however the message is closed: the cross, or Escape', async () => {
      // with no password shown once, which would hold the message until its own press
      await draft(width, {
        override: (spied, original) =>
          spied.addEmployee.mockImplementation(async (request) => {
            const added = await original.addEmployee(request);
            return added.kind === 'added'
              ? { ...added, reply: { ...added.reply, password: null } }
              : added;
          }),
      });
      for (const [index, close] of ['cross', 'escape'].entries()) {
        const adding = await openAdd();
        await user.type(nameIn(adding), `Hùng ${index}`);
        await user.click(addButton(adding));
        const message = await screen.findByRole('dialog', { name: starting('Đã thêm') });
        if (close === 'cross')
          await user.click(within(message).getByRole('button', { name: words.parts.close }));
        else await user.keyboard('{Escape}');

        await waitFor(() => expect(screen.queryByRole('dialog', { name: /Đã thêm/ })).toBeNull());
        await waitFor(async () => expect(await driver()).toBe(`Hùng ${index}`));
        await waitFor(async () => expect(document.activeElement).toBe(await give()));
      }
    });

    it('says the add in its own line where it fails or a code is taken, chooses nobody and keeps what was typed', async () => {
      await draft(width, {
        override: (spied) => {
          spied.addEmployee.mockRejectedValueOnce(new ApiError(500));
          spied.addEmployee.mockResolvedValueOnce({ kind: 'taken' });
        },
      });
      const adding = await openAdd();
      await user.type(nameIn(adding), 'Hùng');
      await user.click(addButton(adding));
      expect(await screen.findByText(words.addPerson.failed)).toBeTruthy();
      await user.click(addButton(adding));
      expect(await screen.findByText(words.addPerson.taken)).toBeTruthy();
      expect(nameIn(adding).value).toBe('Hùng');
      await user.click(adding.getByRole('button', { name: words.parts.cancel }));

      await waitFor(async () => expect(await driver()).toBe(OWNER));
    });

    it('puts a person who may not deliver in the list but chooses nobody, nor the owner in her place: a line and a way to her page, "Giao" waiting', async () => {
      await draft(width, {
        override: (spied, original) =>
          changeSetup(spied, original, (setup) => ({
            ...setup,
            base: { ...setup.base, 'deliveries.canDeliver': false },
          })),
      });

      const adding = await openAdd();
      await user.type(nameIn(adding), 'Hùng');
      await user.click(addButton(adding));
      await user.click(await screen.findByRole('button', { name: words.orders.toOrder }));

      expect(
        await screen.findByText(words.orders.mayNotDeliver.replace('{{name}}', 'Hùng')),
      ).toBeTruthy();
      expect(await driver()).toBe('');
      expect((await give()).hasAttribute('disabled')).toBe(true);
      const open = screen.getByRole('link', { name: words.addPerson.open });
      expect(open.getAttribute('href')).toMatch(/^\/staff\//);
      // the focus goes to the way to her page, beside the line that says why; no list opens over them
      await waitFor(() => expect(document.activeElement).toBe(open));
      expect(screen.queryByRole('listbox')).toBeNull();
      expect(screen.queryByRole('radiogroup')).toBeNull();
      // the line goes at the next choice
      await user.click(await driverBox());
      await user.click(await optionNamed(starting(OWNER)));
      await waitFor(() =>
        expect(
          screen.queryByText(words.orders.mayNotDeliver.replace('{{name}}', 'Hùng')),
        ).toBeNull(),
      );
      expect(await driver()).toBe(OWNER);
    });

    it('chooses nobody by an answer that lands after its window was closed, and the person is in the list', async () => {
      const answer: { release?: () => void } = {};
      const drawn = await draft(width, {
        override: (spied, original) => {
          spied.addEmployee.mockImplementationOnce(async (request) => {
            await new Promise<void>((release) => (answer.release = release));
            return await original.addEmployee(request);
          });
        },
      });
      const adding = await openAdd();
      await user.type(nameIn(adding), 'Hùng');
      await user.click(addButton(adding));
      await waitFor(() => expect(answer.release).toBeDefined());
      await user.click(adding.getByRole('button', { name: words.parts.cancel }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: /Thêm nhân viên/ })).toBeNull(),
      );

      answer.release!();

      await waitFor(() => expect(drawn.api.addEmployee).toHaveBeenCalledOnce());
      // two people may deliver now, so nobody is held any more (the box was untouched), and nobody is chosen by the answer
      await waitFor(async () => expect(await driver()).toBe(''));
      expect((await give()).hasAttribute('disabled')).toBe(true);
      expect(screen.queryByRole('dialog', { name: /Đã thêm/ })).toBeNull();
      await user.click(await driverBox());
      expect(await optionNamed(starting('Hùng'))).toBeTruthy();
    });
  },
);

describe('the name typed in the driver’s box', () => {
  it('starts the add window’s name box, from 768', async () => {
    await draft('wide');

    const adding = await openAdd('Hùng');

    expect(nameIn(adding).value).toBe('Hùng');
  });
});

const demoDraft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const turnTo = (width: Width) => {
  act(() => {
    atWidth(width);
  });
};
const hasRow = async () => {
  // her company runs credo's own press: the confirm opens the window that asks the driver
  await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
  await user.click(await driverBox());
  const row = within(await screen.findByRole('listbox')).queryByRole('option', {
    name: words.staff.add,
  });
  return row !== null;
};

describe('a company whose layers do not give the right to deliver', () => {
  it('chooses the person added with the department that gives it, in the same window, and says nothing', async () => {
    const unit = {
      id: 'dept-delivery',
      name: 'Giao hàng',
      colourSlot: 1,
      permissions: {},
      extra: {},
    };
    // the company says who delivers by department only once the window is open: a company where the
    // owner has no department and one does give the right has no driver to draw the box with
    let byDepartment = false;
    await draft('wide', {
      override: (spied, original) => {
        changeSetup(spied, original, (setup) =>
          byDepartment
            ? {
                ...setup,
                base: { ...setup.base, 'deliveries.canDeliver': false },
                departments: [
                  { ...unit, permissions: { 'deliveries.canDeliver': true } },
                ] as typeof setup.departments,
              }
            : setup,
        );
        // the fake's own setup holds no such department: the person comes back linked to it
        spied.addEmployee.mockImplementation(async (request) => {
          const added = await original.addEmployee(request);
          if (added.kind !== 'added') return added;
          const { employee } = added.reply.employee;
          return {
            ...added,
            reply: {
              ...added.reply,
              employee: {
                ...added.reply.employee,
                employee: { ...employee, department: { id: unit.id, name: unit.name } },
              },
            },
          };
        });
      },
    });

    byDepartment = true;
    const adding = await openAdd();
    await user.type(nameIn(adding), 'Hùng');
    await choose(
      user,
      adding.getByRole('combobox', { name: words.addPerson.department }),
      unit.name,
    );
    await user.click(addButton(adding));
    await user.click(await screen.findByRole('button', { name: words.orders.toOrder }));

    await waitFor(async () => expect(await driver()).toBe('Hùng'));
    expect(screen.queryByText(words.orders.mayNotDeliver.replace('{{name}}', 'Hùng'))).toBeNull();
    expect((await give()).hasAttribute('disabled')).toBe(false);
  });
});

describe('a lost answer pressed again', () => {
  it('chooses the one person, and with another name says what was saved before', async () => {
    const drawn = await draft('phone', {
      override: (spied, original) =>
        spied.addEmployee.mockImplementationOnce(async (request) => {
          await original.addEmployee(request);
          throw new ApiError(null);
        }),
    });
    const adding = await openAdd();
    await user.type(nameIn(adding), 'Hùng');
    await user.click(addButton(adding));
    await screen.findByText(words.addPerson.failed);
    await user.clear(nameIn(adding));
    await user.type(nameIn(adding), 'Hưng');
    await user.click(addButton(adding));
    await user.click(await screen.findByRole('button', { name: words.orders.toOrder }));

    await waitFor(async () => expect(await driver()).toBe('Hùng'));
    expect(
      screen.getByText(words.orders.personSavedBefore.replace('{{name}}', 'Hùng')),
    ).toBeTruthy();
    expect(drawn.api.addEmployee).toHaveBeenCalledTimes(2);
  });
});

describe('the row that adds a person', () => {
  it('is drawn for the owner alone: not for a colleague, even one who may add staff', async () => {
    atWidth('wide');
    openApp(`/orders/${demoDraft.id}`, { language: 'vi', confirmed: true });
    expect(await hasRow()).toBe(true);
  });

  it('is not drawn for a colleague who gives orders', async () => {
    atWidth('wide');
    const colleague = person('EMP-0001');
    const before = colleague.permissions;
    colleague.permissions = { ...before, 'staff.canView': true, 'staff.canCreate': true };
    try {
      openApp(`/orders/${demoDraft.id}`, { as: 'EMP-0001', language: 'vi', confirmed: true });
      expect(await hasRow()).toBe(false);
    } finally {
      colleague.permissions = before;
    }
  });
});

describe('a window over a window, on a phone', () => {
  afterEach(() => vi.useRealTimers());

  it('Escape closes the window on top alone, and the window under it is still open with its cross again', async () => {
    await draft('phone');
    const under = await screen.findByRole('dialog', { name: giveTitle });
    expect(within(under).queryByRole('button', { name: words.parts.close })).not.toBeNull();

    await openAdd();
    // the window under is held while the other is open: it has no cross
    expect(within(under).queryByRole('button', { name: words.parts.close })).toBeNull();
    await user.keyboard('{Escape}');

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /Thêm nhân viên/ })).toBeNull(),
    );
    expect(within(under).queryByRole('button', { name: words.parts.close })).not.toBeNull();
    expect(screen.getByRole('dialog', { name: giveTitle })).toBeTruthy();
  });

  it('loses nothing typed or shown to a turn of the tablet across 768, while the name is typed and while the message is open', async () => {
    await draft('phone');
    const adding = await openAdd();
    await user.type(nameIn(adding), 'Hùng');

    turnTo('wide');
    // the confirm's window stays under the message, drawn again or not: it is the page's
    expect(screen.getAllByRole('dialog')).toHaveLength(2);
    expect(nameIn(await dialogOf(words.addPerson.title)).value).toBe('Hùng');
    await user.click(addButton(await dialogOf(words.addPerson.title)));
    expect(await screen.findByRole('dialog', { name: starting('Đã thêm') })).toBeTruthy();

    turnTo('phone');
    expect(await screen.findByRole('dialog', { name: starting('Đã thêm') })).toBeTruthy();
    turnTo('wide');
    await user.click(await screen.findByRole('button', { name: words.orders.toOrder }));
    await waitFor(async () => expect(await driver()).toBe('Hùng'));
  });
});

describe('a newer order lands under the window that adds a person', () => {
  afterEach(() => vi.useRealTimers());

  it('leaves the window open with what is typed in it, and chooses the person added in it on the newer order', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const drawn = await draft('wide');
    const adding = await openAdd();
    await user.type(nameIn(adding), 'Hùng');
    // a colleague corrects the order from another device: its version moves
    const [order] = await orderDocsOn(drawn.api, DEMO_TODAY);
    await drawn.api.correctOrder(order.record.id, {
      version: order.v,
      lines: order.record.lines.map(({ productId, quantity }) => ({
        productId,
        quantity: quantity + 1,
      })),
      note: 'Gọi trước',
    });

    vi.setSystemTime(Date.now() + CHECK_EVERY_MS + 1000);
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));

    // the page draws the newer order (a line of 41 where it was 40) with the window still over it
    await waitFor(() => expect(screen.getAllByText(/41/).length).toBeGreaterThan(0));
    // the confirm's window stays under the message, drawn again or not: it is the page's
    expect(screen.getAllByRole('dialog')).toHaveLength(2);
    expect(nameIn(await dialogOf(words.addPerson.title)).value).toBe('Hùng');
    await user.click(addButton(await dialogOf(words.addPerson.title)));
    await user.click(await screen.findByRole('button', { name: words.orders.toOrder }));
    await waitFor(async () => expect(await driver()).toBe('Hùng'));
  });
});

function Queries({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('the choice a page holds', () => {
  const page = { today: () => '2026-12-13' } as unknown as PageProps;

  it('takes the person added while her window is open, and again on a newer order', () => {
    const { result } = renderHook(() => useSendChoice(page, ''), { wrapper: Queries });
    act(() => result.current.openAdding('Hùng'));
    const window = result.current.adding!.window;

    act(() => result.current.add(window, 'p1', 'Hùng', true));
    expect(result.current.driverId).toBe('p1');
    expect(result.current.added).toEqual({ id: 'p1', name: 'Hùng', already: true });

    act(() => result.current.reset());
    expect(result.current.driverId).toBe('p1');
    expect(result.current.adding).not.toBeNull();
  });

  it('chooses nobody by an answer of a window that has closed or been replaced, and forgets the person at the next choice or a reset with no window', () => {
    const { result } = renderHook(() => useSendChoice(page, ''), { wrapper: Queries });
    act(() => result.current.openAdding(''));
    const first = result.current.adding!.window;
    act(() => result.current.closeAdding(first));
    act(() => result.current.add(first, 'p1', 'Hùng', false));
    expect(result.current.driverId).toBeNull();

    act(() => result.current.openAdding('Hưng'));
    act(() => result.current.add(first, 'p1', 'Hùng', false));
    expect(result.current.driverId).toBeNull();
    // a late close of the window that is gone shuts nothing of the newer one
    act(() => result.current.closeAdding(first));
    expect(result.current.adding).not.toBeNull();
    act(() => result.current.add(result.current.adding!.window, 'p2', 'Hưng', false));
    expect(result.current.driverId).toBe('p2');
    act(() => result.current.onDriver('p3'));
    expect(result.current.added).toBeNull();

    act(() => result.current.add(result.current.adding!.window, 'p2', 'Hưng', false));
    act(() => result.current.closeAdding(result.current.adding!.window));
    act(() => result.current.reset());
    expect(result.current.driverId).toBeNull();
    expect(result.current.added).toBeNull();
  });
});

describe.each(['phone', 'wide'] as const)('the whole way, at %s (390 and 1280)', (width) => {
  afterEach(() => vi.useRealTimers());

  it('a new company’s draft is given to somebody added on the way: "Giao đơn này", "Thêm “Hùng”", added, the message, "Về đơn hàng", Hùng in the box, another day kept, "Giao", and the order names Hùng', async () => {
    // the sheet's quick presses count from the device's day: the data set's
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${DEMO_TODAY}T09:00:00`));
    const drawn = await draft(width);
    // a box typed into from 768; on a phone pills, where "Ngày mai" answers whole
    const dayBox = () => screen.getByLabelText<HTMLInputElement>(starting(words.orders.sendDay));
    const later = addDays(DEMO_TODAY, width === 'phone' ? 1 : 2);
    const dayIsLater = async () => {
      if (width === 'wide') return expect(dayBox().value).toBe(boxDay(later));
      const day = await dayPills(words.orders.sendDay);
      expect(day.filled()).toBe(words.fields.presetTomorrow);
      expect(day.says()).toContain(weekdayDay(later, 'vi'));
    };
    if (width === 'phone') {
      const day = await dayPills(words.orders.sendDay);
      await user.click(day.getByRole('button', { name: words.fields.presetTomorrow }));
    } else typeDay(dayBox(), later);
    await waitFor(dayIsLater);

    // the row with "Hùng" typed: the window starts with the name and the add is one press
    const adding = await openAdd('Hùng');
    expect(nameIn(adding).value).toBe('Hùng');
    await user.click(addButton(adding));
    expect(await screen.findByRole('dialog', { name: starting('Đã thêm Hùng') })).toBeTruthy();
    expect(screen.getByRole('button', { name: new RegExp(words.invite.byPassword) })).toBeTruthy();

    // back in the same order: Hùng chosen, the day kept, the focus on "Giao"
    await user.click(await screen.findByRole('button', { name: words.orders.toOrder }));
    await waitFor(async () => expect(await driver()).toBe('Hùng'));
    await dayIsLater();
    await waitFor(async () => expect(document.activeElement).toBe(await give()));
    expect(screen.queryByText(words.orders.mayNotDeliver.replace('{{name}}', 'Hùng'))).toBeNull();

    await user.click(await give());
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    const request = drawn.api.sendOrder.mock.calls[0][1];
    expect(request.day).toBe(later);

    // the order names Hùng, as the person it is given to
    const [order] = await orderDocsOn(drawn.api, DEMO_TODAY);
    expect(order.record.state).toBe('confirmed');
    expect(order.record.request?.driver.name).toBe('Hùng');
    expect(drawn.api.addEmployee).toHaveBeenCalledOnce();
  });
});
