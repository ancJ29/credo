import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { DEMO_PRODUCTS } from '@credo/shared/demo';

const POINT = { lat: 10.5, lng: 106.5 };
// the map's own window is another test's matter: a press answers it
vi.mock('../../parts/PinWindow', () => ({
  PinWindow: ({ onDone }: { onDone: (point: { lat: number; lng: number }) => void }) => (
    <button type="button" onClick={() => onDone({ lat: 10.5, lng: 106.5 })}>
      pin-done
    </button>
  ),
}));

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

describe('a walk-in buyer’s address pinned on the map', () => {
  it('goes with the order as the point of that address', async () => {
    atWidth('wide');
    const drawn = openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      plain: true,
      override: (spied, original) => {
        spied.getConfig.mockImplementation(async () => {
          const read = await original.getConfig();
          return {
            ...read,
            config: { ...read.config, shopPlace: { address: 'Shop', lat: 10, lng: 106 } },
          };
        });
      },
    });
    await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }));
    await user.type(
      screen.getByRole('textbox', { name: new RegExp(`^${words.orders.walkInName}`) }),
      'Anh Ba',
    );
    await user.type(
      screen.getByRole('textbox', { name: words.lists.columns.address }),
      '12 Lê Lợi',
    );
    await user.click(await screen.findByRole('button', { name: words.pin.press }));
    await user.click(await screen.findByRole('button', { name: 'pin-done' }));
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.product }),
      named(DEMO_PRODUCTS[0].name),
    );
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0][0].walkIn).toEqual({
      name: 'Anh Ba',
      address: '12 Lê Lợi',
      ...POINT,
    });
  });

  it('writes the address where none is typed, keeps the point over another and waits while it is emptied', async () => {
    atWidth('wide');
    const drawn = openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      plain: true,
      placeWords: () => Promise.resolve('5 Trần Phú'),
      override: (spied, original) => {
        spied.getConfig.mockImplementation(async () => {
          const read = await original.getConfig();
          return {
            ...read,
            config: { ...read.config, shopPlace: { address: 'Shop', lat: 10, lng: 106 } },
          };
        });
      },
    });
    await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }));
    await user.type(
      screen.getByRole('textbox', { name: new RegExp(`^${words.orders.walkInName}`) }),
      'Anh Ba',
    );
    await user.click(await screen.findByRole('button', { name: words.pin.press }));
    await user.click(await screen.findByRole('button', { name: 'pin-done' }));
    const address = screen.getByRole<HTMLInputElement>('textbox', {
      name: words.lists.columns.address,
    });
    await waitFor(() => expect(address.value).toBe('5 Trần Phú'));
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.product }),
      named(DEMO_PRODUCTS[0].name),
    );
    const save = () =>
      screen.getByRole<HTMLButtonElement>('button', { name: words.orders.saveDraft });
    await user.clear(address);
    expect(screen.getByText(words.pin.needsAddress)).toBeTruthy();
    expect(save().disabled).toBe(true);
    await user.type(address, 'Chợ cũ');
    await user.click(save());
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0][0].walkIn).toEqual({
      name: 'Anh Ba',
      address: 'Chợ cũ',
      ...POINT,
    });
  });

  it('saves with the two numbers where it is pressed before the map’s words come', async () => {
    atWidth('wide');
    let answer: (words: string) => void = () => {};
    const drawn = openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      plain: true,
      placeWords: () => new Promise((resolve) => (answer = resolve)),
      override: (spied, original) => {
        spied.getConfig.mockImplementation(async () => {
          const read = await original.getConfig();
          return {
            ...read,
            config: { ...read.config, shopPlace: { address: 'Shop', lat: 10, lng: 106 } },
          };
        });
      },
    });
    await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }));
    await user.type(
      screen.getByRole('textbox', { name: new RegExp(`^${words.orders.walkInName}`) }),
      'Anh Ba',
    );
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.product }),
      named(DEMO_PRODUCTS[0].name),
    );
    await user.click(await screen.findByRole('button', { name: words.pin.press }));
    await user.click(await screen.findByRole('button', { name: 'pin-done' }));
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    answer('5 Trần Phú');
    expect(drawn.api.createOrder.mock.calls[0][0].walkIn).toEqual({
      name: 'Anh Ba',
      address: '10.50000, 106.50000',
      ...POINT,
    });
  });

  it('is set by a map link that holds its place, and goes with the order', async () => {
    atWidth('wide');
    const drawn = openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      plain: true,
      override: (spied, original) => {
        spied.getConfig.mockImplementation(async () => {
          const read = await original.getConfig();
          return {
            ...read,
            config: { ...read.config, shopPlace: { address: 'Shop', lat: 10, lng: 106 } },
          };
        });
      },
    });
    await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }));
    await user.type(
      screen.getByRole('textbox', { name: new RegExp(`^${words.orders.walkInName}`) }),
      'Anh Ba',
    );
    await user.type(
      screen.getByRole('textbox', { name: words.lists.columns.address }),
      '12 Lê Lợi',
    );
    await user.click(screen.getByRole('button', { name: words.places.addLink }));
    await user.type(screen.getByRole('textbox', { name: words.places.link }), '10.5, 106.5');
    await user.tab();
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.product }),
      named(DEMO_PRODUCTS[0].name),
    );
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    const { mapUrl, ...walkIn } = drawn.api.createOrder.mock.calls[0][0].walkIn!;
    expect(mapUrl).toContain('10.5');
    expect(walkIn).toEqual({ name: 'Anh Ba', address: '12 Lê Lợi', ...POINT });
  });
});
