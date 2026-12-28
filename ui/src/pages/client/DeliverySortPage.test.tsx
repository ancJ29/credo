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
import { SLOW } from '../../../tests/wait';
import { atWidth } from '../../../tests/width';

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
async function arranged() {
  const parts = sceneParts({ language: 'en' });
  const { api, device } = parts;
  const original: Api = { ...api };
  const held = await original.getConfig();
  await original.saveConfig(
    { ...held.config, shopPlace: { address: 'Shop', lat: 10, lng: 106 } },
    held.version,
  );
  const ids = STOPS.map((one) => one.id);
  await original.orderRound(DAY, { driver: DRIVER, stops: ids, seen: null });
  const stored = async () => {
    const copy = await original.roundsCopy('');
    if (!copy.changed) throw new Error('no version');
    return copy.data.records.find(({ record }) => record.id === DRIVER)!.record.days[0];
  };
  const copyStore = memory();
  const open = (address = ADDRESS) =>
    drawApp(
      <App
        api={api}
        device={device}
        passkeys={parts.passkeys}
        build={parts.build}
        today={parts.today}
        copyStore={copyStore}
        test
      />,
      address,
    );
  /** Somebody else saves the same day: the last stop alone numbered, an order that is not the one drafted here. */
  const another = async () => {
    const { at } = await stored();
    await original.orderRound(DAY, { driver: DRIVER, stops: ids.slice(-1), seen: at });
  };
  return { api, ids, stored, open, another };
}

const downs = () => screen.findAllByRole('button', { name: /down/i });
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
