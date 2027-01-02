import { addDays, type DeliveryRequest } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openApp, person } from '../../../tests/open';
import { drawApp } from '../../../tests/render';
import { type Api, ApiError } from '../../api';
import { App } from '../../App';
import type { KeyValue } from '../../copies';
import { DICTIONARIES } from '../../i18n';
import { loadPages } from '../../lazyPage';
import { sceneParts } from '../../scene';
import { turns } from '../../../tests/turn';
import { SLOW } from '../../../tests/wait';
import { atWidth } from '../../../tests/width';
import { unhurried } from '../../../tests/taps';

await loadPages();

const words = DICTIONARIES.en;
/** The data set's driver's day, today or later, with the most stops waiting. */
const [, STOPS] = [
  ...Map.groupBy(
    DEMO_DELIVERIES.filter((one) => one.state === 'waiting' && one.day >= DEMO_TODAY),
    (one) => `${one.driver.code}/${one.day}`,
  ),
].sort((a, b) => b[1].length - a[1].length)[0];
const DRIVER = person(STOPS[0].driver.code).id;
const DAY = STOPS[0].day;
const ADDRESS = `/deliveries/sort?driver=${DRIVER}&day=${DAY}`;

const memory = (): KeyValue => {
  const held = new Map<string, string>();
  return {
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, value) => Promise.resolve(held.set(key, value)),
    del: (key) => Promise.resolve(held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  };
};

/** A company with a shop's place and the driver's day already put in an order; `open` draws the sort page on the one
 * device and its store, so a second call is a reload. */
async function arranged({ save: saved = true } = {}) {
  const parts = sceneParts({ language: 'en' });
  const { api, device } = parts;
  const original: Api = { ...api };
  const held = await original.getConfig();
  await original.saveConfig(
    { ...held.config, shopPlace: { address: 'Shop', lat: 10, lng: 106 } },
    held.version,
  );
  const ids = STOPS.map((one) => one.id);
  if (saved) await original.orderRound(DAY, { driver: DRIVER, stops: ids, seen: null });
  let now: string = DEMO_TODAY;
  const stored = async () => {
    const copy = await original.roundsCopy('');
    if (!copy.changed) throw new Error('no version');
    return copy.data.records.find(({ record }) => record.id === DRIVER)!.record.days[0];
  };
  const copyStore = memory();
  const open = (address = ADDRESS, store: KeyValue = copyStore) =>
    drawApp(
      <App
        api={api}
        device={device}
        passkeys={parts.passkeys}
        build={parts.build}
        today={() => now}
        copyStore={store}
        test
      />,
      address,
    );
  /** Somebody else saves the same day: the last stop alone numbered, an order that is not the one drafted here. */
  const another = async () => {
    const { at } = await stored();
    await original.orderRound(DAY, { driver: DRIVER, stops: ids.slice(-1), seen: at });
  };
  /** The day the pages opened from now on are drawn on. */
  const turnTo = (day: string) => {
    now = day;
  };
  return { api, ids, stored, open, another, turnTo };
}

const downs = () => screen.findAllByRole('button', { name: /down/i }, SLOW);
const save = () => screen.getByRole('button', { name: words.parts.save });
const drawnIds = () =>
  [...document.querySelectorAll<HTMLElement>('[data-row]')].map((row) => row.dataset.row);
const turned = ([first, second, ...rest]: string[]) => [second, first, ...rest];

describe('the sort page over an order that stands', () => {
  it('saves a moved stop, says it, and draws the new order', async () => {
    const { ids, stored, open } = await arranged();
    open();
    await userEvent.click((await downs())[0]);
    await userEvent.click(save());

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect((await stored()).stops).toEqual(turned(ids));
    expect(drawnIds()).toEqual(turned(ids));
  });

  it('says after a reload that another saved the day, and "Save" then writes yours', async () => {
    const { ids, stored, open, another } = await arranged();
    const first = open();
    await userEvent.click((await downs())[0]);
    await another();
    first.unmount();
    open();

    expect(await screen.findByText(words.stops.changed)).toBeTruthy();
    expect(drawnIds()).toEqual(turned(ids));
    await userEvent.click(save());
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect((await stored()).stops).toEqual(turned(ids));
  });

  it('says it where a save is refused over the other’s, with no reload', async () => {
    const { api, stored, open, another } = await arranged();
    const call = vi.spyOn(api, 'orderRound');
    open();
    await userEvent.click((await downs())[0]);
    await another();
    const theirs = (await stored()).stops;
    await userEvent.click(save());

    expect(await screen.findByText(words.stops.changed)).toBeTruthy();
    expect(call).toHaveBeenCalledTimes(1);
    expect((await stored()).stops).toEqual(theirs);
  });
});

