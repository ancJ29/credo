import type { Pin } from '@credo/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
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
  // a move the app makes is told as the person's is
  const move = vi.fn((to: { lat: number; lng: number }, zoom: number) => map.moved(to, zoom));
  const drawn = vi.fn<Maps['draw']>((_box, _at, _zoom, moved) => {
    map.moved = moved;
    return Promise.resolve({ stop: map.stop, move });
  });
  return { map, find, draw: drawn, move };
}

/** The line under an address, holding its pin as a form does inside its own form; `told` hears each pin set. */
function Line({
  on,
  told,
  first = ` ${ADDRESS} `,
  held,
  saved,
  tried,
  submitted,
}: {
  on: PinOn | undefined;
  told: (pin: Pin | undefined) => void;
  first?: string;
  held?: Pin | undefined;
  saved?: Pin | undefined;
  tried?: boolean | undefined;
  submitted?: (() => void) | undefined;
}) {
  const [address, setAddress] = useState(first);
  const [pin, setPin] = useState<Pin | undefined>(held);
  const [row, setRow] = useState(0);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submitted?.();
      }}
    >
      <input aria-label="address" value={address} onChange={(e) => setAddress(e.target.value)} />
      <PinPlace
        key={row}
        on={on}
        address={address}
        pin={pin}
        onPin={(next) => {
          told(next);
          setPin(next);
        }}
        onAddress={setAddress}
        saved={saved}
        tried={tried}
      />
      <button type="button" onClick={() => setPin(undefined)}>
        undo
      </button>
      <button type="button" onClick={() => setRow(row + 1)}>
        redraw
      </button>
    </form>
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
const addressBox = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'address' });
const searchBox = () => screen.getByRole<HTMLInputElement>('textbox', { name: words.pin.search });
/** The window opened and its map drawn. */
const drawnOpen = async (maps: ReturnType<typeof mapOf>) => {
  await open();
  await waitFor(() => expect(maps.draw).toHaveBeenCalled());
};
/** The person moves the map to a spot, standing close. */
const moveTo = (maps: ReturnType<typeof mapOf>, lat: number, lng: number) =>
  act(() => Promise.resolve(maps.map.moved({ lat, lng }, 16)));
