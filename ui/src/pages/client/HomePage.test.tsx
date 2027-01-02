import {
  partSent,
  dayCopy,
  addDays,
  type DeliveryRequest,
  type Order,
  type Reconciliation,
  type UserView,
} from '@credo/shared';
import { DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { changeRequests, holdRequests } from '../../../tests/deliveries';
import { changeOrders, holdOrders } from '../../../tests/orders';
import { type Api, ApiError } from '../../api';
import { openApp, person, type Spied } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { DAYS_A_BATCH } from '../../copies';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const TUNG = 'EMP-0005';
const home = () => screen.findByRole('heading', { level: 2, name: words.nav.home });
/** The person's rights as the app reads them, changed: the root signs in as another kind of person. */
const asUser = (change: Partial<UserView>) => (spied: Spied, original: Api) => {
  spied.me.mockImplementation(async () => {
    const answer = await original.me();
    return { ...answer, user: { ...answer.user, ...change } };
  });
};

describe('the owner’s home', () => {
  it('home-pages#1: the root reads what waits on her in counts, each opening the orders list with that filter and as many rows; today’s drivers and "Create order"', async () => {
    atWidth('phone');
    openApp('/home');
    await home();
    expect(await screen.findByRole('link', { name: words.orders.new })).toBeTruthy();
    expect(await screen.findByText(words.home.draft)).toBeTruthy();
    expect(screen.getByText(words.home.unpaid)).toBeTruthy();
    expect(screen.queryByText(words.home.nothing)).toBeNull();
    expect(await screen.findByRole('heading', { name: new RegExp(words.home.today) })).toBeTruthy();
    const draft = screen.getByText(words.home.draft).closest('button')!;
    expect(within(draft).getByText('3')).toBeTruthy();
    // a count beside a sum says what it counts
    const orders = '\\d+ orders?';
    expect(screen.getByText(words.home.unpaid).closest('button')!.textContent).toMatch(
      new RegExp(`${orders} · [\\d,]+ VND`),
    );
    await userEvent.click(draft);
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.orders })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText(/^DH-\d+/)).toHaveLength(3));
  });
});

/** Every day's closes, as the office left them: those given. */
const closedAre = (records: Partial<Reconciliation>[]) => (spied: Spied) =>
  spied.closedDaysCopy.mockImplementation(() =>
    Promise.resolve({
      changed: true,
      version: 'v1',
      data: { records: records.map((record, n) => ({ v: `c${n}`, record })) },
    } as never),
  );
const closeOf = (driver: { id: string; name: string }, over: Partial<Reconciliation> = {}) =>
  ({
    id: `X-${driver.id}`,
    day: DEMO_TODAY,
    driver,
    requests: [],
    toCollect: 100,
    handedIn: 100,
    difference: 0,
    closedBy: { id: null, code: null, name: 'Root' },
    closedAt: Date.parse(`${DEMO_TODAY}T08:30:00Z`),
    ...over,
  }) as Reconciliation;

/** The words of the cash a driver is to hand in, whatever the sum. */
const DUE = new RegExp(words.home.dueCash.replace('{{amount}}', '[\\d,]+ VND'));

