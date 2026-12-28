import { act, fireEvent, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { PHONE_QUERY, SHORT_QUERY } from '../design-system/tokens';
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

function Sheet({ onKeep, from = '2026-12-28' }: { onKeep: (day: string) => void; from?: string }) {
  const [day, setDay] = useState(from);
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

describe('a day wheel turned by a key, a press or its own rest', () => {
  const day = async () => wheel(words.fields.wheelDay);
  const kept = (onKeep: ReturnType<typeof vi.fn>) => {
    press();
    return onKeep.mock.lastCall?.[0] as string;
  };

  it('steps by the arrows past a day the month has not, and ends by Home and End', async () => {
    const onKeep = vi.fn();
    draw(<Sheet onKeep={onKeep} />, 'vi');
    const box = await day();
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    expect(kept(onKeep)).toBe('2026-12-29');
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    // the 27th is before the least this month: the day is kept, the month the nearest that has it
    expect(kept(onKeep)).toBe('2027-01-27');
    fireEvent.keyDown(box, { key: 'End' });
    expect(kept(onKeep)).toBe('2027-01-31');
    fireEvent.keyDown(box, { key: 'Home' });
    expect(kept(onKeep)).toBe('2027-01-01');
    const year = await wheel(words.fields.wheelYear);
    // the years do not go round: past the last there is none
    fireEvent.keyDown(year, { key: 'ArrowDown' });
    expect(kept(onKeep)).toBe('2026-12-28');
    fireEvent.keyDown(year, { key: 'ArrowDown' });
    fireEvent.keyDown(year, { key: 'a' });
    expect(kept(onKeep)).toBe('2026-12-28');
  });

  it('steps over the days a short month has not, to its first', async () => {
    const onKeep = vi.fn();
    draw(<Sheet onKeep={onKeep} from="2027-02-28" />, 'vi');
    fireEvent.keyDown(await day(), { key: 'ArrowUp' });
    expect(kept(onKeep)).toBe('2027-02-01');
  });

  it('is left alone where a new turn begins as it came to rest', async () => {
    draw(<Sheet onKeep={vi.fn()} />, 'vi');
    const month = await wheel(words.fields.wheelMonth);
    fireEvent.scroll(month);
    let turned = 0;
    // the rest and the next turn's first scroll, before the page is drawn again
    act(() => {
      fireEvent(month, new Event('scrollend'));
      turned = month.scrollTop + 20;
      month.scrollTop = turned;
      fireEvent.scroll(month);
    });
    expect(month.scrollTop).toBe(turned);
  });

  it('waits for no rest where a finger is laid down and lifted with no turn', () => {
    vi.useFakeTimers();
    draw(<Sheet onKeep={vi.fn()} />, 'vi');
    const box = screen.getByRole('spinbutton', { name: words.fields.wheelMonth });
    act(() => {
      vi.runOnlyPendingTimers();
    });
    const waiting = vi.getTimerCount();
    fireEvent.touchStart(box, { changedTouches: [{ clientX: 0, clientY: 0 }] });
    fireEvent.touchEnd(box, { changedTouches: [{ clientX: 0, clientY: 0 }] });
    expect(vi.getTimerCount()).toBe(waiting);
    vi.useRealTimers();
  });

  it('chooses where the wheel lies: at once at the browser’s scrollend, never under a finger', async () => {
    const onKeep = vi.fn();
    draw(<Sheet onKeep={onKeep} />, 'vi');
    const box = await day();
    const from = box.scrollTop;
    fireEvent.touchStart(box, { changedTouches: [{ clientX: 0, clientY: 0 }] });
    box.scrollTop = from + ROW;
    fireEvent.scroll(box);
    fireEvent(box, new Event('scrollend'));
    expect(box.getAttribute('aria-valuenow')).toBe('28');
    fireEvent.touchMove(box, { changedTouches: [{ clientX: 0, clientY: 0 }] });
    fireEvent.touchEnd(box, { changedTouches: [] });
    fireEvent(box, new Event('scrollend'));
    expect(box.getAttribute('aria-valuenow')).toBe('29');
  });

  it('comes to rest by itself where the browser says no scrollend, a finger held still and lifted too', async () => {
    vi.useFakeTimers();
    // jsdom knows the event: a browser without it
    const holder: object = Object.hasOwn(window, 'onscrollend')
      ? window
      : (Object.getPrototypeOf(window) as object);
    const known = Object.getOwnPropertyDescriptor(holder, 'onscrollend');
    Reflect.deleteProperty(holder, 'onscrollend');
    try {
      draw(<Sheet onKeep={vi.fn()} />, 'vi');
      const box = screen.getByRole('spinbutton', { name: words.fields.wheelDay });
      const from = box.scrollTop;
      fireEvent.wheel(box);
      box.scrollTop = from + ROW;
      fireEvent.scroll(box);
      await act(() => vi.advanceTimersByTimeAsync(200));
      expect(box.getAttribute('aria-valuenow')).toBe('29');

      fireEvent.touchStart(box, { changedTouches: [{ clientX: 0, clientY: 0 }] });
      box.scrollTop += ROW;
      fireEvent.scroll(box);
      await act(() => vi.advanceTimersByTimeAsync(200));
      expect(box.getAttribute('aria-valuenow')).toBe('29');
      fireEvent.touchCancel(box, { changedTouches: [] });
      await act(() => vi.advanceTimersByTimeAsync(200));
      expect(box.getAttribute('aria-valuenow')).toBe('30');
    } finally {
      vi.useRealTimers();
      if (known) Object.defineProperty(holder, 'onscrollend', known);
    }
  });

  it('jumps back to the middle copy at a rest in another, which draws the same', async () => {
    draw(<Sheet onKeep={vi.fn()} />, 'vi');
    const box = await day();
    const from = box.scrollTop;
    // the person's mouse wheel, a whole turn of the thirty-one days further on
    fireEvent.wheel(box);
    box.scrollTop = from + 31 * ROW;
    fireEvent.scroll(box);
    fireEvent(box, new Event('scrollend'));
    expect(box.scrollTop).toBe(from);
    expect(box.getAttribute('aria-valuenow')).toBe('28');
  });

  it('is told its place again where the browser had not laid it out as the sheet opened', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => frames.push(fn));
    try {
      draw(<Sheet onKeep={vi.fn()} />, 'vi');
      const box = screen.getByRole('spinbutton', { name: words.fields.wheelDay });
      const at = box.scrollTop;
      box.scrollTop = 0;
      act(() => frames.forEach((fn) => fn(0)));
      expect(box.scrollTop).toBe(at);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('draws three rows on a low window', async () => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = vi.fn((query: string) => ({
      ...real(query),
      matches: query === SHORT_QUERY || query === PHONE_QUERY,
    }));
    try {
      draw(<Sheet onKeep={vi.fn()} />, 'vi');
      const box = await day();
      expect(box.parentElement!.style.getPropertyValue('--rows')).toBe('3');
    } finally {
      window.matchMedia = real;
    }
  });
});