describe('a save still on its way while another day is chosen', () => {
  it('says what it met over the day it was for, and nothing over the other', async () => {
    // a test presses faster than a hand: a foot's second tap is held off
    unhurried();
    atWidth('phone');
    const { api, open, another } = await arranged();
    // a second day of the one driver, so that another can be chosen
    const later = addDays(DAY, 1);
    const read = api.deliveriesCopy.bind(api);
    vi.spyOn(api, 'deliveriesCopy').mockImplementation(async (day, version) => {
      const reply = await read(day, version);
      if (!reply.changed) return reply;
      const records = reply.data.records.flatMap((doc) =>
        doc.record.id === STOPS[0].id
          ? [doc, { ...doc, record: { ...doc.record, id: `${doc.record.id}-9`, day: later } }]
          : [doc],
      );
      return { ...reply, data: { ...reply.data, records } };
    });
    let send = () => {};
    const held = new Promise<void>((done) => {
      send = done;
    });
    const real = api.orderRound.bind(api);
    let answered: Promise<unknown> | undefined;
    open();
    await userEvent.click((await downs())[0]);
    await another();
    vi.spyOn(api, 'orderRound').mockImplementation((day, request) => {
      const done = held.then(() => real(day, request));
      answered = done;
      return done;
    });
    await userEvent.click(save());
    /** Chooses the day picked from the sheet; answers where the day chosen before stands in it. */
    const chooseDay = async (pick: (days: HTMLElement[]) => number) => {
      await userEvent.click(
        screen.getByRole('button', { name: new RegExp(`^${words.stops.chooseDay}: `) }),
      );
      const list = await screen.findByRole('radiogroup', { name: words.stops.chooseDay });
      const days = within(list).getAllByRole('radio');
      const on = (one: HTMLElement) => one.getAttribute('aria-checked') === 'true';
      const was = days.findIndex(on);
      await userEvent.click(days[pick(days)]);
      await waitFor(() =>
        expect(screen.queryByRole('radiogroup', { name: words.stops.chooseDay })).toBeNull(),
      );
      return was;
    };
    const saving = await chooseDay((days) =>
      days.findIndex((one) => one.getAttribute('aria-checked') !== 'true'),
    );
    send();
    await answered;
    await turns(20);
    expect(screen.queryByText(words.stops.changed)).toBeNull();

    await chooseDay(() => saving);
    expect(await screen.findByText(words.stops.changed)).toBeTruthy();
  });
});

describe('who may sort a day', () => {
  it.each(['deliveries.canView', 'deliveries.canArrange'] as const)(
    'is nobody who holds %s alone: the page is refused and no order is read or written',
    async (right) => {
      const drawn = openApp('/deliveries/sort', {
        override: (spied) =>
          spied.me.mockResolvedValue({
            user: {
              name: 'Xem',
              root: false,
              permissions: { 'orders.canView': true, [right]: true },
            },
          }),
      });

      expect(await screen.findByText(words.forbidden.title, {}, SLOW)).toBeTruthy();
      expect(screen.queryByRole('button', { name: words.parts.save })).toBeNull();
      expect(drawn.api.roundsCopy).not.toHaveBeenCalled();
      expect(drawn.api.orderRound).not.toHaveBeenCalled();
    },
  );
});

/** The rows laid out 100 px apart, 80 high, the page's foot at 700, and a window that scrolls: jsdom lays nothing out. */
function laidOut() {
  let scrolled = 0;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const at = [...document.querySelectorAll('[data-row]')].indexOf(this);
    const top = at >= 0 ? at * 100 - scrolled : this.matches('[data-testid="page-foot"]') ? 700 : 0;
    return { top, bottom: top + 80, height: 80 } as DOMRect;
  });
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => scrolled });
  window.scrollBy = ((_: number, by: number) => {
    scrolled = Math.max(0, scrolled + by);
  }) as typeof window.scrollBy;
}

const numberOfRow = (at: number) =>
  document.querySelectorAll<HTMLElement>('[data-row] [data-control="number"]')[at];
