import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import type { Pin } from '@credo/shared';
import type { Maps } from '../page';
import { MapBox, mapUrlTyped } from './MapBox';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });

function Boxed({
  first = '',
  tried = false,
  label,
}: {
  first?: string;
  tried?: boolean;
  label?: string;
}) {
  const [value, setValue] = useState(first);
  return (
    <MapBox
      value={value}
      onChange={setValue}
      tried={tried}
      {...(label === undefined ? {} : { shown: { label, placeholder: '' } })}
    />
  );
}

describe('the box a map link is pasted in', () => {
  it('is a button until a link is there, and the press gives a box with the focus', async () => {
    draw(<Boxed />);

    expect(screen.queryByRole('textbox')).toBeNull();
    const add = screen.getByRole('button', { name: words.places.addLink });
    // the plus is the button's icon, not a typed "+"
    expect(add.querySelector('svg')).not.toBeNull();
    expect(add.textContent).toBe(words.places.addLink);
    expect(words.places.addLink.startsWith('+')).toBe(false);
    await user.click(add);

    const box = screen.getByRole('textbox', { name: words.places.link });
    await vi.waitFor(() => expect(document.activeElement).toBe(box));
    await user.type(box, 'abc');
    expect((box as HTMLInputElement).value).toBe('abc');
  });

  it('is a box at once where a link is there, named by the label it is given, and says a bad link only after a save was tried', () => {
    const drawn = draw(<Boxed first="nope" label="Link of the second" />);
    expect(screen.getByRole('textbox', { name: 'Link of the second' })).toBeTruthy();
    expect(screen.queryByText(words.places.invalid)).toBeNull();
    drawn.rerender(<Boxed first="nope" label="Link of the second" tried />);
    expect(screen.getByText(words.places.invalid)).toBeTruthy();
  });

  it('says nothing of a good link or of none, once a save was tried', () => {
    draw(<Boxed first="https://maps.app.goo.gl/x" tried />);
    expect(screen.queryByText(words.places.invalid)).toBeNull();
  });
});

function Pinning({
  pins = true,
  saved = '',
  label,
}: {
  pins?: boolean;
  saved?: string;
  /** The box always drawn, as the give's. */
  label?: string;
}) {
  const [value, setValue] = useState(saved);
  const [address, setAddress] = useState('');
  const [pin, setPin] = useState<Pin>();
  return (
    <>
      <input aria-label="address" value={address} onChange={(e) => setAddress(e.target.value)} />
      {/* the map's window puts the pin elsewhere */}
      <button type="button" onClick={() => setPin({ lat: 1, lng: 2, address })}>
        move
      </button>
      <MapBox
        value={value}
        onChange={setValue}
        tried={false}
        {...(label === undefined ? {} : { shown: { label, placeholder: '' } })}
        pins={{
          on: pins ? { maps: {} as Maps } : undefined,
          address,
          pin,
          onPin: setPin,
        }}
      />
      <output>{pin ? `${pin.lat},${pin.lng} ${pin.address}` : ''}</output>
    </>
  );
}

const LINK = 'https://maps.google.com/?q=10.8668,106.6798';
const link = async () => {
  await user.click(screen.getByRole('button', { name: words.places.addLink }));
  return screen.getByRole<HTMLInputElement>('textbox', { name: words.places.link });
};
const pinned = () => screen.getByRole('status').textContent;

describe('the pin a link gives', () => {
  it('waits for the address, follows it, and goes with its link', async () => {
    draw(<Pinning />);
    const box = await link();
    await user.click(box);
    await user.paste(LINK);
    expect(pinned()).toBe('');
    await user.type(screen.getByRole('textbox', { name: 'address' }), '1 Main');
    // taken once, as the address begins: what is typed after moves no pin
    expect(pinned()).toBe('10.8668,106.6798 1');
    await user.clear(box);
    await vi.waitFor(() => expect(pinned()).toBe(''));
  });

  it('stays where the person moved it, though its link goes', async () => {
    draw(<Pinning />);
    const box = await link();
    await user.type(screen.getByRole('textbox', { name: 'address' }), 'A');
    await user.click(box);
    await user.paste(LINK);
    await user.click(screen.getByRole('button', { name: 'move' }));
    await user.clear(box);
    expect(pinned()).toBe('1,2 A');
  });

  it('moves no place chosen on the map after it', async () => {
    draw(<Pinning />);
    const box = await link();
    await user.click(box);
    await user.paste(LINK);
    // the map's window puts the pin while the address is still empty
    await user.click(screen.getByRole('button', { name: 'move' }));
    await user.type(screen.getByRole('textbox', { name: 'address' }), 'A');
    expect(pinned()).toBe('1,2 ');
  });

  it('is not offered beside a place already pinned', async () => {
    draw(<Pinning />);
    await user.click(screen.getByRole('button', { name: 'move' }));
    expect(screen.queryByRole('button', { name: words.places.addLink })).toBeNull();
  });

  it('leaves out an empty box always drawn beside a pin, and keeps one that holds a link or is written in', async () => {
    const box = () => screen.queryByRole('textbox', { name: 'Give link' });
    const move = () => user.click(screen.getByRole('button', { name: 'move' }));
    const empty = draw(<Pinning label="Give link" />);
    expect(box()).not.toBeNull();
    await move();
    expect(box()).toBeNull();
    empty.unmount();
    const held = draw(<Pinning label="Give link" saved={LINK} />);
    await move();
    expect(box()).not.toBeNull();
    await user.clear(box()!);
    expect(box()).not.toBeNull();
    held.unmount();
    // a company that pins nothing keeps the box
    draw(<Pinning label="Give link" pins={false} />);
    await move();
    expect(box()).not.toBeNull();
  });

  it('is made of two numbers pasted, or typed and left', async () => {
    draw(<Pinning />);
    const box = await link();
    await user.type(screen.getByRole('textbox', { name: 'address' }), 'A');
    await user.click(box);
    await user.paste('10.8668, 106.6798');
    expect(box.value).toBe(LINK);
    await user.clear(box);
    await user.type(box, '10.5, 106.5');
    expect(box.value).toBe('10.5, 106.5');
    await user.tab();
    expect(box.value).toBe('https://maps.google.com/?q=10.5,106.5');
    expect(pinned()).toBe('10.5,106.5 A');
  });

  it('is none where the company pins nothing, and none from a link saved before', async () => {
    draw(<Pinning pins={false} />);
    await user.type(screen.getByRole('textbox', { name: 'address' }), 'A');
    await user.click(await link());
    await user.paste(LINK);
    expect(pinned()).toBe('');
  });

  it('is none from a link saved before', async () => {
    draw(<Pinning saved={LINK} />);
    await user.type(screen.getByRole('textbox', { name: 'address' }), 'A');
    expect(pinned()).toBe('');
  });
});

describe('a map link typed', () => {
  it('is fit to save when empty or a Google Maps link, trimmed', () => {
    expect(mapUrlTyped('')).toBe(true);
    expect(mapUrlTyped('  ')).toBe(true);
    expect(mapUrlTyped(' https://maps.app.goo.gl/x ')).toBe(true);
    expect(mapUrlTyped('https://example.com')).toBe(false);
  });
});
