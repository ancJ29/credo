import { afterEach, describe, expect, it, vi } from 'vitest';
import { holdSecondTap } from './holdSecondTap';

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

/** A press and a plain line on the page, what reaches each counted. */
function page() {
  vi.useFakeTimers();
  const press = document.createElement('button');
  const line = document.createElement('p');
  document.body.append(press, line);
  const taken = vi.fn();
  document.body.addEventListener('click', taken);
  const tap = (target: Element, detail = 1, clientX = 100) =>
    target.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, detail, clientX }),
    );
  /** A tap on `target` that the guard is told of, as a foot tells it. */
  const first = (target: Element, detail = 1) => {
    target.addEventListener('click', (event) => holdSecondTap(event as MouseEvent), { once: true });
    tap(target, detail);
  };
  return { press, line, taken, tap, first };
}

describe('holdSecondTap', () => {
  it('holds a second tap where the press was, and lets one away from it or made with no pointer', () => {
    const { press, taken, tap, first } = page();
    first(press);

    tap(press, 1, 148);
    expect(taken).toHaveBeenCalledTimes(1);
    tap(press, 1, 149);
    tap(press, 0);
    expect(taken).toHaveBeenCalledTimes(3);

    vi.advanceTimersByTime(500);
    tap(press);
    expect(taken).toHaveBeenCalledTimes(4);
  });

  it('is ended by a pointer’s tap elsewhere, so a press where the first was is taken; a key ends nothing', () => {
    const { press, line, taken, tap, first } = page();
    first(press);

    tap(line, 0, 300);
    tap(press);
    expect(taken).toHaveBeenCalledTimes(2);
    tap(line, 1, 300);
    tap(press);

    expect(taken).toHaveBeenCalledTimes(4);
  });

  it('is not begun by a tap on no press, nor by a press made with no pointer', () => {
    const { press, line, taken, tap, first } = page();
    first(line);
    first(press, 0);

    tap(press);

    expect(taken).toHaveBeenCalledTimes(3);
  });
});
