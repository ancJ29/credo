import type { DeliveryRequest, FlowConfig, OrderHistoryReply } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { holdRequests } from '../../../tests/deliveries';
import { draw } from '../../../tests/render';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { dayOf, minuteOf } from '../../day';
import { CancelPress } from '../../parts/DeliveryNote';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const LAN = 'EMP-0001';
const today = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY);
const waiting = today.find((one) => one.state === 'waiting' && one.driver.code === 'EMP-0006')!;
const cancelled = today.find((one) => one.state === 'cancelled')!;
const delivered = today.find((one) => one.state === 'delivered')!;
const at = (request: { id: string }) => `/deliveries/${request.id}`;
const heading = (number: string) =>
  screen.findByRole('heading', {
    level: 2,
    name: words.orders.requestTitle.replace('{{number}}', number),
  });
const statusBox = () => document.querySelector<HTMLElement>('[data-part="status-box"]')!;
/** A reason a cancel was given. */
const REASON = 'Customer away';
/** A number written with its hyphens non-breaking, as the box writes it. */
const whole = (text: string) => text.replaceAll('-', '\u2011');
const money = (amount: number) =>
  words.orders.money.replace('{{amount}}', new Intl.NumberFormat('en').format(amount));

beforeEach(hideByWidthNow);

describe('the status box of a cancelled delivery note', () => {
  const again = words.orders.cancelAgain.replace('{{number}}', cancelled.order.number);
  const WHEN = '2026-11-04T09:30:00+07:00';
  const when = Date.parse(WHEN);
  const act = (by: string | null, more: { at?: string; byClose?: true } = {}) => ({
    id: 'c1',
    action: 'delivery.cancel' as const,
    delivery: cancelled.id,
    at: WHEN,
    by,
    ...more,
  });
  const reading =
    (lines: OrderHistoryReply['lines']) =>
    (spied: Spied): void => {
      holdRequests(spied, [cancelled]);
      spied.orderHistory.mockResolvedValue({ lines });
    };

  it('says who cancelled it and when, read from the order’s history: the day’s close, the driver, the office, or the admin; a time that is no time says the way on alone', async () => {
    const cases: {
      by: string | null;
      more?: { at?: string; byClose?: true; byDriver?: true };
      says: string;
    }[] = [
      {
        by: 'Cô Mai',
        more: { byClose: true },
        says: words.orders.cancelByClose.replace('{{day}}', dayOf(when, 'en')),
      },
      {
        by: cancelled.driver.name,
        more: { byDriver: true },
        says: words.orders.cancelByDriver
          .replace('{{name}}', cancelled.driver.name)
          .replace('{{time}}', minuteOf(when, 'en')),
      },
      {
        by: 'Cô Mai',
        says: words.orders.cancelByOffice
          .replace('{{name}}', 'Cô Mai')
          .replace('{{time}}', minuteOf(when, 'en')),
      },
      {
        by: null,
        says: words.orders.cancelByOffice
          .replace('{{name}}', words.history.owner)
          .replace('{{time}}', minuteOf(when, 'en')),
      },
    ];
    for (const one of cases) {
      const drawn = openApp(at(cancelled), {
        as: LAN,
        override: reading([act(one.by, one.more)]),
      });
      await heading(cancelled.number);
      await waitFor(() => expect(statusBox().textContent).toContain(whole(`${one.says} ${again}`)));
      drawn.unmount();
    }

    const garbled = openApp(at(cancelled), {
      as: LAN,
      override: reading([act('Cô Mai', { at: 'not a time' })]),
    });
    await heading(cancelled.number);
    await waitFor(() => expect(statusBox().textContent).toContain(whole(again)));
    expect(statusBox().textContent).not.toContain('Cô Mai');
    garbled.unmount();
  });

  const other = (action: OrderHistoryReply['lines'][number]['action'], id: string) => ({
    id,
    action,
    at: WHEN,
    by: 'Cô Mai',
  });
  const byOffice = words.orders.cancelByOffice
    .replace('{{name}}', 'Cô Mai')
    .replace('{{time}}', minuteOf(when, 'en'));

  it('names this note’s own cancel among those of every delivery the order had, and says the order can go again only where nothing after it gave, delivered or cancelled it', async () => {
    const later = { ...act('Chú Ba'), id: 'c2', delivery: demoId(999) };
    // the newest first: another delivery's cancel stands over this one's
    const given = openApp(at(cancelled), {
      as: LAN,
      override: reading([later, other('order.send', 's1'), act('Cô Mai')]),
    });
    await heading(cancelled.number);
    await waitFor(() => expect(statusBox().textContent).toContain(whole(byOffice)));
    expect(statusBox().textContent).not.toContain(whole(again));
    expect(statusBox().textContent).not.toContain('Chú Ba');
    given.unmount();

    const gone = openApp(at(cancelled), {
      as: LAN,
      override: reading([other('order.cancel', 'o1'), act('Cô Mai'), other('order.confirm', 's0')]),
    });
    await heading(cancelled.number);
    await waitFor(() => expect(statusBox().textContent).toContain(whole(byOffice)));
    expect(statusBox().textContent).not.toContain(whole(again));
    gone.unmount();

    // a line of a back end that does not say which delivery names nobody, and promises nothing
    const { delivery: _which, ...unnamed } = act('Cô Mai');
    const drawn = openApp(at(cancelled), {
      as: LAN,
      override: (spied) => {
        holdRequests(spied, [{ ...cancelled, cancelReason: REASON }]);
        spied.orderHistory.mockResolvedValue({ lines: [unnamed] });
      },
    });
    await heading(cancelled.number);
    await waitFor(() => expect(drawn.api.orderHistory).toHaveBeenCalled());
    await waitFor(() => expect(statusBox()).toBeTruthy());
    expect(statusBox().textContent).not.toContain('Cô Mai');
    expect(statusBox().textContent).not.toContain(whole(again));
  });

  /** The cancelled note with this reason, read by someone who may see deliveries and no order. */
  const unread = (cancelReason: string | undefined) =>
    openApp(at(cancelled), {
      as: LAN,
      override: (spied, original) => {
        holdRequests(spied, [{ ...cancelled, cancelReason }]);
        spied.me.mockImplementation(async () => {
          const read = await original.me();
          return {
            user: {
              ...read.user,
              permissions: { ...read.user.permissions, 'orders.canView': false },
            },
          };
        });
      },
    });

  it('a person who may not read orders is asked nothing and reads the reason alone', async () => {
    const drawn = unread(REASON);
    await heading(cancelled.number);
    await waitFor(() => expect(statusBox()).toBeTruthy());
    expect(statusBox().textContent).toContain(REASON);
    expect(drawn.api.orderHistory).not.toHaveBeenCalled();
    expect(statusBox().textContent).not.toContain(whole(again));
  });

  it('draws no box where there is no reason and nobody to name: the badge says it', async () => {
    unread(undefined);
    await heading(cancelled.number);
    expect(screen.getByText(words.orders.state.cancelled)).toBeTruthy();
    expect(statusBox()).toBeNull();
  });
});