const transforms = () =>
  [...document.querySelectorAll<HTMLElement>('[data-row]')].map((row) => row.style.transform);
const finger = (clientY: number, pointerId = 1) => ({ pointerId, button: 0, clientX: 0, clientY });

describe('a stop dragged by its number', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(window, 'scrollY');
  });

  it('moves as it is dropped; put back by Escape, a cancelled touch or a lost one, and where it stood', async () => {
    const { ids, open } = await arranged();
    open();
    await downs();
    laidOut();
    const still = () => {
      expect(drawnIds()).toEqual(ids);
      expect(transforms().every((one) => one === '')).toBe(true);
      expect(save().hasAttribute('disabled')).toBe(true);
    };
    const lift = (to: number) => {
      fireEvent.pointerDown(numberOfRow(0), finger(40));
      fireEvent.pointerMove(numberOfRow(0), finger(to));
    };

    // a press that hardly moves is no drag, and the right button lifts nothing
    lift(43);
    fireEvent.pointerUp(numberOfRow(0), finger(43));
    fireEvent.pointerDown(numberOfRow(0), { ...finger(40), button: 2 });
    still();

    lift(150);
    expect(transforms()[0]).toBe('translateY(100px)');
    expect(transforms()[1]).toBe('translateY(-100px)');
    // a second finger changes nothing
    fireEvent.pointerDown(numberOfRow(1), finger(140, 2));
    fireEvent.pointerMove(numberOfRow(1), finger(400, 2));
    fireEvent.pointerUp(numberOfRow(1), finger(400, 2));
    fireEvent.pointerCancel(numberOfRow(1), finger(400, 2));
    fireEvent.lostPointerCapture(numberOfRow(1), finger(400, 2));
    expect(transforms()[0]).toBe('translateY(100px)');
    fireEvent.keyDown(window, { key: 'Escape' });
    still();

    lift(150);
    fireEvent.pointerCancel(numberOfRow(0), finger(150));
    still();
    lift(150);
    fireEvent.lostPointerCapture(numberOfRow(0), finger(150));
    still();
    lift(55);
    fireEvent.pointerUp(numberOfRow(0), finger(55));
    still();

    lift(150);
    fireEvent.pointerUp(numberOfRow(0), finger(150));
    expect(drawnIds()).toEqual(turned(ids));
    // the click the drag ends in opens no list of places; a keyboard's press does
    fireEvent.click(numberOfRow(1), { detail: 1 });
    expect(screen.queryByRole('radiogroup')).toBeNull();
    fireEvent.click(numberOfRow(1), { detail: 0 });
    expect(await screen.findByRole('radiogroup')).toBeTruthy();

    // and dragged up again it is the saved order, so nothing is left to save
    fireEvent.pointerDown(numberOfRow(1), finger(140));
    fireEvent.pointerMove(numberOfRow(1), finger(30));
    expect(transforms()[0]).toBe('translateY(100px)');
    fireEvent.pointerUp(numberOfRow(1), finger(30));
    still();
  });

  it('holds the row where the page has nowhere to scroll, and away from the ends; no other key drops it', async () => {
    const { open } = await arranged();
    open();
    await downs();
    laidOut();
    const frames = () =>
      new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

    fireEvent.pointerDown(numberOfRow(0), finger(40));
    fireEvent.pointerMove(numberOfRow(0), finger(10));
    await frames();
    fireEvent.pointerMove(numberOfRow(0), finger(300));
    await frames();
    fireEvent.keyDown(window, { key: 'a' });
    expect(window.scrollY).toBe(0);
    expect(transforms()[0]).not.toBe('');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(transforms()[0]).toBe('');
  });

  it('scrolls the page near an end of the screen, the row following', async () => {
    const { open } = await arranged();
    open();
    await downs();
    laidOut();

    fireEvent.pointerDown(numberOfRow(0), finger(40));
    fireEvent.pointerMove(numberOfRow(0), finger(690));
    await waitFor(() => expect(window.scrollY).toBeGreaterThan(100));
    const low = window.scrollY;
    fireEvent.pointerMove(numberOfRow(0), finger(10));
    await waitFor(() => expect(window.scrollY).toBeLessThan(low));
    fireEvent.keyDown(window, { key: 'Escape' });
  });

  it('scrolls both ways on a phone, which draws no bar at this page', async () => {
    atWidth('phone');
    const { open } = await arranged();
    open();
    await downs();
    laidOut();

    fireEvent.pointerDown(numberOfRow(0), finger(40));
    fireEvent.pointerMove(numberOfRow(0), finger(690));
    await waitFor(() => expect(window.scrollY).toBeGreaterThan(100));
    const low = window.scrollY;
    fireEvent.pointerMove(numberOfRow(0), finger(10));
    await waitFor(() => expect(window.scrollY).toBeLessThan(low));
    fireEvent.keyDown(window, { key: 'Escape' });
  });
});

