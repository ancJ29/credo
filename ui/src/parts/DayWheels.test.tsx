import { fireEvent, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { spanOf } from '../dayWheel';
import { DICTIONARIES } from '../i18n';
import { DaySheet } from './DayWheels';

const words = DICTIONARIES.vi;

/** A row's height the wheels take where the page cannot be measured. */
const ROW = 44;

// jsdom scrolls nothing: the scroll position is kept by hand, and `scrollTo` moves none of it, as a glide just begun.
const tops = new WeakMap<Element, number>();
const kept = ['scrollTop', 'scrollTo', 'offsetHeight'].map(
  (name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const,
);

beforeEach(() => {
  atWidth('phone');
  Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
    configurable: true,
    get(this: Element) {
      return tops.get(this) ?? 0;
    },
    set(this: Element, top: number) {
      tops.set(this, top);
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
});

afterEach(() => {
  for (const [name, was] of kept)
    if (was) Object.defineProperty(HTMLElement.prototype, name, was);
    else Reflect.deleteProperty(HTMLElement.prototype, name);
});

function Sheet({ onKeep }: { onKeep: (day: string) => void }) {
  const [day, setDay] = useState('2026-12-28');
  return (
    <DaySheet
      title="Ngày"
      subject={day}
      day={day}
      span={spanOf({ min: '2026-12-28', max: '2027-12-31' }, '2026-12-28')}
      onDay={setDay}
      done={words.parts.done}
      other={{ label: words.parts.cancel, onClick: () => {} }}
      onKeep={onKeep}
      onClose={() => {}}
    />
  );
}

const wheel = (name: string) => screen.findByRole('spinbutton', { name });
const press = () => fireEvent.click(screen.getByRole('button', { name: words.parts.done }));

describe('a day wheel read by the main act', () => {
  it('is not read while it glides by our hand, a pause in the glide included', async () => {
    const onKeep = vi.fn();
    draw(<Sheet onKeep={onKeep} />, 'vi');
    const month = await wheel(words.fields.wheelMonth);
    // Day 2 moves the month and the year to January 2027; the month's wheel still shows December.
    fireEvent.click(within(await wheel(words.fields.wheelDay)).getAllByText('2')[0]);
    fireEvent.scroll(month);
    fireEvent(month, new Event('scrollend'));
    press();
    expect(onKeep).toHaveBeenCalledExactlyOnceWith('2027-01-02');
  });

  it('is read while it still turns after a touch, one that took it from our glide too', async () => {
    const onKeep = vi.fn();
    draw(<Sheet onKeep={onKeep} />, 'vi');
    const month = await wheel(words.fields.wheelMonth);
    fireEvent.click(within(await wheel(words.fields.wheelDay)).getAllByText('2')[0]);
    fireEvent.touchStart(month, { changedTouches: [{ clientX: 0, clientY: 0 }] });
    // Two rows past the December it showed, in the middle copy: February.
    month.scrollTop += 2 * ROW;
    fireEvent.scroll(month);
    press();
    expect(onKeep).toHaveBeenCalledExactlyOnceWith('2027-02-02');
  });

  it('takes the row in the frame where a row’s height is not a whole px, far down the wheel', async () => {
    // The text size "Rất lớn": a row is laid out 57.2 px high, which `offsetHeight` rounds to 57.
    const sizes = document.head.appendChild(document.createElement('style'));
    sizes.textContent = '[role="spinbutton"] > div > div { height: 57.2px; }';
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get: () => 57,
    });
    const onKeep = vi.fn();
    draw(<Sheet onKeep={onKeep} />, 'vi');
    const day = await wheel(words.fields.wheelDay);
    fireEvent.touchStart(day, { changedTouches: [{ clientX: 0, clientY: 0 }] });
    // Row 160 of the days, which go round: the 6th.
    day.scrollTop = 160 * 57.2;
    fireEvent.scroll(day);
    press();
    expect(onKeep).toHaveBeenCalledExactlyOnceWith('2027-01-06');
    sizes.remove();
  });
});