describe('a note that waits, and one that was delivered', () => {
  const line = () =>
    words.orders.deliveredAt
      .replace('{{time}}', minuteOf(delivered.deliveredAt!, 'en'))
      .replace('{{day}}', dayOf(delivered.deliveredAt!, 'en'));

  it('have no box: the badge says where each stands, and its line when it was delivered', async () => {
    const open = openApp(at(waiting), { as: LAN });
    await heading(waiting.number);
    expect(statusBox()).toBeNull();
    open.unmount();

    openApp(at(delivered), { as: LAN });
    await heading(delivered.number);
    expect(screen.getByText(line())).toBeTruthy();
    expect(statusBox()).toBeNull();
  });

  it('a delivered note with no time kept says no time', async () => {
    const bare: DeliveryRequest = { ...delivered };
    delete bare.deliveredAt;
    openApp(at(delivered), { as: LAN, override: (spied) => holdRequests(spied, [bare]) });
    await heading(delivered.number);
    expect(screen.queryByText(line())).toBeNull();
  });
});

describe('the box of a note at a status the company gave no colour and no icon', () => {
  it('draws the state’s own colour and icon in its place', async () => {
    const flow: FlowConfig = {
      kinds: {
        order: { statuses: [], moves: [] },
        request: {
          statuses: [{ key: 'dropped', stage: 'cancelled', word: { vi: 'Bỏ', en: 'Dropped' } }],
          moves: [],
        },
      },
      rules: [],
    };
    openApp(at(cancelled), {
      as: LAN,
      override: (spied, original) => {
        holdRequests(spied, [{ ...cancelled, status: 'dropped', cancelReason: REASON }]);
        spied.listFieldsCopy.mockImplementation(async (version) => {
          const read = await original.listFieldsCopy(version);
          return read.changed ? { ...read, data: { ...read.data, flow } } : read;
        });
      },
    });
    await heading(cancelled.number);

    await waitFor(() => expect(statusBox().querySelector('svg')).not.toBeNull());
  });
});

