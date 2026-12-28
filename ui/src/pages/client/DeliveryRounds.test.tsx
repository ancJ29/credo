import { addDays, type DeliveryRequest } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { changeRequests } from '../../../tests/deliveries';
import { openApp, person, type Spied } from '../../../tests/open';
import { SLOW } from '../../../tests/wait';
import { atWidth } from '../../../tests/width';
import { type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const TUNG = 'EMP-0005';
const driver = person(TUNG);
const theirs = DEMO_DELIVERIES.filter(
  (one) => one.day === DEMO_TODAY && one.driver.code === TUNG,
);

/** A company with a shop's place, the driver's notes of today all waiting, the third of them with no
 * pin and the others with one; `numbered` the ones the day's order holds. */
const round =
  (
    numbered: string[],
    change: (note: DeliveryRequest) => DeliveryRequest = (note) => note,
    day = DEMO_TODAY,
  ) =>
  (spied: Spied, original: Api) => {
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
      return change({
        ...note,
        state: 'waiting',
        customer: { ...note.customer, extra: { ...extra, ...pin } },
      });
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
                  day,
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

  it('parts a note’s number from the day it is for and from its mark', async () => {
    atWidth('phone');
    openApp('/my-deliveries', {
      as: TUNG,
      override: round(
        first,
        (note) => ({ ...note, day: addDays(DEMO_TODAY, 1) }),
        addDays(DEMO_TODAY, 1),
      ),
    });

    await screen.findAllByText(words.stops.noPlace, {}, SLOW);
    const unplaced = screen
      .getAllByTestId('driver-card')
      .find((card) => card.textContent.includes(theirs[2].number))!;
    expect(unplaced.textContent).toContain(`${theirs[2].number} ·`);
  });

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
