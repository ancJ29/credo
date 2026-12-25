import { type PressList, type Presses, staffConfig } from '@credo/shared';
import {
  DEMO_DELIVERIES,
  DEMO_EMPLOYEES,
  DEMO_ORDERS,
  DEMO_STAFF_SETUP,
  DEMO_TODAY,
} from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { byRoot, changeCopy, openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { Api } from '../../api';
import type { DeviceStore } from '../../device';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
/** A person of the office, who holds every right of the orders, and one of the warehouse, who sees them. */
const [OFFICE, WAREHOUSE] = ['EMP-0002', 'EMP-0004'];
const person = (code: string) => DEMO_EMPLOYEES.find((one) => one.code === code)!;
const [KHO, , GIAO] = DEMO_STAFF_SETUP.departments;
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const free = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
const waiting = DEMO_DELIVERIES.find((one) => one.state === 'waiting')!;
const list = (named: Partial<PressList> = {}): PressList => ({
  departments: [],
  people: [],
  without: [],
  ...named,
});
/** The owner saves the lists before the app reads anything. */
const limited = (presses: Presses) => (_spied: Spied, original: Api, device: DeviceStore) =>
  void byRoot(device, () => original.savePresses({ presses, version: null }));
const turn = (who: string) => words.orders.turnOf.replace('{{who}}', who);
const titled = (order: { number: string }) =>
  screen.findByRole('heading', {
    level: 2,
    name: words.orders.orderTitle.replace('{{number}}', order.number),
  });
const button = (name: string) => screen.queryByRole('button', { name });
const open = (path: string, as: string, presses: Presses, over: object = {}) =>
  openApp(path, {
    as,
    language: 'vi',
    ownStatuses: 'warehouse',
    override: limited(presses),
    ...over,
  });

beforeEach(hideByWidthNow);

describe('a step a company’s list limits, on the pages', () => {
  it('draws no button to who is not named and says whose turn it is', async () => {
    atWidth('wide');
    open(`/orders/${draft.id}`, OFFICE, { 'order/confirmed': list({ departments: [KHO.id] }) });
    await titled(draft);

    expect(await screen.findByText(turn(KHO.name))).toBeTruthy();
    expect(button(words.orders.confirmAlone)).toBeNull();
    // the form stays with whoever may change orders
    expect((await screen.findAllByRole('textbox')).length).toBeGreaterThan(0);
  });

  it.each(['phone', 'wide'] as const)(
    'fills no button of the row for who is left out, and one again with no list (%s)',
    async (width) => {
      atWidth(width);
      const filled = async () => {
        const row = await screen.findByRole('group', { name: words.orders.statusMoves });
        return row.querySelectorAll('[data-meaning="main"]').length;
      };
      const barred = open(`/orders/${free.id}`, OFFICE, {
        'order/prepared': list({ departments: [KHO.id] }),
      });
      await screen.findByText(turn(KHO.name));
      // no way over the step, by hand or with no driver; the give, which leaves the order there, stays
      expect(await screen.findByRole('button', { name: words.orders.sendAgain })).toBeTruthy();
      expect(button('Chuyển sang Đang giao')).toBeNull();
      expect(button(words.orders.outside)).toBeNull();
      expect(await filled()).toBe(0);
      barred.unmount();

      openApp(`/orders/${free.id}`, { as: OFFICE, language: 'vi', ownStatuses: 'warehouse' });
      await screen.findByRole('button', { name: 'Chuyển sang Đã soạn hàng' });
      expect(await filled()).toBe(1);
    },
  );

  it('draws the button to who is named without the right, and the press goes through', async () => {
    atWidth('wide');
    const drawn = open(`/orders/${draft.id}`, WAREHOUSE, {
      'order/confirmed': list({ departments: [KHO.id] }),
    });

    await user.click(await screen.findByRole('button', { name: words.orders.confirmAlone }));

    await waitFor(() => expect(drawn.api.confirmOrder).toHaveBeenCalledOnce());
    await waitFor(() => expect(button(words.orders.confirmAlone)).toBeNull());
    expect(screen.queryByText(turn(KHO.name))).toBeNull();
  });

  it('says a department once, a person of it by it', async () => {
    atWidth('wide');
    open(`/orders/${draft.id}`, OFFICE, {
      'order/confirmed': list({
        departments: [KHO.id, GIAO.id],
        people: [person('EMP-0005').id],
      }),
    });

    expect(await screen.findByText(turn(`${KHO.name}, ${GIAO.name}`))).toBeTruthy();
  });

  it('names two and counts the rest', async () => {
    atWidth('wide');
    open(`/orders/${draft.id}`, OFFICE, {
      'order/confirmed': list({
        departments: [KHO.id],
        people: [person('EMP-0005').id, person('EMP-0006').id],
      }),
    });
    const two = `${KHO.name}, ${person('EMP-0005').shortName ?? person('EMP-0005').name}`;

    expect(
      await screen.findByText(
        turn(words.orders.turnMore.replace('{{names}}', two).replace('{{count}}', '1')),
      ),
    ).toBeTruthy();
  });

  it('says the owner’s turn where the list names nobody left', async () => {
    atWidth('wide');
    open(`/orders/${draft.id}`, OFFICE, { 'order/confirmed': list() });

    expect(await screen.findByText(turn(words.orders.turnOwner))).toBeTruthy();
  });

  it('offers the owner every button and says nothing', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, {
      language: 'vi',
      ownStatuses: 'warehouse',
      override: (_spied, original) =>
        void original.savePresses({ presses: { 'order/confirmed': list() }, version: null }),
    });

    expect(await screen.findByRole('button', { name: words.orders.confirmAlone })).toBeTruthy();
    expect(screen.queryByText(turn(words.orders.turnOwner))).toBeNull();
  });

  it('refuses in its own words a press of a page from before the lists, and the button goes and the turn is said', async () => {
    atWidth('wide');
    const drawn = openApp(`/orders/${free.id}`, {
      as: OFFICE,
      language: 'vi',
      ownStatuses: 'warehouse',
      override: (spied, original, device) => {
        spied.moveOrderStatus.mockImplementation(async (id, request) => {
          await byRoot(device, () =>
            original.savePresses({
              presses: { 'order/prepared': list({ departments: [KHO.id] }) },
              version: null,
            }),
          );
          return await original.moveOrderStatus(id, request);
        });
      },
    });
    const press = 'Chuyển sang Đã soạn hàng';

    await user.click(await screen.findByRole('button', { name: press }));

    expect(await screen.findByText(words.orders.pressForbidden)).toBeTruthy();
    expect(await screen.findByText(turn(KHO.name))).toBeTruthy();
    await waitFor(() => expect(button(press)).toBeNull());
    expect(drawn.api.moveOrderStatus).toHaveBeenCalledOnce();
  });

  it('says today’s words for a refusal in a company with no list', async () => {
    atWidth('wide');
    openApp(`/orders/${free.id}`, {
      as: OFFICE,
      language: 'vi',
      ownStatuses: 'warehouse',
      cue: 'moveOrderStatus:403',
    });

    await user.click(await screen.findByRole('button', { name: 'Chuyển sang Đã soạn hàng' }));

    expect(await screen.findByText(words.orders.statusMoveForbidden)).toBeTruthy();
    expect(screen.queryByText(words.orders.pressForbidden)).toBeNull();
  });

  it('refuses a confirm, then a cancel, a step at a time in the same words', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, {
      as: OFFICE,
      language: 'vi',
      ownStatuses: 'warehouse',
      override: (spied, original, device) => {
        spied.confirmOrder.mockImplementation(async (id, request) => {
          await byRoot(device, () =>
            original.savePresses({ presses: { 'order/confirmed': list() }, version: null }),
          );
          return await original.confirmOrder(id, request);
        });
      },
    });

    await user.click(await screen.findByRole('button', { name: words.orders.confirmAlone }));

    expect(await screen.findByText(words.orders.pressForbidden)).toBeTruthy();
    expect(await screen.findByText(turn(words.orders.turnOwner))).toBeTruthy();
    await waitFor(() => expect(button(words.orders.confirmAlone)).toBeNull());
  });

  it('offers in "Giao ngoài" only the ways this person may press', async () => {
    atWidth('wide');
    open(`/orders/${free.id}`, OFFICE, { 'order/fulfilled': list() });
    await titled(free);

    await user.click(await screen.findByRole('button', { name: words.orders.outside }));

    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('radio', { name: words.orders.outsideCarrier })).toBeTruthy();
    expect(dialog.queryByRole('radio', { name: words.orders.outsideCounter })).toBeNull();
  });

  it('says the refusal of a window’s press that the lists took away', async () => {
    atWidth('wide');
    openApp(`/orders/${free.id}`, {
      as: OFFICE,
      language: 'vi',
      ownStatuses: 'warehouse',
      override: (spied, original, device) => {
        spied.sendOrderOutside.mockImplementation(async (id, request) => {
          await byRoot(device, () =>
            original.savePresses({
              presses: {
                'order/fulfilled': list(),
                'request/waiting': list(),
                'request/left': list(),
              },
              version: null,
            }),
          );
          return await original.sendOrderOutside(id, request);
        });
      },
    });
    await user.click(await screen.findByRole('button', { name: words.orders.outside }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('radio', { name: words.orders.outsideCounter }));

    await user.click(dialog.getByRole('button', { name: words.orders.outsideCounterMain }));

    expect(await screen.findByText(words.orders.pressForbidden)).toBeTruthy();
    await waitFor(() => expect(button(words.orders.outside)).toBeNull());
  });

  it('draws the cancel of a delivery to who its list names alone', async () => {
    atWidth('wide');
    open(`/deliveries/${waiting.id}`, OFFICE, {
      'request/cancelled': list({ people: [person(WAREHOUSE).id] }),
    });
    await screen.findByRole('heading', { level: 2 });

    await waitFor(() => expect(button(words.orders.cancelRequest)).toBeNull());
  });

  it('draws it to the person named without the right', async () => {
    atWidth('wide');
    open(`/deliveries/${waiting.id}`, WAREHOUSE, {
      'request/cancelled': list({ people: [person(WAREHOUSE).id] }),
    });

    expect(await screen.findByRole('button', { name: words.orders.cancelRequest })).toBeTruthy();
  });

  it('counts an order whose next step names the reader as waiting on them', async () => {
    atWidth('wide');
    open('/orders', WAREHOUSE, { 'order/prepared': list({ departments: [KHO.id] }) });

    expect(
      await screen.findByRole('table', { name: new RegExp(`^${words.orders.yourTurn} · \\d+$`) }),
    ).toBeTruthy();
  });

  it('counts none for who no list names', async () => {
    atWidth('wide');
    open('/orders', OFFICE, { 'order/prepared': list({ departments: [KHO.id] }) });
    await screen.findByRole('heading', { level: 2, name: words.nav.orders });
    await screen.findAllByRole('table');

    expect(
      screen.queryByRole('table', { name: new RegExp(`^${words.orders.yourTurn}`) }),
    ).toBeNull();
  });

  it('counts for the owner an order whose next step names nobody left', async () => {
    atWidth('wide');
    openApp('/orders', {
      language: 'vi',
      ownStatuses: 'warehouse',
      override: (_spied, original) =>
        void original.savePresses({ presses: { 'order/prepared': list() }, version: null }),
    });

    expect(
      await screen.findByRole('table', { name: new RegExp(`^${words.orders.yourTurn} · \\d+$`) }),
    ).toBeTruthy();
  });

  it('says a person by their whole name where the company keeps no short one', async () => {
    atWidth('wide');
    const who = person('EMP-0005');
    openApp(`/orders/${draft.id}`, {
      as: OFFICE,
      language: 'vi',
      ownStatuses: 'warehouse',
      override: (spied, original, device) => {
        limited({ 'order/confirmed': list({ people: [who.id] }) })(spied, original, device);
        changeCopy(spied, original, (data) => ({
          ...data,
          setup: { ...data.setup, fields: { ...staffConfig(data.setup).fields, shortName: false } },
        }));
      },
    });

    expect(await screen.findByText(turn(who.name))).toBeTruthy();
  });

  it('says in its own words that a new order was saved and not moved, where the lists took the confirm', async () => {
    atWidth('wide');
    openApp(`/orders/new?copy=${draft.id}`, {
      as: OFFICE,
      language: 'vi',
      ownStatuses: 'warehouse',
      override: (spied, original, device) => {
        spied.confirmOrder.mockImplementation(async (id, request) => {
          await byRoot(device, () =>
            original.savePresses({ presses: { 'order/confirmed': list() }, version: null }),
          );
          return await original.confirmOrder(id, request);
        });
      },
    });

    await user.click(await screen.findByRole('button', { name: words.orders.saveOrder }));

    expect(await screen.findByText(new RegExp(words.orders.pressForbidden))).toBeTruthy();
    expect(screen.getByText(new RegExp(words.orders.savedNotMoved))).toBeTruthy();
  });

  it('saves a new order as a draft, and moves it no further, for who may not confirm', async () => {
    atWidth('wide');
    const drawn = open(`/orders/new?copy=${draft.id}`, OFFICE, {
      'order/confirmed': list({ departments: [KHO.id] }),
    });

    await user.click(await screen.findByRole('button', { name: words.orders.saveDraft }));
    expect(screen.queryByRole('button', { name: words.orders.saveOrder })).toBeNull();

    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(await screen.findByText(turn(KHO.name))).toBeTruthy();
    expect(drawn.api.confirmOrder).not.toHaveBeenCalled();
  });

  it('offers no give that would take the order over a kept step, and says whose turn it is', async () => {
    atWidth('wide');
    openApp(`/orders/${free.id}`, {
      as: OFFICE,
      language: 'vi',
      ownStatuses: 'warehouse',
      override: (spied, original, device) => {
        limited({ 'order/prepared': list({ departments: [KHO.id] }) })(spied, original, device);
        // a company that gives without confirming first, its give landing on "Đang giao"
        spied.listFieldsCopy.mockImplementation(async (version) => {
          const read = await original.listFieldsCopy(version);
          if (!read.changed) return read;
          const { flow } = read.data;
          const { confirmFirst: _first, ...order } = flow!.kinds['order'];
          return {
            ...read,
            data: {
              ...read.data,
              flow: {
                ...flow!,
                kinds: { ...flow!.kinds, order: { ...order, given: 'left' } },
              },
            },
          };
        });
      },
    });

    expect(await screen.findByText(turn(KHO.name))).toBeTruthy();
    expect(button(words.orders.sendAgain)).toBeNull();
    expect(button(words.orders.outside)).toBeNull();
  });

  it('says its own words to who moves a note over a step kept from them', async () => {
    atWidth('wide');
    const drawn = open(`/deliveries/${waiting.id}`, OFFICE, {
      'order/prepared': list({ departments: [KHO.id] }),
    });

    await user.click(await screen.findByRole('button', { name: 'Đã lấy hàng' }));

    expect(await screen.findByText(words.orders.pressForbidden)).toBeTruthy();
    expect(drawn.api.moveDeliveryStatus).toHaveBeenCalledOnce();
  });
});
