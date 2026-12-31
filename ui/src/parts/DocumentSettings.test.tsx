import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../tests/open';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { SLOW } from '../../tests/wait';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const ORDERS = '/settings/orders';
const DELIVERIES = '/settings/deliveries';

const save = () => screen.getByRole('button', { name: words.settings.save });
const prefix = () =>
  screen.getByRole<HTMLInputElement>('textbox', { name: words.setup.numberingPrefix });
const digits = () =>
  screen.getByRole<HTMLInputElement>('textbox', { name: words.setup.numberingDigits });
const example = (code: RegExp) => screen.getByText(code);
/** The page, once its setup is read and the loader gone. */
async function ready(name: string) {
  await screen.findByRole('heading', { level: 2, name });
  await waitFor(() => expect(screen.queryByLabelText(words.common.loading)).toBeNull());
  await screen.findByRole('textbox', { name: words.setup.numberingPrefix });
}

/** A fault of one box is said under that box, as the box's own description. */
const saidAt = async (box: () => HTMLElement, word: string) => {
  const line = await screen.findByText(word);
  expect(box().getAttribute('aria-describedby')?.split(' ')).toContain(line.id);
};

describe('Settings › Orders and Settings › Delivery requests', () => {
  it(
    'draws the boxes with the first code of today under them, the example moving as they are typed, and saves the prefix and the digits for the next codes',
    SLOW,
    async () => {
      const { api } = openApp(ORDERS);
      await ready(words.settings.group.orders.name);
      expect(
        screen.getByRole('heading', { level: 3, name: words.documents.ordersTitle }),
      ).toBeTruthy();
      expect(prefix().value).toBe('DH-');
      expect(digits().value).toBe('3');
      expect(example(/^First code today: DH-\d{6}-001$/)).toBeTruthy();
      expect(screen.queryByTestId('save-bar')).toBeNull();

      await user.clear(prefix());
      await user.type(prefix(), 'so-');
      await user.clear(digits());
      await user.type(digits(), '4');
      expect(example(/^First code today: SO-\d{6}-0001$/)).toBeTruthy();
      // the bar counts no sections: it says there are changes
      expect(
        within(screen.getByTestId('save-bar')).getByText(words.settings.dirtyAny),
      ).toBeTruthy();
      await user.click(save());

      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      expect(api.saveDocumentSetup).toHaveBeenCalledOnce();
      expect(api.saveDocumentSetup.mock.calls[0]?.[0]).toBe('orders');
      expect((await api.getDocumentSetup('orders')).setup).toEqual({
        numbering: { prefix: 'SO-', digits: 4 },
      });
      // the other kind keeps its own
      expect((await api.getDocumentSetup('deliveries')).setup.numbering).toEqual({
        prefix: 'GH-',
        digits: 3,
      });
      expect(screen.queryByTestId('save-bar')).toBeNull();
    },
  );

  it(
    'the delivery requests’ page starts at GH- and says a prefix the orders have at its box, keeping what was typed; another prefix saves',
    SLOW,
    async () => {
      const { api } = openApp(DELIVERIES);
      await ready(words.settings.group.deliveries.name);
      expect(prefix().value).toBe('GH-');
      expect(
        screen.getByRole('heading', { level: 3, name: words.documents.deliveriesTitle }),
      ).toBeTruthy();

      await user.clear(prefix());
      await user.type(prefix(), 'dh-');
      await user.click(save());

      const taken = words.documents.prefixTaken.replace(
        '{{other}}',
        words.settings.group.orders.name,
      );
      expect(await screen.findByText(taken)).toBeTruthy();
      expect(prefix().value).toBe('dh-');
      expect(screen.queryByText(words.setup.saveFailed)).toBeNull();
      expect(screen.queryByText(words.settings.savedMark)).toBeNull();

      // typing another prefix takes the refusal away, and it saves
      await user.clear(prefix());
      await user.type(prefix(), 'GV-');
      expect(screen.queryByText(taken)).toBeNull();
      await user.click(save());
      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      expect((await api.getDocumentSetup('deliveries')).setup.numbering.prefix).toBe('GV-');
    },
  );

  it(
    'sends nothing for digits that are not a numbering, and says so; Undo takes what was typed back',
    SLOW,
    async () => {
      const { api } = openApp(ORDERS);
      await ready(words.settings.group.orders.name);

      await user.clear(digits());
      await user.type(digits(), '0');
      expect(screen.queryByText(/^First code today/)).toBeNull();
      await user.click(save());
      await saidAt(digits, words.setup.digitsBad);
      expect(api.saveDocumentSetup).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: words.settings.undo }));
      expect(digits().value).toBe('3');
      expect(screen.queryByTestId('save-bar')).toBeNull();
    },
  );

  it(
    'on a phone the delivery requests’ codes fold, the line the first code of today, while the orders’ one section stays open',
    SLOW,
    async () => {
      atWidth('phone');
      openApp(DELIVERIES);
      const fold = await screen.findByRole('button', {
        name: words.documents.deliveriesTitle,
      });
      expect(fold.getAttribute('aria-expanded')).toBe('false');
      expect(fold.textContent).toMatch(/GH-\d{6}-001/);

      await user.click(fold);
      await screen.findByRole('textbox', { name: words.setup.numberingDigits });
      await user.clear(digits());
      await user.type(digits(), '0');
      await user.click(fold);
      expect(fold.textContent).toBe(words.documents.deliveriesTitle);
    },
  );

  it(
    'a save over a newer one is refused and what was typed is kept; Refresh reads the setup again',
    SLOW,
    async () => {
      const { api } = openApp(ORDERS, { cue: 'saveDocumentSetup:409' });
      await ready(words.settings.group.orders.name);
      await user.clear(prefix());
      await user.type(prefix(), 'SO-');

      await user.click(save());

      expect((await screen.findByRole('alert')).textContent).toContain(words.setup.conflict);
      await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
      await waitFor(() => expect(prefix().value).toBe('DH-'));
      expect(api.getDocumentSetup).toHaveBeenCalledTimes(2);
    },
  );

  it('a save refused 403 says it failed, and keeps what was typed', SLOW, async () => {
    openApp(DELIVERIES, { cue: 'saveDocumentSetup:403' });
    await ready(words.settings.group.deliveries.name);
    await user.clear(prefix());
    await user.type(prefix(), 'GV-');
    await user.click(save());
    expect((await screen.findByRole('alert')).textContent).toContain(words.setup.saveFailed);
    expect(prefix().value).toBe('GV-');
  });

  it(
    'is drawn for the root alone: a person who is not the root is told it is forbidden',
    SLOW,
    async () => {
      openApp(ORDERS, { as: 'EMP-0001' });
      expect(await screen.findByRole('heading', { name: words.forbidden.title })).toBeTruthy();
      expect(screen.queryByRole('textbox', { name: words.setup.numberingPrefix })).toBeNull();
    },
  );
});

