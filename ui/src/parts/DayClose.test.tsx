import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth, hideByWidthNow } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { DayBar, DayConfirm } from './DayClose';

const words = DICTIONARIES.vi;

beforeEach(hideByWidthNow);

describe('the close’s confirm', () => {
  it.each(['phone', 'wide'] as const)(
    'says its title and the two sums at %s, and its two presses keep the day open or close it',
    (width) => {
      atWidth(width);
      const onClose = vi.fn();
      const onConfirm = vi.fn();
      draw(
        <DayConfirm
          opened
          onClose={onClose}
          title="Chốt sổ Nam"
          toCollect={500_000}
          handedIn={480_000}
          waiting={2}
          busy={false}
          onConfirm={onConfirm}
        />,
        'vi',
      );

      expect(screen.getAllByText('Chốt sổ Nam').length).toBeGreaterThan(0);
      expect(screen.getByText('500.000 đ')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: words.reconcile.keepOpen }));
      expect(onClose).toHaveBeenCalledOnce();
      fireEvent.click(screen.getByRole('button', { name: words.reconcile.closeConfirm }));
      expect(onConfirm).toHaveBeenCalledOnce();
    },
  );
});

describe('the close’s bar on a phone', () => {
  it('draws the close in the bar’s own press, off until a sum is typed, and the way back beside it', () => {
    atWidth('phone');
    const onClose = vi.fn();
    const bar = (off: boolean) => (
      <DayBar back="/x" backLabel="Back" onClose={onClose} off={off} words="Chốt sổ ngày" />
    );
    const { rerender } = draw(bar(true), 'vi');
    const press = screen.getByRole('button', { name: 'Chốt sổ ngày' });
    expect(press.className).toContain('press');
    expect(press.getAttribute('data-tone')).toBe('main');
    expect(press.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('link', { name: 'Back' })).toBeTruthy();
    rerender(bar(false));
    fireEvent.click(screen.getByRole('button', { name: 'Chốt sổ ngày' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