describe('the owner’s home, at every width and for every kind of person', () => {
  it('home-pages#2: from 768 the blocks are cards of links and "Create order" is in the header; a driver’s day opens that driver’s close', async () => {
    for (const width of ['rows', 'wide'] as const) {
      atWidth(width);
      const drawn = openApp('/home');
      await home();
      expect(await screen.findByRole('link', { name: words.orders.new })).toBeTruthy();
      const draft = (await screen.findByText(words.home.draft)).closest('a')!;
      expect(draft.getAttribute('href')).toMatch(/^\/orders\?f=/);
      expect(within(draft).getByText('3')).toBeTruthy();
      const driver = (await screen.findByText('Võ Thanh Tùng')).closest('a')!;
      expect(driver.getAttribute('href')).toMatch(/^\/deliveries\/[\d-]+\/drivers\//);
      await waitFor(() => expect(driver.textContent).toMatch(DUE));
      drawn.unmount();
    }
  });

  it('home-pages#3: days a driver delivered and no one closed are listed under "Not closed"', async () => {
    atWidth('phone');
    openApp('/home', { override: closedAre([]) });
    await home();
    expect(await screen.findByRole('heading', { name: words.home.open })).toBeTruthy();
    expect(screen.queryByText(words.reconcile.closedTitle)).toBeNull();
    // an open day's row says the cash as today's does
    await waitFor(() =>
      expect(
        screen.getAllByRole('button').filter((row) => DUE.test(row.textContent ?? '')).length,
      ).toBeGreaterThan(1),
    );
  });

  it('home-pages#4: a closed driver-day wears the tag in place of the cash', async () => {
    atWidth('phone');
    const { id, name } = person(TUNG);
    openApp('/home', { override: closedAre([closeOf({ id, name }, { toCollect: 7000 })]) });
    await home();
    const row = async () =>
      (await screen.findByText(words.reconcile.closedTitle)).closest('button')!;
    // the row's line is drawn once every day is read
    await waitFor(async () => expect((await row()).textContent).toContain('delivered'));
    expect((await row()).textContent).not.toMatch(DUE);
  });

  it('home-pages#4b: a driver’s cash to hand in is said only once today’s closes are read: not while they are read, not where the read failed, which the home says, and not for a closed day', async () => {
    atWidth('phone');
    const { id, name } = person(TUNG);
    const row = async () => (await screen.findByText(name)).closest('button')!;
    const unread = openApp('/home', {
      override: (spied) => spied.closedDaysCopy.mockImplementation(() => new Promise(() => {})),
    });
    await home();
    await waitFor(async () => expect((await row()).textContent).toContain('delivered'));
    expect((await row()).textContent).not.toMatch(DUE);
    unread.unmount();

    const failed = openApp('/home', {
      override: (spied) => spied.closedDaysCopy.mockRejectedValue(new ApiError(503)),
    });
    await home();
    expect(await screen.findByText(words.common.dayMissed)).toBeTruthy();
    expect((await row()).textContent).not.toMatch(DUE);
    failed.unmount();

    openApp('/home', { override: closedAre([closeOf({ id, name }, { toCollect: 7000 })]) });
    await home();
    expect(await screen.findByText(words.reconcile.closedTitle)).toBeTruthy();
    await waitFor(async () => expect((await row()).textContent).toContain('delivered'));
    expect((await row()).textContent).not.toMatch(DUE);
  });

  it('no-prices: a company whose delivered notes hold no total reads no sum, not "0", beside a driver and an open day', async () => {
    atWidth('phone');
    openApp('/home', {
      prices: 'none',
      override: (spied, original) => {
        closedAre([])(spied);
        changeRequests(spied, original, ({ total: _total, ...note }) => ({
          ...note,
          state: 'delivered',
          deliveredAt: note.madeAt,
        }));
      },
    });
    await home();
    expect(await screen.findByRole('heading', { name: words.home.open })).toBeTruthy();
    expect(screen.queryAllByText(/^0\s*VND$/)).toHaveLength(0);
  });

  it('home-pages#5: a company with nothing yet says so in one line and offers "Create order"', async () => {
    atWidth('phone');
    openApp('/home', { empty: true, override: (spied) => holdRequests(spied, []) });
    expect(await screen.findByText(words.home.nothing, {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.getByRole('link', { name: words.orders.new })).toBeTruthy();
  });

  it('tidy-home: where the orders cannot be read the block says so with "Thử lại", never nothing to do, and reads them again', async () => {
    atWidth('phone');
    let down = true;
    openApp('/home', {
      override: (spied, original) =>
        spied.ordersCopy.mockImplementation((...asked) =>
          down ? Promise.reject(new ApiError(503)) : original.ordersCopy(...asked),
        ),
    });
    expect(await screen.findByText(words.common.loadFailed)).toBeTruthy();
    expect(screen.queryByText(words.home.nothing)).toBeNull();
    down = false;
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    expect(await screen.findByText(words.home.draft)).toBeTruthy();
    expect(screen.queryByText(words.common.loadFailed)).toBeNull();
  });

  it('home-pages#6: a person who may open the orders and the deliveries and see no price reads no money; one who may open nothing reads the one line and no press', async () => {
    atWidth('phone');
    const seeing = openApp('/home', {
      override: (spied, original) => {
        closedAre([])(spied);
        asUser({
          root: false,
          permissions: { 'orders.canView': true, 'deliveries.canView': true },
        })(spied, original);
      },
    });
    await home();
    expect(await screen.findByText(words.home.draft)).toBeTruthy();
    expect(screen.queryByText(words.home.unpaid)).toBeNull();
    expect(screen.queryByRole('link', { name: words.orders.new })).toBeNull();
    await screen.findByText('Võ Thanh Tùng');
    expect(await screen.findByRole('heading', { name: words.home.open })).toBeTruthy();
    expect(screen.queryByText(/VND/)).toBeNull();
    seeing.unmount();
    openApp('/home', { override: asUser({ root: false, permissions: {} }) });
    expect(await screen.findByText(words.home.nothing)).toBeTruthy();
  });

  it('tidy-home: a person shown neither their own deliveries nor the list of the day reads no window of deliveries, and one shown the orders block alone still reads the orders', async () => {
    atWidth('phone');
    let spy: Spied | undefined;
    openApp('/home', {
      override: (spied, original) => {
        spy = spied;
        asUser({ root: false, permissions: { 'orders.canView': true } })(spied, original);
      },
    });
    await home();
    expect(await screen.findByText(words.home.draft)).toBeTruthy();
    // Only the days an order waits on (the orders block's own read), never a batch of the deliveries' window.
    expect(spy!.deliveriesCopy.mock.calls.length).toBeLessThan(DAYS_A_BATCH);
    expect(spy!.closedDaysCopy).not.toHaveBeenCalled();
  });

  it('home-pages#7: a company that names turns gives a person with a department “Your turn” among the rows', async () => {
    atWidth('phone');
    openApp('/home', { as: 'EMP-0003', ownStatuses: 'turns' });
    await home();
    await screen.findByText(words.home.draft);
    expect(await screen.findByText(words.orders.yourTurn)).toBeTruthy();
  });

  it('home-pages#8: a confirmed order whose delivery day has passed is "late", with its count, and the row opens the list with that day', async () => {
    atWidth('phone');
    const late = {
      id: `O${DEMO_TODAY.replaceAll('-', '')}01ARZ3NDEKTSV4RRFFQ69G5FAV`,
      state: 'confirmed',
      day: DEMO_TODAY,
      total: 0,
      payments: [],
      request: {
        id: `D${DEMO_TODAY.replaceAll('-', '')}01ARZ3NDEKTSV4RRFFQ69G5FAV`,
        day: addDays(DEMO_TODAY, -1),
      },
    } as unknown as Order;
    openApp('/home', { override: (spied) => holdOrders(spied, [late]) });
    await home();
    const row = (await screen.findByText(words.home.late)).closest('button')!;
    // the count is a plain figure at the row's end, in no pill and with no second word
    expect(within(row).getByText('1')).toBeTruthy();
    expect(row.querySelector('[data-mark]')).toBeNull();
    expect(within(row).queryByText(words.orders.late)).toBeNull();
  });
});

describe('the driver’s home', () => {
  const notesOf =
    (change: (note: DeliveryRequest, at: number) => DeliveryRequest) =>
    (spied: Spied, original: Parameters<typeof changeRequests>[1]) => {
      let at = 0;
      changeRequests(spied, original, (note) =>
        note.driver.code === TUNG ? change(note, at++) : note,
      );
    };

  it('home-pages#9: the driver reads the next note as a card with its call, map and "Open the note", the others as rows, and no order and no other driver', async () => {
    atWidth('phone');
    openApp('/home', { as: TUNG });
    await home();
    expect(await screen.findByText(words.myDeliveries.call)).toBeTruthy();
    const open = screen.getByRole('link', { name: words.home.openNote });
    expect(open.getAttribute('href')).toMatch(/^\/my-deliveries\//);
    expect(screen.queryByText(words.orders.new)).toBeNull();
    expect(screen.queryByText(words.home.draft)).toBeNull();
    expect(screen.queryByText('Đặng Hoài Nam')).toBeNull();
    const delivered = (await screen.findByText(new RegExp(`${words.home.delivered} · 1`))).closest(
      'button',
    )!;
    await userEvent.click(delivered);
    expect(
      await screen.findByRole('heading', { level: 2, name: words.nav.myDeliveries }),
    ).toBeTruthy();
  });

  it('a PC offers no way to the driver’s page: no press on the next note, and the rows’ words with no link', async () => {
    openApp('/home', {
      as: TUNG,
      override: notesOf((note) => ({ ...note, state: 'waiting' })),
    });
    await home();
    expect(await screen.findByText(words.myDeliveries.call)).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.home.openNote })).toBeNull();
    expect((await screen.findAllByText(/^GH-\d+/)).length).toBeGreaterThan(0);
    const hrefs = screen.queryAllByRole('link').map((link) => link.getAttribute('href') ?? '');
    expect(hrefs.filter((href) => href.startsWith('/my-deliveries/'))).toEqual([]);
  });

  it('home-pages#10: with several waiting the late one is next, the urgent after it; the rest are rows that open their note', async () => {
    atWidth('phone');
    openApp('/home', {
      as: TUNG,
      override: notesOf((note, at) => ({
        ...note,
        state: 'waiting',
        total: at === 1 ? 0 : note.total,
        day: at < 2 ? addDays(note.day, -1) : note.day,
        order: at === 2 ? { ...note.order, urgent: true } : note.order,
      })),
    });
    await home();
    // every late note says so, not only the card's: a row under it wears the mark too
    await waitFor(() => {
      const late = screen.getAllByRole('button').filter((row) => row.querySelector('[data-mark]'));
      expect(late.map((row) => row.textContent).join()).toContain(words.orders.late);
    });
    expect(screen.getAllByRole('button').length).toBeGreaterThan(2);
    // the sum of what is left stands over the card from two notes on
    expect(
      await screen.findByText(new RegExp(`^${words.home.left.replace('{{n}}', '\\d+')} · `)),
    ).toBeTruthy();
  });

  it('a next note whose customer has no phone and no address says so, and whoever may change customers adds them from the home', async () => {
    atWidth('phone');
    // the person's rights in the data too, so that the server sends them the customers
    const tung = person(TUNG);
    const held = tung.permissions;
    onTestFinished(() => {
      tung.permissions = held;
    });
    tung.permissions = { ...held, 'customers.canView': true, 'customers.canEdit': true };
    openApp('/home', {
      as: TUNG,
      override: (spied, original) => {
        notesOf((note) => ({ ...note, customer: { ...note.customer, extra: {} } }))(
          spied,
          original,
        );
        spied.customersCopy.mockImplementation(async (version) => {
          const read = await original.customersCopy(version);
          if (!read.changed) return read;
          const records = read.data.records.map((one) => ({
            ...one,
            record: { ...one.record, extra: {} },
          }));
          return { ...read, data: { ...read.data, records } };
        });
      },
    });
    await home();
    expect(await screen.findByText(words.contact.none)).toBeTruthy();
    await userEvent.click(await screen.findByRole('button', { name: words.contact.add }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('home-pages#10b: with one note left no line repeats the card’s own money over it', async () => {
    atWidth('phone');
    openApp('/home', { as: TUNG });
    await home();
    await screen.findByText(words.home.openNote);
    // the row of what was delivered is drawn once the days are read
    await screen.findByText(new RegExp(`${words.home.delivered} · 1`));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    expect(
      screen.queryByText(new RegExp(`^${words.home.left.replace('{{n}}', '\\d+')}`)),
    ).toBeNull();
  });

  it('home-pages#11: a note with no total says no cash is taken; an urgent note wears its mark on the next one’s card and on its row', async () => {
    atWidth('phone');
    openApp('/home', {
      as: TUNG,
      override: notesOf((note) => ({
        ...note,
        state: 'waiting',
        total: 0,
        order: { ...note.order, urgent: true },
        customer: { ...note.customer, extra: {} },
      })),
    });
    await home();
    expect(await screen.findAllByText(words.myDeliveries.noCollect)).not.toEqual([]);
    const marks = screen.getAllByText(words.orders.urgent);
    expect(marks.length).toBeGreaterThan(1);
    expect(marks.some((mark) => mark.closest('button') !== null)).toBe(true);
  });

  it('no-prices: notes with no total draw no money to collect, no sum under the count and none in a row', async () => {
    atWidth('phone');
    openApp('/home', {
      as: TUNG,
      prices: 'none',
      override: notesOf(({ total: _total, ...note }) => ({
        ...note,
        lines: note.lines.map(({ price: _price, amount: _amount, ...line }) => line),
      })),
    });
    await home();
    await screen.findAllByText(words.home.openNote);
    expect(screen.queryByText(words.myDeliveries.collectLabel)).toBeNull();
    expect(screen.queryByText(words.myDeliveries.noCollect)).toBeNull();
    expect(screen.queryAllByText(/\d[.,]\d{3}/)).toHaveLength(0);
  });

  it('no-prices: several notes waiting with no total read the count alone under the head, and their rows no sum', async () => {
    atWidth('phone');
    openApp('/home', {
      as: TUNG,
      prices: 'none',
      override: notesOf(({ total: _total, ...note }) => ({
        ...note,
        state: 'waiting',
        lines: note.lines.map(({ price: _price, amount: _amount, ...line }) => line),
      })),
    });
    await home();
    await screen.findAllByText(words.home.openNote);
    expect(screen.queryAllByText(/\d[.,]\d{3}/)).toHaveLength(0);
    expect(
      await screen.findByText(new RegExp(`^${words.home.left.replace('{{n}}', '\\d+')}$`)),
    ).toBeTruthy();
  });

  it('no-prices: all delivered with no total says no cash to hand in, and the owner’s unpaid row is gone', async () => {
    atWidth('phone');
    const bare = notesOf(({ total: _total, ...note }) => ({ ...note, state: 'delivered' }));
    const first = openApp('/home', { as: TUNG, prices: 'none', override: bare });
    await home();
    expect(await screen.findByText(words.home.allDone)).toBeTruthy();
    first.unmount();
    openApp('/home', {
      prices: 'none',
      override: (spied, original) =>
        changeOrders(spied, original, (doc) => ({
          ...doc,
          record: (({ total: _t, payments: _p, ...rest }) => rest)(doc.record),
        })),
    });
    await home();
    expect(screen.queryByText(words.home.unpaid)).toBeNull();
  });

  it('home-pages#12: all delivered, the card says so with the cash to hand in; once the office closed the day, the close’s box takes its place', async () => {
    atWidth('phone');
    const delivered = notesOf((note) => ({ ...note, state: 'delivered' }));
    const first = openApp('/home', { as: TUNG, override: delivered });
    await home();
    expect(await screen.findByText(words.home.allDone)).toBeTruthy();
    expect(screen.getByText(words.home.toHandIn)).toBeTruthy();
    expect(screen.queryByText(words.myDeliveries.collectLabel)).toBeNull();
    first.unmount();
    openApp('/home', {
      as: TUNG,
      override: (spied, original) => {
        delivered(spied, original);
        const { id, name } = person(TUNG);
        closedAre([closeOf({ id, name }, { handedIn: 55 })])(spied);
      },
    });
    await home();
    expect(await screen.findByText(words.reconcile.closedTitle)).toBeTruthy();
    expect(screen.queryByText(words.home.allDone)).toBeNull();
    expect(screen.getByText(/^Cash remitted: .*55/)).toBeTruthy();
    expect(screen.queryByText(words.home.toHandIn)).toBeNull();
  });

  it('a driver sent only their own closed day (`partSent`) still reads it on their home', async () => {
    atWidth('phone');
    openApp('/home', {
      as: TUNG,
      override: (spied, original) => {
        changeRequests(spied, original, (request) => ({ ...request, state: 'delivered' }));
        const { id, name } = person(TUNG);
        const docs = [closeOf({ id: 'other', name: 'Other' }), closeOf({ id, name })].map(
          (record, n) => ({ v: `c${n}`, record }),
        );
        const sent = partSent(
          dayCopy('closed-days', DEMO_TODAY),
          { records: docs },
          { person: id },
        );
        spied.closedDaysCopy.mockResolvedValue({ changed: true, version: 'v1', data: sent });
      },
    });
    await home();
    expect(await screen.findByText(words.reconcile.closedTitle)).toBeTruthy();
  });

  it('home-pages#12b: a driver whose delivered notes hold no total is told they are all delivered, with no cash to hand in, and the close with no cash reads closed with none', async () => {
    atWidth('phone');
    const bare = notesOf(({ total: _total, ...note }) => ({ ...note, state: 'delivered' }));
    const first = openApp('/home', { as: TUNG, override: bare });
    await home();
    expect(await screen.findByText(words.home.allDone)).toBeTruthy();
    expect(screen.queryByText(words.home.toHandIn)).toBeNull();
    first.unmount();
    openApp('/home', {
      as: TUNG,
      override: (spied, original) => {
        bare(spied, original);
        const { id, name } = person(TUNG);
        closedAre([
          closeOf(
            { id, name },
            { toCollect: undefined, handedIn: undefined, difference: undefined },
          ),
        ])(spied);
      },
    });
    await home();
    expect(await screen.findByText(words.reconcile.closedTitle)).toBeTruthy();
    expect(screen.queryByText(words.home.toHandIn)).toBeNull();
  });

  it('home-pages#12c: the last waiting note delivered while the customers are held (the next one’s card read them): the home still says all delivered, never the error page', async () => {
    unhurried();
    onTestFinished(() => {
      vi.restoreAllMocks();
    });
    atWidth('phone');
    openApp('/home', {
      as: TUNG,
      override: asUser({
        permissions: {
          'deliveries.canDeliver': true,
          'customers.canView': true,
          'customers.canEdit': true,
        },
      }),
    });
    await home();
    await userEvent.click(await screen.findByRole('link', { name: words.home.openNote }));
    const picture = new File(['photo'], 'photo.png', { type: 'image/png' });
    await userEvent.upload(
      await screen.findByLabelText<HTMLInputElement>(words.myDeliveries.photoField),
      picture,
    );
    await userEvent.click(await screen.findByRole('button', { name: words.myDeliveries.send }));
    expect(
      await screen.findByText(new RegExp(words.orders.deliveredAt.split('{{')[0])),
    ).toBeTruthy();
    await userEvent.click(screen.getAllByRole('link', { name: words.nav.home })[0]);
    expect(await screen.findByText(words.home.noneWaiting)).toBeTruthy();
    expect(screen.queryByText(words.crash.title)).toBeNull();
  });

  it('home-pages#13: nothing today says so and offers the driver’s page', async () => {
    atWidth('phone');
    openApp('/home', { as: TUNG, override: (spied) => holdRequests(spied, []) });
    await home();
    expect(await screen.findByText(words.home.noNotes)).toBeTruthy();
    expect(screen.getAllByRole('link', { name: words.nav.myDeliveries }).length).toBeGreaterThan(1);
  });

  it('home-pages#14: an owner who carries notes reads them first on her own home, under no driver’s home', async () => {
    atWidth('phone');
    openApp('/home', {
      override: (spied, original) => {
        asUser({ person: 'OWNER-1' })(spied, original);
        changeRequests(spied, original, (note) => ({
          ...note,
          driver: { ...note.driver, id: 'OWNER-1' },
        }));
      },
    });
    await home();
    expect(await screen.findByRole('link', { name: words.home.openNote })).toBeTruthy();
    expect(screen.getByText(words.home.draft)).toBeTruthy();
  });
});
