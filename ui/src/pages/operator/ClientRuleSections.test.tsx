import { MAX_QUANTITY_PICKS } from '@credo/shared';
import { DEMO_CODE } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp } from '../../../tests/open';
import { SLOW } from '../../../tests/wait';
import { DICTIONARIES } from '../../i18n';
import type { Maps } from '../../page';

// no map is drawn here: the pin's window stays waiting for one, unless a test draws it
const drawMap = vi.hoisted(() => vi.fn<Maps['draw']>());
vi.mock('../../mapDraw', () => ({ draw: drawMap }));
// and no address is looked up: the real lookup asks OpenStreetMap over the network, and the pin's window waits for it
vi.mock('../../findPlace', () => ({ findPlace: () => Promise.resolve(null) }));

beforeEach(() => {
  drawMap.mockImplementation(() => new Promise(() => {}));
});

const words = DICTIONARIES.en;
const rule = words.quantityPicks.bad.replace('{{max}}', String(MAX_QUANTITY_PICKS));
const SHOP = { address: '12 Lê Lợi', lat: 10.77, lng: 106.7 };
const user = userEvent.setup({ delay: null });

/** A client's page of the kind, its settings holding the shop's place given, or none. */
const open = (kind: 'order' | 'delivery', shop?: typeof SHOP) =>
  openApp(`/operator/clients/${DEMO_CODE}/${kind}-setup`, {
    operator: true,
    override: (spied, original) => {
      spied.getClientSettings.mockImplementation(async (code) => {
        const doc = await original.getClientSettings(code);
        // once a save is made, what was stored is what is read
        if (spied.setClientSettings.mock.calls.length > 0) return doc;
        const config = { ...doc.config };
        delete config.shopPlace;
        if (shop) config.shopPlace = shop;
        return { ...doc, config };
      });
    },
  });

/** The section under a title, once its record is read. */
const section = async (title: string) =>
  within(
    (await screen.findByRole('heading', { level: 3, name: title })).closest<HTMLElement>(
      'section',
    )!,
  );
const picks = async () =>
  (await section(words.quantityPicks.title)).getByRole<HTMLInputElement>('textbox');
const box = async (title: string, name: string) =>
  (await section(title)).getByRole<HTMLInputElement>('checkbox', { name });
const owed = () => box(words.orderRules.title, words.orderRules.owedLate);
const speak = () => box(words.speakSetting.title, words.speakSetting.tick);
const driver = () => box(words.driverChange.setting, words.driverChange.tick);
const address = async () =>
  (await section(words.shop.title)).getByRole<HTMLInputElement>('textbox', {
    name: words.shop.box,
  });
const save = () => screen.getByRole('button', { name: words.settings.save });
const undo = () => screen.getByRole('button', { name: words.settings.undo });
const reloads = () => screen.queryAllByRole('button', { name: words.setup.conflictReload });

describe('a client’s rules of orders, saved by the operator in its root’s place', () => {
  it(
    'saves the ready numbers and a rule ticked into the client’s settings, every other one as it was',
    SLOW,
    async () => {
      const { api } = open('order');
      const before = (await api.getConfig()).config;
      await user.type(await picks(), '10, 20; 50');
      await user.click(await owed());

      await user.click(save());

      await waitFor(async () =>
        expect((await api.getConfig()).config).toEqual({
          ...before,
          quantityPicks: [10, 20, 50],
          owedLate: !before.owedLate,
        }),
      );
      expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    },
  );

  it(
    'sends nothing for numbers that are none, says so and keeps what was typed until undone',
    SLOW,
    async () => {
      const { api } = open('order');
      await user.type(await picks(), '10, ten');

      await user.click(save());

      expect(await screen.findByText(rule)).toBeTruthy();
      expect((await picks()).value).toBe('10, ten');
      expect(api.setClientSettings).not.toHaveBeenCalled();
      await user.click(undo());
      expect((await picks()).value).toBe('');
      expect(screen.queryByText(rule)).toBeNull();
    },
  );

  it(
    'says a save over newer settings in each section, and each reload reads again',
    SLOW,
    async () => {
      const { api } = open('order');
      await user.type(await picks(), '10');
      await user.click(await owed());
      api.setClientSettings.mockResolvedValue({
        kind: 'conflict',
        current: await api.getClientSettings(DEMO_CODE),
      });

      await user.click(save());

      await waitFor(() => expect(reloads()).toHaveLength(2));
      await user.click(reloads()[0]);
      await waitFor(() => expect(reloads()).toHaveLength(1));
      await user.click(reloads()[0]);
      await waitFor(() => expect(reloads()).toHaveLength(0));
    },
  );
});

describe('a client’s microphone on the message, in the console', () => {
  it(
    'is offered as soon as orders take a message, and saved into the client’s settings',
    SLOW,
    async () => {
      const { api } = open('order');
      await owed();
      expect(screen.queryByRole('checkbox', { name: words.orderRules.speakMessage })).toBeNull();
      await user.click(await box(words.orderRules.title, words.orderRules.orderByMessage));
      await user.click(save());

      await user.click(await box(words.speakSetting.title, words.orderRules.speakMessage));
      await user.click(save());

      await waitFor(async () =>
        expect((await api.getConfig()).config).toMatchObject({
          orderByMessage: true,
          speakMessage: true,
        }),
      );
    },
  );
});