describe('the cancel press of a note', () => {
  it('is drawn in the danger colour where it is given none, and presses', async () => {
    const press = vi.fn();
    draw(<CancelPress words="Hủy" colour={undefined} onPress={press} />);

    await userEvent.click(screen.getByRole('button', { name: 'Hủy' }));

    expect(press).toHaveBeenCalledTimes(1);
  });
});

describe('a waiting delivery note’s parts', () => {
  const hold = (change: Partial<DeliveryRequest> & { urgent?: true }) => (spied: Spied) => {
    const { urgent, ...rest } = change;
    holdRequests(spied, [
      {
        ...waiting,
        ...rest,
        order: urgent === undefined ? waiting.order : { ...waiting.order, urgent },
      },
    ]);
  };

  it('marks an urgent order’s note “Gấp” beside its day', async () => {
    openApp(at(waiting), { as: LAN, override: hold({ urgent: true }) });
    await heading(waiting.number);

    expect(screen.getByText(words.orders.urgent)).toBeTruthy();
  });

  it('says no order’s note, which is read on the order', async () => {
    openApp(at(waiting), { as: LAN, override: hold({ note: 'Gọi trước khi giao' }) });
    await heading(waiting.number);

    expect(screen.queryByText('Gọi trước khi giao')).toBeNull();
    expect(screen.queryByText(words.orders.note)).toBeNull();
  });

  it('writes each line as quantity and unit alone, no price and no amount, for someone who sees no prices', async () => {
    atWidth('wide');
    openApp(at(waiting), {
      as: LAN,
      override: (spied) => {
        hold({})(spied);
        spied.me.mockResolvedValue({
          user: {
            name: 'Xem',
            root: false,
            permissions: { 'deliveries.canView': true, 'orders.canView': true },
          },
        });
      },
    });
    await heading(waiting.number);
    await userEvent.click(screen.getByRole('tab', { name: words.orders.lines }));

    // the table's columns: the good, its unit and its quantity, and none of money
    const count = (value: number) => new Intl.NumberFormat('en').format(value);
    const cells = within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent));
    expect(cells).toEqual(
      waiting.lines.map((line) => [
        `${line.code} · ${line.name}`,
        line.unit,
        count(line.quantity),
      ]),
    );
  });
});

describe('the “⋯” menu of a delivery note on a phone', () => {
  it('calls the driver’s number and copies the note’s number', async () => {
    const user = userEvent.setup();
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    const copy = vi.spyOn(navigator.clipboard, 'writeText');
    atWidth('phone');
    openApp(at(waiting), { as: LAN });
    await heading(waiting.number);

    await user.click(screen.getByRole('button', { name: words.orders.requestActs }));
    await user.click(
      await within(await screen.findByRole('dialog')).findByRole('button', {
        name: words.orders.menuCall,
      }),
    );
    expect(assign).toHaveBeenCalledWith(expect.stringMatching(/^tel:/));

    await user.click(screen.getByRole('button', { name: words.orders.requestActs }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: words.orders.menuCopy,
      }),
    );
    expect(copy).toHaveBeenCalledWith(waiting.number);
    vi.unstubAllGlobals();
  });
});

describe('cancelling a note for someone who may not open orders', () => {
  it('says it is cancelled and offers no way to the order', async () => {
    const drawn = openApp(at(waiting), {
      as: LAN,
      override: (spied) =>
        spied.me.mockResolvedValue({
          user: {
            name: 'Huỷ',
            root: false,
            permissions: { 'deliveries.canView': true, 'deliveries.canDelete': true },
          },
        }),
    });
    await heading(waiting.number);

    await userEvent.click(await screen.findByRole('button', { name: words.orders.cancelRequest }));
    await userEvent.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    await userEvent.click(screen.getByRole('button', { name: words.orders.cancelNoteConfirm }));

    expect(await screen.findByText(words.orders.state.cancelled)).toBeTruthy();
    expect(drawn.api.cancelDelivery).toHaveBeenCalledTimes(1);
    // the order's number is words to them, never a link
    expect(screen.queryByRole('link', { name: waiting.order.number })).toBeNull();
  });
});
