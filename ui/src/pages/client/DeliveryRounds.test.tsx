import { addDays } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { changeRequests, wholeLine } from '../../../tests/deliveries';
import { openApp, person, type Spied } from '../../../tests/open';
import { SLOW } from '../../../tests/wait';
import { atWidth } from '../../../tests/width';
import { type Api } from '../../api';
import { encodeState } from '../../addressState';
import type { DeviceStore } from '../../device';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const TUNG = 'EMP-0005';
const driver = person(TUNG);
const theirs = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY && one.driver.code === TUNG);

/** A company with a shop's place, the driver's notes of today all waiting, the third of them with no
 * pin and the others with one; `numbered` the ones the day's order holds. */
const round = (numbered: string[]) => (spied: Spied, original: Api) => {
  spied.getConfig.mockImplementation(async () => {
    const read = await original.getConfig();
    return {
      ...read,
      config: { ...read.config, shopPlace: { address: 'Shop', lat: 10, lng: 106 } },
    };
  });
  changeRequests(spied, original, (note) => {
    const at = theirs.findIndex((one) => one.id === note.id);
    if (at < 0) return note;
    const { lat: _lat, lng: _lng, ...extra } = note.customer.extra;
    const pin = at === 2 ? {} : { lat: 10.1, lng: 106.1 };
    return {
      ...note,
      state: 'waiting',
      customer: { ...note.customer, extra: { ...extra, ...pin } },
    };
  });
  spied.roundsCopy.mockResolvedValue({
    changed: true,
    version: 'r1',
    data: {
      records: [
        {
          v: '1',
          record: {
            id: driver.id,
            days: [
              {
                day: DEMO_TODAY,
                stops: numbered,
                by: { id: null, name: 'Root' },
                at: Date.parse(`${DEMO_TODAY}T01:00:00Z`),
              },
            ],
          },
        },
      ],
    },
  });
};
const first = [theirs[0].id];
const marked = async () => {
  await screen.findAllByText(words.stops.noPlace, { exact: false }, SLOW);
  await screen.findAllByText(words.stops.notYet, { exact: false }, SLOW);
};

describe('a round’s marks', () => {
  it.each([
    ['home', 'wide', first],
    ['home', 'phone', []],
    ['my-deliveries', 'phone', first],
    ['deliveries', 'wide', first],
  ] as const)(
    'says on %s at %s which stop has no point and which was given since the order was made',
    async (page, width, numbered) => {
      atWidth(width);
      openApp(`/${page}`, {
        ...(page === 'deliveries' ? {} : { as: TUNG }),
        override: round([...numbered]),
      });

      await marked();
    },
  );

  it('on the home says nothing is waiting, not that there was none, where today’s notes were stopped', async () => {
    openApp('/home', {
      as: TUNG,
      override: (spied, original) =>
        changeRequests(spied, original, (note) =>
          note.driver.code === TUNG ? { ...note, state: 'cancelled' } : note,
        ),
    });

    expect(await screen.findByText(words.home.noneWaiting, {}, SLOW)).toBeTruthy();
    expect(screen.queryByText(words.home.noNotes)).toBeNull();
  });
});

describe('the delivery notes’ list of a company with a round and slips', () => {
  it('on a tablet keeps the sort press beside the days, leads to the earliest order not saved, and prints a driver’s slips in the order driven', async () => {
    atWidth('rows');
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    HTMLImageElement.prototype.decode = () => Promise.resolve();
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { ready: Promise.resolve(), load: () => Promise.resolve([]) },
    });
    const later = addDays(DEMO_TODAY, 1);
    openApp('/deliveries', {
      override: (spied, original, device) => {
        round(first)(spied, original);
        const slips = spied.getConfig.getMockImplementation()!;
        spied.getConfig.mockImplementation(async () => {
          const read = await slips();
          return { ...read, config: { ...read.config, deliverySlip: { on: true } } };
        });
        // one driver of no department: their circle takes no colour
        const staff = original.staffCopy.bind(original);
        spied.staffCopy.mockImplementation(async (version) => {
          const read = await staff(version);
          if (!read.changed) return read;
          const people = read.data.people.map((doc) =>
            doc.employee.id === driver.id
              ? { ...doc, employee: { ...doc.employee, department: null } }
              : doc,
          );
          return { ...read, data: { ...read.data, people } };
        });
        const make = device.listKeep.bind(device);
        device.listKeep = (scope) => {
          const keep = make(scope);
          return {
            ...keep,
            read: (list) =>
              list === 'roundDrafts'
                ? { [`${driver.id}/${later}`]: {}, [`${driver.id}/${DEMO_TODAY}`]: {} }
                : keep.read(list),
          };
        };
      },
    });

    const card = await screen.findByRole('region', { name: driver.name }, SLOW);
    expect(screen.getByRole('link', { name: words.stops.sort })).toBeTruthy();
    // a card's one act is its own press
    const slips = words.slip.printMany.replace('{{count}}', String(theirs.length));
    await user.click(await within(card).findByRole('button', { name: slips }, SLOW));
    await waitFor(() => expect(print).toHaveBeenCalledOnce(), SLOW);
    expect(document.title).toBe(`${theirs[0].number} - ${theirs[theirs.length - 1].number}`);
    await user.keyboard('{Control}');

    await user.click(screen.getByText(words.stops.unsavedList));
    expect(await screen.findByRole('heading', { level: 2, name: words.stops.sort })).toBeTruthy();
    print.mockRestore();
  });
});