describe('an order changed and not saved', () => {
  it('is drawn again after a reload, and "Hoàn tác" drops it', async () => {
    const { ids, open } = await arranged();
    const first = open();
    await userEvent.click((await downs())[0]);
    first.unmount();
    const second = open();

    await downs();
    expect(drawnIds()).toEqual(turned(ids));
    expect(save().hasAttribute('disabled')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: words.stops.undo }));
    // the draft was kept from before the reload, so "Undo" has no step of its own yet
    expect(drawnIds()).toEqual(ids);
    expect(save().hasAttribute('disabled')).toBe(true);
    second.unmount();
    open();
    await downs();
    expect(drawnIds()).toEqual(ids);
  });

  it('is also what “Arrange automatically” makes, stored only by “Save”', async () => {
    const { api, ids, stored, open } = await arranged();
    // each customer a pin, further from the shop the earlier it stands, so the shortest way is another order
    const read = api.deliveriesCopy.bind(api);
    vi.spyOn(api, 'deliveriesCopy').mockImplementation(async (day, version) => {
      const reply = await read(day, version);
      if (!reply.changed) return reply;
      const records = reply.data.records.map((doc) => {
        const { customer } = doc.record;
        const far = ids.length - ids.indexOf(doc.record.id);
        const extra = { ...customer.extra, lat: 10 + far / 100, lng: 106 };
        return { ...doc, record: { ...doc.record, customer: { ...customer, extra } } };
      });
      return { ...reply, data: { ...reply.data, records } };
    });
    open();
    await userEvent.click(await screen.findByRole('button', { name: words.stops.auto }));

    const made = drawnIds();
    expect(made).toEqual([...ids].reverse());
    expect((await stored()).stops).toEqual(ids);
    await userEvent.click(save());
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect((await stored()).stops).toEqual(made);
  });

  it('is said on the day’s list, whose line leads back to it', async () => {
    const { ids, open } = await arranged();
    open();
    await userEvent.click((await downs())[0]);
    await userEvent.click(
      within(screen.getByRole('main')).getByRole('link', { name: words.nav.deliveries }),
    );

    await userEvent.click(await screen.findByText(words.stops.unsavedList, {}, SLOW));
    await downs();
    expect(drawnIds()).toEqual(turned(ids));
  });

  it('takes back a step at every tap of "Hoàn tác" on a phone, however quick', async () => {
    atWidth('phone');
    const { ids, open } = await arranged();
    open();
    // two steps: the first stop down, and down again
    await userEvent.click((await downs())[0]);
    await userEvent.click((await downs())[0]);
    // both taps at one moment of their own clock
    vi.spyOn(Event.prototype, 'timeStamp', 'get').mockReturnValue(100_000);
    const undo = screen.getByRole('button', { name: words.stops.undo });

    await userEvent.click(undo);
    expect(drawnIds()).toEqual(turned(ids));
    await userEvent.click(undo);

    expect(drawnIds()).toEqual(ids);
  });

  it('is dropped by a move back, which "Hoàn tác" brings again', async () => {
    const { ids, open } = await arranged();
    open();
    await userEvent.click((await downs())[0]);
    await userEvent.click(screen.getAllByRole('button', { name: /up/i })[1]);
    expect(drawnIds()).toEqual(ids);
    expect(save().hasAttribute('disabled')).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: words.stops.undo }));
    expect(drawnIds()).toEqual(turned(ids));
    expect(save().hasAttribute('disabled')).toBe(false);
  });

  it('is left for the other’s order by "Xem bản mới", and says why a save failed', async () => {
    const { api, stored, open, another } = await arranged();
    const call = vi
      .spyOn(api, 'orderRound')
      .mockRejectedValueOnce(new ApiError(403, true, null, null))
      .mockRejectedValueOnce(new Error('down'));
    open();
    await userEvent.click((await downs())[0]);
    await userEvent.click(save());
    expect(await screen.findByText(words.stops.forbidden)).toBeTruthy();
    await userEvent.click(save());
    expect(await screen.findByText(words.stops.failed, { exact: false })).toBeTruthy();

    call.mockRestore();
    await another();
    const theirs = (await stored()).stops;
    await userEvent.click(save());
    await userEvent.click(await screen.findByRole('button', { name: words.person.conflictReload }));
    await waitFor(() => expect(screen.queryByText(words.stops.changed)).toBeNull());
    expect(drawnIds()[0]).toBe(theirs[0]);
    expect(save().hasAttribute('disabled')).toBe(true);
  });
});

