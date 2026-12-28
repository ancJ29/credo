import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { openApp, person } from '../../../tests/open';
import { drawApp } from '../../../tests/render';
import { type Api } from '../../api';
import { App } from '../../App';
import type { KeyValue } from '../../copies';
import { DICTIONARIES } from '../../i18n';
import { loadPages } from '../../lazyPage';
import { sceneParts } from '../../scene';
import { SLOW } from '../../../tests/wait';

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
  const open = () =>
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
      ADDRESS,
    );
  /** Somebody else saves the same day: the last stop alone numbered, an order that is not the one drafted here. */
  const another = async () => {
    const { at } = await stored();
    await original.orderRound(DAY, { driver: DRIVER, stops: ids.slice(-1), seen: at });
  };
  return { api, ids, stored, open, another };
}

// the page's first draw of the file is cold, past the default second when run alone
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
