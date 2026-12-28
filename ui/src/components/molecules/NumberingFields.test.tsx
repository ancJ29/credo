import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { type NumberingDraft, NumberingFields, numberingTyped } from './NumberingFields';

function Typing({ error, seen }: { error?: string; seen?: (value: NumberingDraft) => void }) {
  const [value, setValue] = useState({ prefix: 'DH-', digits: '3' });
  return (
    <NumberingFields
      value={value}
      error={error}
      onChange={(next) => {
        seen?.(next);
        setValue(next);
      }}
      example={({ prefix, digits }) => `First: ${prefix}${'1'.padStart(digits, '0')}`}
    />
  );
}

describe('NumberingFields', () => {
  it('reads what is typed as the BFF would: the prefix in capitals, the digits as a number', () => {
    expect(numberingTyped({ prefix: ' so- ', digits: '4' })).toMatchObject({
      success: true,
      data: { prefix: 'SO-', digits: 4 },
    });
    expect(numberingTyped({ prefix: 'SO-', digits: '0' }).success).toBe(false);
    expect(numberingTyped({ prefix: 'S O', digits: '3' }).success).toBe(false);
  });

  it('draws the two boxes and an example line that moves as they are typed, and none while they are not a numbering', async () => {
    const user = userEvent.setup();
    const seen = vi.fn();
    draw(<Typing seen={seen} />);
    expect(screen.getByText('First: DH-001')).toBeTruthy();

    await user.type(screen.getByRole('textbox', { name: 'Prefix' }), 'X');
    expect(seen).toHaveBeenLastCalledWith({ prefix: 'DH-X', digits: '3' });
    expect(screen.getByText('First: DH-X001')).toBeTruthy();

    const digits = screen.getByRole('textbox', { name: 'Number of digits' });
    await user.clear(digits);
    await user.type(digits, '5');
    expect(seen).toHaveBeenLastCalledWith({ prefix: 'DH-X', digits: '5' });
    expect(screen.getByText('First: DH-X00001')).toBeTruthy();

    await user.clear(digits);
    expect(screen.queryByText(/^First:/)).toBeNull();
  });

  it('says a refusal under the prefix box, and draws nothing of it without one', () => {
    const { unmount } = draw(<Typing />);
    expect(screen.queryByText('Tiền tố này đã dùng')).toBeNull();
    unmount();
    draw(<Typing error="Tiền tố này đã dùng" />);
    expect(screen.getByText('Tiền tố này đã dùng')).toBeTruthy();
  });

  it('says each box’s own rule under that box', () => {
    const fields = (prefix: string, digits: string) => (
      <NumberingFields value={{ prefix, digits }} onChange={() => {}} example={() => ''} />
    );
    const view = draw(fields('S O', '3'));
    const invalid = (name: string) =>
      screen.getByRole('textbox', { name }).getAttribute('aria-invalid') === 'true';
    expect([invalid('Prefix'), invalid('Number of digits')]).toEqual([true, false]);
    view.rerender(fields('SO-', '0'));
    expect([invalid('Prefix'), invalid('Number of digits')]).toEqual([false, true]);
    // a code too short for both is said under the digits
    view.rerender(fields('', '1'));
    expect([invalid('Prefix'), invalid('Number of digits')]).toEqual([false, true]);
  });

  it('brings the wrong box into view once a save was refused for it, and not before', () => {
    vi.useFakeTimers();
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled(this);
    };
    const fields = (refused: boolean) => (
      <NumberingFields
        value={{ prefix: 'DH-', digits: '0' }}
        refused={refused}
        onChange={() => {}}
        example={() => ''}
      />
    );
    const view = draw(fields(false));
    vi.advanceTimersByTime(1000);
    expect(scrolled).not.toHaveBeenCalled();
    view.rerender(fields(true));
    vi.advanceTimersByTime(1000);
    expect(scrolled).toHaveBeenCalledExactlyOnceWith(
      screen.getByRole('textbox', { name: 'Number of digits' }),
    );
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    vi.useRealTimers();
  });
});