describe('Settings › Delivery requests, the place from a delivery photo', () => {
  const tick = () => screen.queryByRole('checkbox', { name: words.photoPlace.tick });

  it('is not drawn while the company has no shop’s place', SLOW, async () => {
    openApp(DELIVERIES);
    await ready(words.settings.group.deliveries.name);
    await screen.findByRole('checkbox', { name: words.driverChange.tick });

    expect(tick()).toBeNull();
    expect(screen.queryByRole('heading', { name: words.photoPlace.setting })).toBeNull();
  });

  it('is drawn beside a shop’s place and saves its tick', SLOW, async () => {
    const { api } = openApp(DELIVERIES, {
      override: (spied, original) =>
        spied.getConfig.mockImplementation(async () => {
          const read = await original.getConfig();
          const shopPlace = { address: 'Shop', lat: 10, lng: 106 };
          return { ...read, config: { shopPlace, ...read.config } };
        }),
    });
    await ready(words.settings.group.deliveries.name);

    await user.click(await screen.findByRole('checkbox', { name: words.photoPlace.tick }));
    await user.click(save());

    await waitFor(() => expect(api.saveConfig).toHaveBeenCalledOnce());
    expect(api.saveConfig.mock.calls[0]?.[0]).toMatchObject({ placeFromPhoto: true });
  });
});