const typed = async (text: string) => {
  await user.clear(searchBox());
  await user.click(searchBox());
  await user.paste(text);
};
const searchFor = async (text: string) => {
  await typed(text);
  await user.keyboard('{Enter}');
};
/** A lookup whose answer the test gives when it likes. */
function later<T>() {
  let give: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => (give = resolve));
  return { promise, give: (value: T) => act(() => Promise.resolve(give(value))) };
}
const STREET: Found = { point: { lat: 10.5, lng: 106.5 }, words: 'Mau Than', at: 'street' };
const DOOR: Found = { point: { lat: 10.7, lng: 106.7 }, words: 'Cai Rang', at: 'door' };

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

    // the place stands whatever the address says, and on a record not saved yet nothing is said of it
    await user.type(addressBox(), 'x');
    expect(screen.getByText(words.pin.pinned)).toBeTruthy();
    expect(screen.queryByText(words.pin.moved)).toBeNull();
    expect(screen.getByRole('link', { name: words.places.view }).getAttribute('href')).toContain(
      '10.123457',
    );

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
      () => new Promise((resolve) => (drawn = () => resolve({ stop, move: vi.fn() }))),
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

  it('is offered where there is a map, the address typed or not', () => {
    const { unmount } = draw(<Line on={undefined} told={() => {}} />);
    expect(screen.queryByRole('button', { name: words.pin.press })).toBeNull();
    unmount();
    draw(<Line on={{ maps: mapOf(null), near: SHOP }} told={() => {}} first="" />);
    expect(screen.getByRole('button', { name: words.pin.press })).toBeTruthy();
  });

  it('opens with no address at the shop with no lookup, and writes the map’s words for the place taken', async () => {
    const maps = mapOf(null);
    const lookUp = vi.fn<NonNullable<PinOn['words']>>(() => Promise.resolve('12 Cai Rang'));
    const told = vi.fn<(pin: Pin | undefined) => void>();
    draw(<Line on={{ maps, near: SHOP, words: lookUp }} told={told} first="" />);
    await drawnOpen(maps);
    expect(screen.getByText(words.pin.move)).toBeTruthy();
    // no box takes the focus as the window opens, so no keyboard opens on a phone
    expect(document.activeElement).not.toBe(searchBox());
    expect(maps.draw.mock.calls[0].slice(1, 3)).toEqual([SHOP, 15]);
    expect(done().disabled).toBe(true);
    await moveTo(maps, 10.111111, 105.222222);
    await user.click(done());
    await waitFor(() => expect(addressBox().value).toBe('12 Cai Rang'));
    expect(maps.find).not.toHaveBeenCalled();
    expect(lookUp).toHaveBeenCalledTimes(1);
    expect(lookUp.mock.calls[0][0]).toEqual({ lat: 10.111111, lng: 105.222222 });
    expect(told).toHaveBeenLastCalledWith({
      lat: 10.111111,
      lng: 105.222222,
      address: '10.11111, 105.22222',
    });

    // a text already typed is never touched
    await user.click(screen.getByRole('button', { name: words.pin.change }));
    await waitFor(() => expect(done().disabled).toBe(false));
    await user.click(done());
    await shut();
    expect(lookUp).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['no words for the point', () => Promise.resolve(null)],
    ['no lookup at all', undefined],
  ])('writes the two numbers where there are %s', async (_case, lookUp) => {
    const maps = mapOf(null);
    draw(<Line on={{ maps, words: lookUp }} told={() => {}} first="" />);
    await drawnOpen(maps);
    await moveTo(maps, 10.1234567, 105.7);
    await user.click(done());
    expect(addressBox().value).toBe('10.12346, 105.70000');
    await shut();
  });

  /** A line with a pin and no address, its lookups answered when the test likes. */
  const awaited = (first = '', held?: Pin) => {
    const maps = mapOf(null);
    const answers: ((words: string) => Promise<void>)[] = [];
    const lookUp = vi.fn<NonNullable<PinOn['words']>>(() => {
      const { promise, give } = later<string | null>();
      answers.push(give);
      return promise;
    });
    const told = vi.fn<(pin: Pin | undefined) => void>();
    const drawn = draw(<Line on={{ maps, words: lookUp }} told={told} first={first} held={held} />);
    const take = async (lat: number) => {
      await waitFor(() => expect(maps.draw).toHaveBeenCalled());
      await moveTo(maps, lat, 106);
      await user.click(done());
      await shut();
    };
    const choose = async (lat: number) => {
      await open();
      await take(lat);
    };
    const change = async (lat: number) => {
      await user.click(screen.getByRole('button', { name: words.pin.change }));
      await take(lat);
    };
    return { drawn, told, answers, choose, change, lookUp };
  };

  it('holds the numbers from the press itself, and takes the words over them as they come', async () => {
    const { choose, answers, told } = awaited();
    await choose(10);
    expect(addressBox().value).toBe('10.00000, 106.00000');
    expect(told).toHaveBeenLastCalledWith({ lat: 10, lng: 106, address: '10.00000, 106.00000' });
    await answers[0]('12 Cai Rang');
    expect(addressBox().value).toBe('12 Cai Rang');
  });

  it('keeps what was typed over the numbers before the words came', async () => {
    const { choose, answers } = awaited();
    await choose(10);
    await user.type(addressBox(), ' cổng sau');
    await answers[0]('late');
    expect(addressBox().value).toBe('10.00000, 106.00000 cổng sau');
  });

  it('takes no words for a place the pin has left, and writes the box anew for the next', async () => {
    const { choose, change, answers, told } = awaited();
    await choose(10);
    await change(11);
    expect(addressBox().value).toBe('11.00000, 106.00000');
    expect(told).toHaveBeenLastCalledWith({ lat: 11, lng: 106, address: '11.00000, 106.00000' });
    await answers[0]('late');
    expect(addressBox().value).toBe('11.00000, 106.00000');
    await answers[1]('9 Ninh Kieu');
    expect(addressBox().value).toBe('9 Ninh Kieu');
  });

  it('writes the map’s words it wrote anew too, for each other place', async () => {
    const { choose, change, answers, told } = awaited();
    await choose(10);
    await answers[0]('12 Cai Rang');
    await change(11);
    expect(addressBox().value).toBe('11.00000, 106.00000');
    expect(told).toHaveBeenLastCalledWith({ lat: 11, lng: 106, address: '11.00000, 106.00000' });
    await answers[1]('9 Ninh Kieu');
    await change(12);
    expect(addressBox().value).toBe('12.00000, 106.00000');
  });

  it('changes nothing and asks no lookup when the same place is chosen again', async () => {
    const { choose, change, answers, lookUp, told } = awaited();
    await choose(10);
    await answers[0]('12 Cai Rang');
    await change(10);
    expect(addressBox().value).toBe('12 Cai Rang');
    expect(told).toHaveBeenLastCalledWith({ lat: 10, lng: 106, address: '12 Cai Rang' });
    expect(lookUp).toHaveBeenCalledTimes(1);
  });

  it('never touches the text again once one letter was changed, though changed back', async () => {
    const { choose, change, answers, lookUp } = awaited();
    await choose(10);
    await answers[0]('12 Cai Rang');
    await user.type(addressBox(), ' ');
    await user.type(addressBox(), '{Backspace}');
    await change(11);
    expect(addressBox().value).toBe('12 Cai Rang');
    expect(lookUp).toHaveBeenCalledTimes(1);
  });

  it('takes no words over numbers that were changed and changed back', async () => {
    const { choose, answers } = awaited();
    await choose(10);
    await user.type(addressBox(), '1{Backspace}');
    await answers[0]('late');
    expect(addressBox().value).toBe('10.00000, 106.00000');
  });

  it('never takes text it did not write for its own, two numbers or not', async () => {
    const held = { lat: 10, lng: 106, address: '10.00000, 106.00000' };
    const { change, lookUp } = awaited(held.address, held);
    await change(11);
    expect(addressBox().value).toBe('10.00000, 106.00000');
    expect(lookUp).not.toHaveBeenCalled();
  });

  it('leaves the text as the pin is removed, and writes it anew for the next place', async () => {
    const { choose, answers } = awaited();
    await choose(10);
    await answers[0]('12 Cai Rang');
    await user.click(screen.getByRole('button', { name: words.pin.change }));
    await user.click(await screen.findByRole('button', { name: words.pin.remove }));
    await shut();
    expect(addressBox().value).toBe('12 Cai Rang');
    await choose(11);
    expect(addressBox().value).toBe('11.00000, 106.00000');
  });

  it('forgets what it wrote once the row is drawn anew', async () => {
    const { choose, change, answers, lookUp } = awaited();
    await choose(10);
    await answers[0]('12 Cai Rang');
    await user.click(screen.getByRole('button', { name: 'redraw' }));
    await change(11);
    expect(addressBox().value).toBe('12 Cai Rang');
    expect(lookUp).toHaveBeenCalledTimes(1);
  });

  it('takes no words once the pin is taken back, the numbers left as typed words are', async () => {
    const { choose, answers } = awaited();
    await choose(10);
    await user.click(screen.getByRole('button', { name: 'undo' }));
    await answers[0]('late');
    expect(addressBox().value).toBe('10.00000, 106.00000');
  });

  it('writes nothing once the line is taken away', async () => {
    const maps = mapOf(null);
    const answer = later<string | null>();
    const onAddress = vi.fn();
    const held = { ...SHOP, address: '' };
    const line = (address: string, pin: Pin) => (
      <PinPlace
        on={{ maps, words: () => answer.promise }}
        address={address}
        pin={pin}
        onPin={() => {}}
        onAddress={onAddress}
      />
    );
    const { rerender, unmount } = draw(line('', held));
    await user.click(screen.getByRole('button', { name: words.pin.change }));
    await waitFor(() => expect(done().disabled).toBe(false));
    await user.click(done());
    await shut();
    expect(onAddress).toHaveBeenCalledTimes(1);
    rerender(line(String(onAddress.mock.calls[0][0]), held));
    unmount();
    await answer.give('late');
    expect(onAddress).toHaveBeenCalledTimes(1);
  });

  it('says a pin left with no address, once tried', () => {
    const held = { ...SHOP, address: '' };
    draw(<Line on={{ maps: mapOf(null) }} told={() => {}} first="" held={held} tried />);
    expect(screen.getByText(words.pin.needsAddress)).toBeTruthy();
  });

  it('says beside a saved pin that it stays once the address is changed, and only there', async () => {
    const held = { ...SHOP, address: ADDRESS };
    const { unmount } = draw(
      <Line on={{ maps: mapOf(null) }} told={() => {}} first={ADDRESS} held={held} saved={held} />,
    );
    expect(screen.queryByText(words.pin.moved)).toBeNull();
    await user.type(addressBox(), 'x');
    expect(screen.getByText(words.pin.moved)).toBeTruthy();
    unmount();
    // a place chosen anew is not the saved one
    draw(
      <Line
        on={{ maps: mapOf(null) }}
        told={() => {}}
        first="elsewhere"
        held={{ lat: 11, lng: 107, address: 'elsewhere' }}
        saved={held}
      />,
    );
    expect(screen.queryByText(words.pin.moved)).toBeNull();
  });
});

