import type { Pin } from '@credo/shared';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import type { Maps } from '../page';
import { type PinOn, pinOf } from '../pin';
import type { Found } from '../placeHits';
import { PinPlace } from './PinPlace';
import { PinWindow } from './PinWindow';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const SHOP = { lat: 10.03, lng: 105.78 };
const ADDRESS = '88 Mau Than';
type Moved = Parameters<Maps['draw']>[3];

/** A stand-in map: what the lookup finds, and the hand that moves the drawn map. */
function mapOf(found: Found | null) {
  const map = { moved: (() => {}) as Moved, stop: vi.fn() };
  const find = vi.fn<Maps['find']>(() => Promise.resolve(found));
  const drawn = vi.fn<Maps['draw']>((_box, _at, _zoom, moved) => {
    map.moved = moved;
    return Promise.resolve({ stop: map.stop });
  });
  return { map, find, draw: drawn };
}

/** The line under an address, holding its pin as a form does; `told` hears each pin set. */
function Line({ on, told }: { on: PinOn | undefined; told: (pin: Pin | undefined) => void }) {
  const [address, setAddress] = useState(` ${ADDRESS} `);
  const [pin, setPin] = useState<Pin>();
  return (
    <>
      <input aria-label="address" value={address} onChange={(e) => setAddress(e.target.value)} />
      <PinPlace
        on={on}
        address={address}
        pin={pin}
        onPin={(next) => {
          told(next);
          setPin(next);
        }}
      />
    </>
  );
}

const lineOf = (maps: Maps, ...[near]: [PinOn['near']?]) => {
  const told = vi.fn<(pin: Pin | undefined) => void>();
  const drawn = draw(<Line on={{ maps, near }} told={told} />);
  return { ...drawn, told };
};
const open = () => user.click(screen.getByRole('button', { name: words.pin.press }));
const done = () => screen.getByRole<HTMLButtonElement>('button', { name: words.pin.done });
const shut = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

