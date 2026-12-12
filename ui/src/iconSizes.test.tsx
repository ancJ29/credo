import { act, render, screen } from '@testing-library/react';
import { IconSearch } from '@tabler/icons-react';
import { afterEach, describe, expect, it } from 'vitest';
import { atWidth } from '../tests/width';
import { ICON_SIZES, PHONE_ICON_SIZES } from './design-system/tokens';
import { keepTextSize, TEXT_SIZE_KEY } from './textScale';
import { useIconSizes, useSizedIcon } from './iconSizes';
import { useTextScale } from './textScale';

afterEach(() => {
  keepTextSize('normal');
  window.localStorage.removeItem(TEXT_SIZE_KEY);
});

function Probe() {
  const icons = useIconSizes();
  const sized = useSizedIcon();
  return (
    <div>
      <output data-testid="sizes">{JSON.stringify(icons)}</output>
      <output data-testid="scale">{useTextScale()}</output>
      <div data-testid="icon">{sized(<IconSearch size={ICON_SIZES.button} />)}</div>
      <div data-testid="odd">{sized(<IconSearch size={17} />)}</div>
      <div data-testid="word">{sized('words')}</div>
    </div>
  );
}
const sizes = () =>
  JSON.parse(screen.getByTestId('sizes').textContent ?? '') as Record<string, number>;
const iconSize = (id: string) => screen.getByTestId(id).querySelector('svg')!.getAttribute('width');

describe('the icon sizes by text size', () => {
  it('a PC and a tablet keep the first table whatever the size', () => {
    keepTextSize('larger');
    for (const width of ['wide', 'rows'] as const) {
      atWidth(width);
      const { unmount } = render(<Probe />);
      expect(sizes()).toEqual(ICON_SIZES);
      expect(screen.getByTestId('scale').textContent).toBe('1');
      expect(iconSize('icon')).toBe(String(ICON_SIZES.button));
      unmount();
    }
  });

  it('a phone at the normal size draws the phone’s table, at Lớn and Rất lớn each size grown by the scale, the mark staying', () => {
    atWidth('phone');
    render(<Probe />);
    expect(sizes()).toEqual(PHONE_ICON_SIZES);
    expect(iconSize('icon')).toBe('24');

    act(() => keepTextSize('large'));
    expect(sizes()).toEqual({ inline: 18, field: 23, button: 28, bar: 28, mark: 36, tab: 30 });
    expect(iconSize('icon')).toBe('28');

    act(() => keepTextSize('larger'));
    expect(sizes()).toEqual({ inline: 21, field: 26, button: 31, bar: 31, mark: 36, tab: 34 });
    expect(screen.getByTestId('scale').textContent).toBe('1.3');
    expect(iconSize('icon')).toBe('31');
  });

  it('an icon of a size no place has, and a thing that is no element, stay as given', () => {
    atWidth('phone');
    keepTextSize('larger');
    render(<Probe />);
    expect(iconSize('odd')).toBe('17');
    expect(screen.getByTestId('word').textContent).toBe('words');
  });
});