describe('the search box over the map', () => {
  it('holds the address, searches at Enter or its press alone, moves the map there and sends no form', async () => {
    const maps = mapOf(STREET);
    const submitted = vi.fn();
    const told = vi.fn<(pin: Pin | undefined) => void>();
    draw(<Line on={{ maps, near: SHOP }} told={told} submitted={submitted} />);
    await drawnOpen(maps);
    expect(searchBox().value).toBe(ADDRESS);
    expect(maps.find).toHaveBeenCalledTimes(1);

    maps.find.mockResolvedValueOnce(DOOR);
    await typed('9 Cai Rang');
    // typing alone asks nothing
    expect(maps.find).toHaveBeenCalledTimes(1);
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Cai Rang')).toBeTruthy();
    expect(maps.find).toHaveBeenLastCalledWith('9 Cai Rang', SHOP, 'en');
    expect(maps.move).toHaveBeenLastCalledWith(DOOR.point, 16);
    expect(done().disabled).toBe(false);

    // the street alone: the map's own move there is not the person's
    await user.click(screen.getByRole('button', { name: words.pin.searchPress }));
    expect(await screen.findByText(words.pin.streetOnly)).toBeTruthy();
    expect(maps.move).toHaveBeenLastCalledWith(STREET.point, 15);
    expect(done().disabled).toBe(true);

    // nothing found: the map stays where it stands
    await moveTo(maps, 10.6, 106.6);
    maps.find.mockResolvedValueOnce(null);
    await searchFor('nowhere');
    expect(await screen.findByText(words.pin.notFound)).toBeTruthy();
    expect(maps.move).toHaveBeenCalledTimes(2);
    expect(done().disabled).toBe(true);

    // an area alone moves the map there
    maps.find.mockResolvedValueOnce({ point: { lat: 11, lng: 107 }, words: 'x', at: 'area' });
    await searchFor('a ward');
    expect(maps.move).toHaveBeenLastCalledWith({ lat: 11, lng: 107 }, 15);

    await user.clear(searchBox());
    await user.keyboard('{Enter}');
    // an Enter that ends a word being composed searches nothing
    await typed('half');
    fireEvent.keyDown(searchBox(), { key: 'Enter', isComposing: true });
    await user.keyboard('{ArrowLeft}');
    expect(maps.find).toHaveBeenCalledTimes(5);
    expect(submitted).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(told).not.toHaveBeenCalled();
  });

  it('reads a link or two numbers where they stand, and says a short link holds no place', async () => {
    const maps = mapOf(null);
    draw(<Line on={{ maps, near: SHOP }} told={() => {}} first="" />);
    await drawnOpen(maps);
    await searchFor('https://maps.app.goo.gl/abc');
    expect(await screen.findByText(words.pin.shortLink)).toBeTruthy();
    expect(maps.move).not.toHaveBeenCalled();
    expect(done().disabled).toBe(true);
    await searchFor('10.8668, 106.6798');
    expect(await screen.findByText(words.pin.found)).toBeTruthy();
    expect(maps.move).toHaveBeenLastCalledWith({ lat: 10.8668, lng: 106.6798 }, 16);
    expect(done().disabled).toBe(false);
    await searchFor('https://maps.google.com/?q=10.5,106.5');
    expect(maps.move).toHaveBeenLastCalledWith({ lat: 10.5, lng: 106.5 }, 16);
    // a short link after a place leaves it as it stood
    await searchFor('https://maps.app.goo.gl/abc');
    expect(await screen.findByText(words.pin.shortLink)).toBeTruthy();
    expect(done().disabled).toBe(false);
    expect(maps.find).not.toHaveBeenCalled();
  });

  it('drops an answer overtaken by another search, or that comes after the window is shut', async () => {
    const maps = mapOf(null);
    draw(<Line on={{ maps, near: SHOP }} told={() => {}} first="" />);
    await drawnOpen(maps);
    const first = later<Found | null>();
    maps.find.mockImplementationOnce(() => first.promise);
    maps.find.mockResolvedValueOnce(DOOR);
    await searchFor('one');
    await searchFor('two');
    expect(await screen.findByText('Cai Rang')).toBeTruthy();
    await first.give(STREET);
    expect(screen.queryByText(words.pin.streetOnly)).toBeNull();
    expect(maps.move).toHaveBeenCalledTimes(1);

    const last = later<Found | null>();
    maps.find.mockImplementationOnce(() => last.promise);
    await searchFor('three');
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    await shut();
    await last.give(STREET);
    expect(maps.move).toHaveBeenCalledTimes(1);
  });

  it('shows a search running until the last one answers, the place not to be taken meanwhile', async () => {
    const maps = mapOf(DOOR);
    lineOf(maps, SHOP);
    await drawnOpen(maps);
    await waitFor(() => expect(done().disabled).toBe(false));
    const press = () =>
      screen.getByRole<HTMLButtonElement>('button', { name: words.pin.searchPress });
    const busy = () => press().getAttribute('data-loading') === 'true';
    const first = later<Found | null>();
    const second = later<Found | null>();
    maps.find.mockImplementationOnce(() => first.promise);
    maps.find.mockImplementationOnce(() => second.promise);
    await searchFor('one');
    expect(busy()).toBe(true);
    expect(done().disabled).toBe(true);
    await searchFor('two');
    await first.give(STREET);
    expect(busy()).toBe(true);
    expect(done().disabled).toBe(true);
    await second.give(DOOR);
    expect(busy()).toBe(false);
    expect(done().disabled).toBe(false);
    // none found ends it too
    maps.find.mockResolvedValueOnce(null);
    await searchFor('none');
    expect(busy()).toBe(false);
  });

  it.each([
    ['phone', false],
    ['wide', true],
  ] as const)('at a %s width the box keeps the focus after a search: %s', async (width, kept) => {
    atWidth(width);
    const maps = mapOf(DOOR);
    lineOf(maps, SHOP);
    await drawnOpen(maps);
    await searchFor('one');
    expect(document.activeElement === searchBox()).toBe(kept);
    atWidth('wide');
  });

  it('keeps the address it opened on under the title, none where it opened on none', async () => {
    const maps = mapOf(DOOR);
    const { unmount } = lineOf(maps, SHOP);
    await open();
    const titled = () => screen.getByRole('dialog').querySelector('h2')!.textContent;
    expect(titled()).toBe(`${words.pin.title}${ADDRESS}`);
    unmount();
    draw(<Line on={{ maps: mapOf(null), near: SHOP }} told={() => {}} first="" />);
    await open();
    expect(titled()).toBe(words.pin.title);
  });

  it('waits for the map before it searches', async () => {
    const maps = mapOf(null);
    maps.draw.mockImplementationOnce(() => new Promise(() => {}));
    lineOf(maps, SHOP);
    await open();
    await screen.findByText(words.pin.notFound);
    await searchFor('one');
    expect(maps.find).toHaveBeenCalledTimes(1);
  });
});