describe('the line of an order not saved', () => {
  it('counts no draft of a day read whole on which that driver has nothing waiting', async () => {
    openApp('/deliveries', {
      override: (spied, original, device) => {
        round(first)(spied, original);
        changeRequests(spied, original, (note) =>
          note.driver.code === TUNG ? { ...note, state: 'delivered' } : note,
        );
        const make = device.listKeep.bind(device);
        device.listKeep = (scope) => {
          const keep = make(scope);
          return {
            ...keep,
            read: (list) =>
              list === 'roundDrafts' ? { [`${driver.id}/${DEMO_TODAY}`]: {} } : keep.read(list),
          };
        };
      },
    });

    await screen.findByRole('link', { name: words.stops.sort }, SLOW);
    // said until the days are read whole, gone once they are
    await waitFor(() => expect(screen.queryByText(words.stops.unsavedList)).toBeNull(), SLOW);
    expect(screen.getByRole('region', { name: driver.name })).toBeTruthy();
  });
});

const elsewhere = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.driver.code !== TUNG,
)!;

/** A company with a shop's place whose only waiting notes are these; the kept orders not saved are `drafts`, which the
 * page's writes change. */
const only =
  (waiting: readonly { id: string }[], drafts: Record<string, unknown> = {}) =>
  (spied: Spied, original: Api, device: DeviceStore) => {
    round([])(spied, original);
    const ids = new Set(waiting.map(({ id }) => id));
    changeRequests(spied, original, (note) => ({
      ...note,
      state: ids.has(note.id) ? 'waiting' : 'delivered',
    }));
    const make = device.listKeep.bind(device);
    device.listKeep = (scope) => {
      const keep = make(scope);
      return {
        read: (list) => (list === 'roundDrafts' ? { ...drafts } : keep.read(list)),
        write: (list, state) => {
          if (list !== 'roundDrafts') return keep.write(list, state);
          for (const key of Object.keys(drafts)) if (!(key in state)) delete drafts[key];
        },
      };
    };
  };
const sortPress = () => screen.queryByRole('link', { name: words.stops.sort });

describe('the press that sorts', () => {
  const two = [...theirs.slice(0, 2), elsewhere];
  const asked = (day: string, driver = '') =>
    `/deliveries?day=${day}${driver && `&f=${encodeState({ r: driver })}`}`;

  it.each([
    ['nothing chosen', '/deliveries', true],
    ['the driver who has two', asked(DEMO_TODAY, driver.id), true],
    ['a driver who has one', asked(DEMO_TODAY, elsewhere.driver.id), false],
    ['a day on which nothing waits', asked(addDays(DEMO_TODAY, 1)), false],
    [
      'a day long gone, whose list reads none of today’s days',
      asked(addDays(DEMO_TODAY, -40)),
      false,
    ],
    [
      'a range that ends long ago, which leaves the days from today on',
      `/deliveries?day=${addDays(DEMO_TODAY, -45)}&to=${addDays(DEMO_TODAY, -40)}`,
      true,
    ],
  ])('under %s', async (_what, address, there) => {
    atWidth('wide');
    openApp(address, { override: only(two) });

    await wholeLine();
    await waitFor(() => expect(sortPress() !== null).toBe(there), SLOW);
  });

  it('is not drawn where no driver has two notes on one day', async () => {
    atWidth('wide');
    openApp('/deliveries', { override: only([theirs[0], elsewhere]) });

    await screen.findByRole('region', { name: driver.name }, SLOW);
    await wholeLine();
    expect(sortPress()).toBeNull();
  });
});

describe('an order not saved of a day down to one note', () => {
  const kept = () => ({
    [`${driver.id}/${DEMO_TODAY}`]: {},
    [`${elsewhere.driver.id}/${DEMO_TODAY}`]: {},
  });

  it('is dropped with its line once the days are read whole', async () => {
    const drafts = kept();
    openApp('/deliveries', { override: only([...theirs.slice(0, 2), elsewhere], drafts) });

    await screen.findByRole('link', { name: words.stops.sort }, SLOW);
    await waitFor(() => expect(Object.keys(drafts)).toEqual([`${driver.id}/${DEMO_TODAY}`]), SLOW);
    expect(screen.getByText(words.stops.unsavedList)).toBeTruthy();
  });

  it('is kept where a day could not be read', async () => {
    const drafts = kept();
    openApp('/deliveries', {
      override: (spied, original, device) => {
        only([theirs[0], elsewhere], drafts)(spied, original, device);
        const read = spied.deliveriesCopy.getMockImplementation()!;
        spied.deliveriesCopy.mockImplementation((day, version) =>
          day === addDays(DEMO_TODAY, -20) ? Promise.reject(new Error('down')) : read(day, version),
        );
      },
    });

    await screen.findByRole('region', { name: driver.name }, SLOW);
    expect(await screen.findByText(words.stops.unsavedList, {}, SLOW)).toBeTruthy();
    expect(Object.keys(drafts)).toHaveLength(2);
  });
});

describe('a round’s count of stops with no point', () => {
  it('leads to the first such note: it is brought into view and takes the focus', async () => {
    atWidth('wide');
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    openApp('/deliveries', { override: round(first) });
    await user.click(
      await screen.findByRole(
        'button',
        { name: words.stops.noPlaceCountOne.replace('{{n}}', '1') },
        SLOW,
      ),
    );
    const { id } = theirs[2];
    const row = document.querySelector(`[data-note="${id}"]`);
    expect(document.activeElement).toBe(row);
    expect(scroll.mock.contexts).toContain(row);
    scroll.mockRestore();
  });
});
