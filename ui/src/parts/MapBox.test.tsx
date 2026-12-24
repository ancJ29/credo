import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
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
      {...(label === undefined ? {} : { label })}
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

describe('a map link typed', () => {
  it('is fit to save when empty or a Google Maps link, trimmed', () => {
    expect(mapUrlTyped('')).toBe(true);
    expect(mapUrlTyped('  ')).toBe(true);
    expect(mapUrlTyped(' https://maps.app.goo.gl/x ')).toBe(true);
    expect(mapUrlTyped('https://example.com')).toBe(false);
  });
});