describe('a client’s rules of delivery notes, saved by the operator in its root’s place', () => {
  it(
    'saves the ticks of speaking and of changing the driver, the others as they were',
    SLOW,
    async () => {
      const { api } = open('delivery');
      const before = (await api.getConfig()).config;
      await user.type(await address(), 'Kho');
      await user.click(undo());
      expect((await address()).value).toBe('');
      await user.click(await speak());
      await user.click(await driver());

      await user.click(save());

      await waitFor(async () =>
        expect((await api.getConfig()).config).toEqual({
          ...before,
          speakToType: !before.speakToType,
          changeDriver: !before.changeDriver,
        }),
      );
    },
  );

  it(
    'keeps the shop’s pin over a changed address, holds an emptied one beside it, and takes the place off once both are gone',
    SLOW,
    async () => {
      const { api } = open('delivery', SHOP);
      await user.type(await address(), ' B');
      expect(screen.getByText(words.pin.moved)).toBeTruthy();

      await user.click(save());

      await waitFor(() => expect(api.setClientSettings).toHaveBeenCalledTimes(1));
      expect(api.setClientSettings.mock.calls[0][1].config.shopPlace).toEqual({
        ...SHOP,
        address: `${SHOP.address} B`,
      });
      await user.clear(await address());
      await user.click(save());

      expect(await screen.findByText(words.pin.needsAddress)).toBeTruthy();
      expect(api.setClientSettings).toHaveBeenCalledTimes(1);
      await user.click(screen.getByRole('button', { name: words.pin.change }));
      await user.click(await screen.findByRole('button', { name: words.pin.remove }));
      await user.click(save());

      await waitFor(() => expect(api.setClientSettings).toHaveBeenCalledTimes(2));
      expect(api.setClientSettings.mock.calls[1][1].config).not.toHaveProperty('shopPlace');
    },
  );

  it('holds a shop’s address typed with no pin', SLOW, async () => {
    const { api } = open('delivery');
    await user.type(await address(), 'B');
    await user.click(save());

    expect(await screen.findByText(words.shop.needsPin)).toBeTruthy();
    expect(api.setClientSettings).not.toHaveBeenCalled();
    await user.click(undo());
    expect((await address()).value).toBe('');
  });

  it(
    'puts every section back when undone, and says a save over newer settings until reloaded',
    SLOW,
    async () => {
      const { api } = open('delivery', SHOP);
      const change = async () => {
        await user.click(await speak());
        await user.click(await driver());
        await user.type(await address(), ' B');
      };
      const was = [(await speak()).checked, (await driver()).checked, SHOP.address];
      const drawn = async () => [
        (await speak()).checked,
        (await driver()).checked,
        (await address()).value,
      ];

      await change();
      await user.click(undo());

      expect(await drawn()).toEqual(was);
      expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();

      await change();
      api.setClientSettings.mockResolvedValue({
        kind: 'conflict',
        current: await api.getClientSettings(DEMO_CODE),
      });
      await user.click(save());

      await waitFor(() => expect(reloads()).toHaveLength(3));
      for (const left of [2, 1, 0]) {
        await user.click(reloads()[0]);
        await waitFor(() => expect(reloads()).toHaveLength(left));
      }
    },
  );
});

describe('a client’s place from a delivery photo', () => {
  it('is drawn only where the client holds a shop’s place', SLOW, async () => {
    open('delivery');
    await screen.findByRole('checkbox', { name: words.driverChange.tick });
    expect(screen.queryByRole('checkbox', { name: words.photoPlace.tick })).toBeNull();
  });

  it('is drawn as soon as the shop’s place is saved beside it', SLOW, async () => {
    drawMap.mockImplementation((_box, _at, _zoom, moved) => {
      moved({ lat: SHOP.lat, lng: SHOP.lng }, 16);
      return Promise.resolve({ stop: () => {}, move: () => {} });
    });
    open('delivery');
    await user.type(await address(), SHOP.address);
    await user.click(screen.getByRole('button', { name: words.pin.press }));
    const done = await screen.findByRole<HTMLButtonElement>('button', { name: words.pin.done });
    await waitFor(() => expect(done.disabled).toBe(false), SLOW);
    await user.click(done);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('checkbox', { name: words.photoPlace.tick })).toBeNull();

    await user.click(save());

    expect(await box(words.photoPlace.setting, words.photoPlace.tick)).toBeTruthy();
  });

  it('saves its tick into the client’s settings beside one', SLOW, async () => {
    const { api } = open('delivery', SHOP);
    await user.click(await box(words.photoPlace.setting, words.photoPlace.tick));
    await user.click(save());

    await waitFor(() => expect(api.setClientSettings).toHaveBeenCalled());
    expect(api.setClientSettings.mock.calls[0][1].config).toMatchObject({ placeFromPhoto: true });
  });
});