describe('an address pinned on the map', () => {
  it('saves the found door as it stands, for that address alone, and can be taken off again', async () => {
    const maps = mapOf({
      point: { lat: 10.1234567, lng: 105.7654321 },
      words: 'Ninh Kieu',
      at: 'door',
    });
    const { told } = lineOf(maps, SHOP);
    await open();
    expect(await screen.findByText(words.pin.found)).toBeTruthy();
    expect(screen.getByText('Ninh Kieu')).toBeTruthy();
    await waitFor(() => expect(done().disabled).toBe(false));
    await user.click(done());
    await shut();
    expect(told).toHaveBeenLastCalledWith({ lat: 10.123457, lng: 105.765432, address: ADDRESS });

    // another address is not pinned; the old text typed back finds its point again
    const box = screen.getByRole('textbox', { name: 'address' });
    await user.type(box, 'x');
    expect(screen.queryByText(words.pin.pinned)).toBeNull();
    await user.type(box, '{Backspace}');
    expect(screen.getByText(words.pin.pinned)).toBeTruthy();

    // a pinned address opens on its pin, with no lookup again
    await user.click(screen.getByRole('button', { name: words.pin.change }));
    await user.click(await screen.findByRole('button', { name: words.pin.remove }));
    await shut();
    expect(maps.find).toHaveBeenCalledTimes(1);
    expect(told).toHaveBeenLastCalledWith(undefined);
    expect(screen.getByRole('button', { name: words.pin.press })).toBeTruthy();
  });

  it('a street alone saves no point until the person has moved the map and stands close', async () => {
    const maps = mapOf({ point: { lat: 10, lng: 106 }, words: 'Mau Than', at: 'street' });
    const { told } = lineOf(maps, SHOP);
    await open();
    expect(await screen.findByText(words.pin.streetOnly)).toBeTruthy();
    await waitFor(() => expect(maps.draw).toHaveBeenCalled());
    await act(() => Promise.resolve(maps.map.moved({ lat: 10, lng: 106 }, 16)));
    expect(done().disabled).toBe(true);
    await act(() => Promise.resolve(maps.map.moved({ lat: 10.001, lng: 106 }, 12)));
    expect(done().disabled).toBe(true);
    await act(() => Promise.resolve(maps.map.moved({ lat: 10.001, lng: 106.002 }, 16)));
    await user.click(done());
    expect(told).toHaveBeenLastCalledWith({ lat: 10.001, lng: 106.002, address: ADDRESS });
  });

  it.each([
    ['nothing found', null, SHOP, SHOP, 15],
    [
      'only its area found',
      { point: { lat: 11, lng: 107 }, words: 'Can Tho', at: 'area' as const },
      SHOP,
      { lat: 11, lng: 107 },
      15,
    ],
    ['nothing to go by', null, undefined, { lat: 16, lng: 106 }, 5],
  ])('%s: says so, with no words of a place', async (_case, found, near, start, zoom) => {
    const maps = mapOf(found);
    lineOf(maps, near);
    await open();
    expect(await screen.findByText(words.pin.notFound)).toBeTruthy();
    await waitFor(() => expect(maps.draw).toHaveBeenCalled());
    expect(maps.draw.mock.calls[0].slice(1, 3)).toEqual([start, zoom]);
    expect(screen.queryByText('Can Tho')).toBeNull();
    expect(done().disabled).toBe(true);
  });

  it('a map that cannot be drawn says so, offers another try and keeps the address', async () => {
    const maps = mapOf(null);
    maps.draw.mockRejectedValueOnce(new Error('no WebGL'));
    const { told } = lineOf(maps, SHOP);
    await open();
    expect(await screen.findByText(words.pin.noMap)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.common.retry }));
    expect(await screen.findByText(words.pin.notFound)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    await shut();
    expect(maps.map.stop).toHaveBeenCalled();
    expect(told).not.toHaveBeenCalled();
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'address' }).value).toContain(
      ADDRESS,
    );
  });

  it('a window shut before the lookup or the map answers draws nothing and takes the late map down', async () => {
    const maps = mapOf(null);
    let found: (place: Found | null) => void = () => {};
    maps.find.mockImplementationOnce(() => new Promise((resolve) => (found = resolve)));
    lineOf(maps, SHOP);
    await open();
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    await shut();
    await act(() => Promise.resolve(found(null)));
    expect(maps.draw).not.toHaveBeenCalled();

    const stop = vi.fn();
    let drawn: () => void = () => {};
    maps.draw.mockImplementationOnce(
      () => new Promise((resolve) => (drawn = () => resolve({ stop }))),
    );
    await open();
    await waitFor(() => expect(maps.draw).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    await shut();
    await act(() => Promise.resolve(drawn()));
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('a lookup that fails after the window is shut is said nowhere', async () => {
    const maps = mapOf(null);
    let fail: (why: Error) => void = () => {};
    maps.find.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)));
    lineOf(maps, SHOP);
    await open();
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    await shut();
    await act(() => Promise.resolve(fail(new Error('offline'))));
    expect(screen.queryByText(words.pin.noMap)).toBeNull();
  });

  it('a point that cannot be taken off again offers no removal', () => {
    draw(
      <PinWindow
        on={{ maps: mapOf(null), near: SHOP }}
        address={ADDRESS}
        pin={SHOP}
        onDone={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByRole('button', { name: words.pin.remove })).toBeNull();
    expect(screen.getByRole('button', { name: words.parts.cancel })).toBeTruthy();
  });

  it('a held point is a pin only beside the address it was confirmed for', () => {
    expect(pinOf({ ...SHOP, address: ADDRESS })).toEqual({ ...SHOP, address: ADDRESS });
    expect(pinOf(SHOP)).toBeUndefined();
  });

  it('is offered only where there is a map and an address', () => {
    draw(<Line on={undefined} told={() => {}} />);
    expect(screen.queryByRole('button', { name: words.pin.press })).toBeNull();
  });
});
