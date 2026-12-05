import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atWidth } from '../tests/width';
import { drawInFrame } from '../tests/frame';
import { keepTextSize, keptTextSize, scaleOf, SCALE_VAR, TEXT_SIZE_KEY } from './textScale';
import { asTextSize, textSizeChoices, useTextSize } from './textSize';
import { startTextSize } from './useMatches';

const root = document.documentElement;
const clear = () => {
  window.localStorage.clear();
  root.style.fontSize = '';
  root.style.removeProperty(SCALE_VAR);
};
beforeEach(clear);
afterEach(() => {
  vi.restoreAllMocks();
  keepTextSize('normal');
  clear();
});

function Chooser() {
  const [size, set] = useTextSize();
  return (
    <button onClick={() => set('larger')} data-size={size}>
      choose
    </button>
  );
}

describe('the text size', () => {
  it('1: a phone at a larger size draws the root’s font size and the scale; "normal" clears both', () => {
    atWidth('phone');
    window.localStorage.setItem(TEXT_SIZE_KEY, 'large');
    render(<Chooser />);
    expect(root.style.fontSize).toBe('115%');
    expect(root.style.getPropertyValue(SCALE_VAR)).toBe('1.15');

    act(() => screen.getByRole('button').click());
    expect(root.style.fontSize).toBe('130%');
    expect(root.style.getPropertyValue(SCALE_VAR)).toBe('1.3');
    expect(window.localStorage.getItem(TEXT_SIZE_KEY)).toBe('larger');

    act(() => keepTextSize('normal'));
    expect(root.style.fontSize).toBe('');
    expect(root.style.getPropertyValue(SCALE_VAR)).toBe('');
  });

  it('2: a tablet and a PC are never scaled, whatever is kept', () => {
    window.localStorage.setItem(TEXT_SIZE_KEY, 'larger');
    for (const width of ['rows', 'wide'] as const) {
      atWidth(width);
      const { unmount } = render(<Chooser />);
      expect(root.style.fontSize).toBe('');
      expect(root.style.getPropertyValue(SCALE_VAR)).toBe('');
      unmount();
    }
  });

  it('3: the scale goes on the root of the window the app is in, not the page’s', () => {
    window.localStorage.setItem(TEXT_SIZE_KEY, 'larger');
    const frame = drawInFrame(<Chooser />, true);
    const inner = frame.body.ownerDocument.documentElement;
    expect(inner.style.getPropertyValue(SCALE_VAR)).toBe('1.3');
    expect(inner.style.fontSize).toBe('130%');
    expect(root.style.fontSize).toBe('');
    frame.leave();
  });

  it('4: the kept size is read at the start, before any render, by the page’s width', () => {
    window.localStorage.setItem(TEXT_SIZE_KEY, 'larger');
    atWidth('phone');
    startTextSize();
    expect(root.style.fontSize).toBe('130%');
    expect(root.style.getPropertyValue(SCALE_VAR)).toBe('1.3');

    atWidth('wide');
    startTextSize();
    expect(root.style.fontSize).toBe('');
  });

  it('5: an unknown or missing kept value gives the default; a denied storage keeps the choice for the visit', () => {
    expect(keptTextSize()).toBe('normal');
    window.localStorage.setItem(TEXT_SIZE_KEY, 'huge');
    expect(keptTextSize()).toBe('normal');

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    keepTextSize('large');
    expect(keptTextSize()).toBe('large');
    vi.restoreAllMocks();
    keepTextSize('normal');
    expect(keptTextSize()).toBe('normal');
  });

  it('6: the scale of each size, the choices and the guard', () => {
    expect([scaleOf('normal'), scaleOf('large'), scaleOf('larger')]).toEqual([1, 1.15, 1.3]);
    expect(textSizeChoices({ normal: 'N', large: 'L', larger: 'XL' })).toEqual([
      { value: 'normal', label: 'N' },
      { value: 'large', label: 'L' },
      { value: 'larger', label: 'XL' },
    ]);
    expect(asTextSize('large')).toBe('large');
    expect(asTextSize('x')).toBe('normal');
  });
});