describe('a stop’s place chosen from its number', () => {
  it.each(['wide', 'phone'] as const)('is taken at once, %s', async (width) => {
    atWidth(width);
    const { ids, open } = await arranged();
    open();
    await downs();

    await userEvent.click(numberOfRow(0));
    const places = await screen.findByRole('radiogroup');
    await userEvent.click(within(places).getAllByRole('radio')[1]);
    expect(drawnIds()).toEqual(turned(ids));
  });

  it('or left as it was where the phone’s sheet is closed', async () => {
    atWidth('phone');
    const { ids, open } = await arranged();
    open();
    await downs();

    await userEvent.click(numberOfRow(0));
    await screen.findByRole('radiogroup');
    await userEvent.click(screen.getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(screen.queryByRole('radiogroup')).toBeNull());
    expect(drawnIds()).toEqual(ids);
  });

  it.each(['wide', 'phone'] as const)(
    'and the driver and the day are chosen, then changed from their boxes, %s',
    async (width) => {
      atWidth(width);
      const { open } = await arranged();
      open('/deliveries/sort');

      const pick = async (group: string) => {
        const list = await screen.findByRole('radiogroup', { name: group });
        await userEvent.click(within(list).getAllByRole('radio')[0]);
      };
      for (const [title, group] of [
        [words.stops.chooseDriver, words.stops.chooseDriver],
        [words.stops.chooseDay, words.stops.chooseDay],
      ]) {
        const made = () => screen.queryByRole('button', { name: new RegExp(`^${title}: `) });
        await waitFor(
          () => expect(screen.queryByRole('radiogroup', { name: group }) ?? made()).toBeTruthy(),
          SLOW,
        );
        if (!made()) await pick(group);
        await waitFor(() => expect(made()).toBeTruthy());
        await userEvent.click(made()!);
        await pick(group);
      }
      await downs();
    },
  );
});

describe('a check that brings no answer', () => {
  it('keeps your order and the warning, and says the check failed', async () => {
    const { api, ids, open, another } = await arranged();
    open();
    await userEvent.click((await downs())[0]);
    await another();
    await userEvent.click(save());
    const reload = await screen.findByRole('button', { name: words.person.conflictReload });
    vi.spyOn(api, 'roundsCopy').mockRejectedValue(new Error('down'));
    await userEvent.click(reload);

    expect(await screen.findByText(words.common.copyFailed)).toBeTruthy();
    expect(screen.getByText(words.stops.changed)).toBeTruthy();
    expect(drawnIds()).toEqual(turned(ids));
    expect(save().hasAttribute('disabled')).toBe(false);
  });
});

