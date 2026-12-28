import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { PhoneInput } from './PhoneInput';

const user = userEvent.setup({ delay: null });

/** The box with a screen's state, and the digits it last gave. */
function Held({ start = '', showError }: { start?: string; showError?: boolean }) {
  const [value, setValue] = useState(start);
  return (
    <>
      <PhoneInput label="Phone" value={value} onChange={setValue} showError={showError} />
      <output>{value}</output>
    </>
  );
}

const box = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Phone' });

describe('PhoneInput', () => {
  it('says a screen’s own sentence where it gives one, and draws as before where it gives none', () => {
    const drawn = (container: HTMLElement) => container.innerHTML.replace(/mantine-[\w-]+/g, '');
    const plain = draw(<PhoneInput label="Phone" value="" onChange={vi.fn()} />);
    const without = drawn(plain.container);
    plain.unmount();
    const none = draw(<PhoneInput label="Phone" value="" onChange={vi.fn()} error={undefined} />);
    expect(drawn(none.container)).toBe(without);
    none.unmount();

    draw(<PhoneInput label="Phone" value="" onChange={vi.fn()} error="A number is needed." />);

    expect(screen.getByText('A number is needed.')).toBeTruthy();
    expect(box().getAttribute('aria-invalid')).toBe('true');
  });

  it('is a telephone box that the browser may fill', () => {
    draw(<Held />);

    expect(box().getAttribute('type')).toBe('tel');
    expect(box().getAttribute('inputmode')).toBe('tel');
    expect(box().getAttribute('autocomplete')).toBe('tel');
  });

  it('reads a paste: +84 becomes 0 and the dashes and spaces go', async () => {
    draw(<Held />);

    await userEvent.click(box());
    await userEvent.paste('+84 912-345 678');

    expect(box().value).toBe('0912345678');
  });

  it('keeps 0912-345-678 pasted as its digits, and cuts at 11', async () => {
    draw(<Held />);

    await userEvent.click(box());
    await userEvent.paste('0912-345-678');
    expect(box().value).toBe('0912345678');
    await user.type(box(), '99');
    expect(box().value).toBe('09123456789');
  });

  it('lets +84 be typed out by hand, then reads it as 0', async () => {
    draw(<Held />);

    await user.type(box(), '+');
    expect(box().value).toBe('+');
    await user.type(box(), '8');
    expect(box().value).toBe('+8');
    await user.type(box(), '4');
    expect(box().value).toBe('0');
    await user.type(box(), '912345678');
    expect(box().value).toBe('0912345678');
  });

  it('drops a "+" left unfinished when the box is left', async () => {
    draw(<Held />);

    await user.type(box(), '+8');
    await userEvent.tab();

    expect(box().value).toBe('8');
  });

  it('reads an older stored form as its digits', () => {
    draw(<Held start="0903 111 001" />);

    expect(box().value).toBe('0903111001');
  });

  it('says one sentence once a filled phone that is not valid is left, and none for a valid or an empty one', async () => {
    draw(<Held />);

    await user.type(box(), '0912');
    expect(screen.queryByText(/10 hoặc 11|10 or 11/)).toBeNull();
    await userEvent.tab();
    expect(
      screen.getByText('Phone number must be 10 or 11 digits, starting with 0.'),
    ).toBeDefined();
    await user.type(box(), '345678');
    expect(screen.queryByText(/10 or 11/)).toBeNull();
    await userEvent.clear(box());
    await userEvent.tab();
    expect(screen.queryByText(/10 or 11/)).toBeNull();
  });

  it('says it before the box is left once the form was sent', () => {
    draw(<Held start="091" showError />);

    expect(screen.getByText(/10 or 11 digits/)).toBeDefined();
  });

  it('gives the digits to its screen at every change', async () => {
    const seen = vi.fn();
    draw(<PhoneInput label="Phone" value="" onChange={seen} description="d" required />);

    await userEvent.click(box());
    await userEvent.paste('+84912345678');

    expect(seen).toHaveBeenCalledWith('0912345678');
  });
});