describe('the sort page at its edges', () => {
  /** Every delivery read changed by `change`; `undefined` leaves it out. */
  const reading = (
    api: Api,
    change: (note: DeliveryRequest) => DeliveryRequest | DeliveryRequest[] | undefined,
  ) => {
    const read = api.deliveriesCopy.bind(api);
    return vi.spyOn(api, 'deliveriesCopy').mockImplementation(async (day, version) => {
      const reply = await read(day, version);
      if (!reply.changed) return reply;
      const records = reply.data.records.flatMap((doc) =>
        [change(doc.record) ?? []].flat().map((record) => ({ ...doc, record })),
      );
      return { ...reply, data: { ...reply.data, records } };
    });
  };
  /** Every stop with a pin, so the automatic order is offered. */
  const pinned = (note: DeliveryRequest) => ({
    ...note,
    customer: { ...note.customer, extra: { ...note.customer.extra, lat: 10.1, lng: 106 } },
  });

  it('sends a company with no shop’s place to the delivery notes', async () => {
    openApp('/deliveries/sort');

    expect(
      await screen.findByRole('heading', { level: 2, name: words.nav.deliveries }),
    ).toBeTruthy();
  });

  it('reads the orders again at “Thử lại” where they could not be read', async () => {
    const { api, open } = await arranged();
    vi.spyOn(api, 'roundsCopy').mockRejectedValueOnce(new Error('down'));
    open();

    await userEvent.click(await screen.findByRole('button', { name: words.common.retry }));
    expect(await downs()).toHaveLength(STOPS.length);
  });

  it('keeps a draft of a day nobody had arranged; the automatic order pressed twice is one step', async () => {
    const { api, ids, stored, open } = await arranged({ save: false });
    reading(api, pinned);
    open();
    await downs();
    const given = drawnIds() as string[];
    // the first stop moved down three times: each time the draft is made over the one before it
    for (const moved of [1, 2, 3]) {
      await userEvent.click((await downs())[0]);
      expect(drawnIds()).toEqual(moved % 2 ? turned(given) : given);
    }

    await userEvent.click(screen.getByRole('button', { name: words.stops.auto }));
    const made = drawnIds();
    await userEvent.click(screen.getByRole('button', { name: words.stops.auto }));
    await userEvent.click(screen.getByRole('button', { name: words.stops.undo }));
    expect(drawnIds()).not.toEqual(made);
    await userEvent.click(screen.getByRole('button', { name: words.stops.auto }));
    await userEvent.click(save());
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect((await stored()).stops).toHaveLength(ids.length);
  });

  it('holds no draft that another has since saved', async () => {
    const { api, ids, stored, open } = await arranged();
    const first = open();
    await userEvent.click((await downs())[0]);
    const { at } = await stored();
    await api.orderRound(DAY, { driver: DRIVER, stops: turned(ids), seen: at });
    first.unmount();
    open();

    await downs();
    expect(drawnIds()).toEqual(turned(ids));
    await waitFor(() => expect(save().hasAttribute('disabled')).toBe(true), SLOW);
    expect(screen.queryByText(words.stops.changed)).toBeNull();
  });

  it('drops the draft of a day gone by, and says where nobody is left waiting', async () => {
    const { ids, open, turnTo } = await arranged();
    const first = open();
    await userEvent.click((await downs())[0]);
    first.unmount();
    turnTo('2030-01-01');
    const later = open();
    expect(await screen.findByText(words.stops.nobody, {}, SLOW)).toBeTruthy();
    later.unmount();

    turnTo(DEMO_TODAY);
    open();
    await downs();
    expect(drawnIds()).toEqual(ids);
  });

  it.each([
    [1, words.stops.deliveredAheadOne],
    [2, words.stops.deliveredAhead],
  ])(
    'counts %i stops delivered ahead of the numbers, and says when an order made by itself was made',
    async (gone, said) => {
      const { api, ids, open } = await arranged();
      /** Stops of the same day delivered already, which the saved order holds first. */
      const ahead = Array.from({ length: gone }, (_, at) => `${ids[0]}-${at}`);
      const read = api.deliveriesCopy.bind(api);
      vi.spyOn(api, 'deliveriesCopy').mockImplementation(async (day, version) => {
        const reply = await read(day, version);
        if (!reply.changed) return reply;
        const records = reply.data.records.flatMap((doc) =>
          doc.record.id === ids[0]
            ? [
                doc,
                ...ahead.map((id) => ({
                  ...doc,
                  record: { ...doc.record, id, state: 'delivered' as const },
                })),
              ]
            : [doc],
        );
        return { ...reply, data: { ...reply.data, records } };
      });
      const rounds = api.roundsCopy.bind(api);
      vi.spyOn(api, 'roundsCopy').mockImplementation(async (version) => {
        const reply = await rounds(version);
        if (!reply.changed) return reply;
        const records = reply.data.records.map((doc) => {
          const days = doc.record.days.map((one) => ({
            ...one,
            stops: [...ahead, ...one.stops],
            hand: undefined,
          }));
          return { ...doc, record: { ...doc.record, days } };
        });
        return { ...reply, data: { ...reply.data, records } };
      });
      open();

      expect(await screen.findByText(said.replace('{{n}}', String(gone)), {}, SLOW)).toBeTruthy();
      expect(screen.getByText(new RegExp(words.stops.arrangedAt.split('{{')[0]))).toBeTruthy();
    },
  );

  it('offers no day of one note, and says so where no day has two', async () => {
    const { api, ids, open } = await arranged();
    // the day of the link down to one note, two days later of the same driver with two each
    reading(api, (note) => {
      if (note.id !== ids[0]) return ids.includes(note.id) ? undefined : note;
      return [0, 1, 1, 2, 2].map((later, at) => ({
        ...note,
        id: at ? `${note.id}-${at}` : note.id,
        day: addDays(DAY, later),
      }));
    });
    const first = open();
    const days = await screen.findByRole('radiogroup', { name: words.stops.chooseDay }, SLOW);
    expect(within(days).getAllByRole('radio')).toHaveLength(2);
    first.unmount();

    vi.restoreAllMocks();
    reading(api, (note) => (note.id === ids[0] ? note : undefined));
    open(ADDRESS, memory());
    expect(await screen.findByText(words.stops.nobody, {}, SLOW)).toBeTruthy();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByRole('button', { name: words.parts.save })).toBeNull();
  });

  it('drops a draft of a day down to one note, one nobody had arranged too', async () => {
    const { api, ids, open } = await arranged({ save: false });
    const first = open();
    await downs();
    const given = drawnIds() as string[];
    await userEvent.click((await downs())[0]);
    first.unmount();

    // a device that reads the days anew, where one note of the day is left waiting
    reading(api, (note) => (note.id === ids[0] ? note : undefined));
    const second = open(ADDRESS, memory());
    expect(await screen.findByText(words.stops.nobody, {}, SLOW)).toBeTruthy();
    second.unmount();

    vi.restoreAllMocks();
    open();
    await downs();
    expect(drawnIds()).toEqual(given);
  });

  it('offers each driver who has two on a day, and takes the day of the one picked', async () => {
    const { api, open } = await arranged();
    // the day's notes a second time, another driver's, a day later
    const other = { id: person('EMP-0004').id, code: 'EMP-0004', name: 'Other driver' };
    reading(api, (note) => {
      if (note.driver.id !== DRIVER) return undefined;
      return [note, { ...note, id: `${note.id}-2`, driver: other, day: addDays(note.day, 1) }];
    });
    open('/deliveries/sort');

    const drivers = await screen.findByRole('radiogroup', { name: words.stops.chooseDriver }, SLOW);
    await userEvent.click(within(drivers).getByRole('radio', { name: new RegExp(other.name) }));

    expect(await downs()).not.toHaveLength(0);
  });

  it('tells two stops of one customer apart, says one has no number yet, and moves nothing past an end or to its own place', async () => {
    const { api, ids, open } = await arranged({ save: false });
    await api.orderRound(DAY, { driver: DRIVER, stops: ids.slice(0, 1), seen: null });
    reading(api, (note) => {
      const one = pinned(note);
      return { ...one, customer: { ...one.customer, name: 'Lan' } };
    });
    open();

    expect(await screen.findByText(words.stops.notYet, {}, SLOW)).toBeTruthy();
    const up = screen.getByRole('button', {
      name: words.stops.up.replace('{{name}}', `Lan · ${STOPS[0].number}`),
    });
    await userEvent.click(up);
    await userEvent.click(numberOfRow(0));
    await userEvent.click(within(await screen.findByRole('radiogroup')).getAllByRole('radio')[0]);
    expect(drawnIds()).toEqual(ids);
    expect(save().hasAttribute('disabled')).toBe(true);
  });

  it('takes the one driver there is, asks which of their days, and leaves the driver where their sheet is closed', async () => {
    atWidth('phone');
    const { api, open } = await arranged();
    reading(api, (note) => {
      if (note.driver.id !== DRIVER) return undefined;
      // each of the day's notes twice, the second a day later: two days with two waiting or more
      return [note, { ...note, id: `${note.id}-2`, day: addDays(note.day, 1) }];
    });
    open('/deliveries/sort');

    const days = await screen.findByRole('radiogroup', { name: words.stops.chooseDay });
    expect(within(days).getAllByRole('radio').length).toBeGreaterThan(1);
    await userEvent.click(
      screen.getByRole('button', { name: new RegExp(`^${words.stops.chooseDriver}: `) }),
    );
    await screen.findByRole('radiogroup', { name: words.stops.chooseDriver });
    await userEvent.click(screen.getByRole('button', { name: words.parts.close }));
    await waitFor(() =>
      expect(screen.queryByRole('radiogroup', { name: words.stops.chooseDriver })).toBeNull(),
    );
    expect(screen.getByRole('radiogroup', { name: words.stops.chooseDay })).toBeTruthy();
  });
});
