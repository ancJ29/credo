import { act, fireEvent, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { drawInFrame } from '../../../tests/frame';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { BottomBar } from './BottomBar';

/** The bar's own variable that holds its presses to the page's content column. */
const COLUMN = '--bar-column';

/** A bar whose note comes at a press, as a send that failed brings one. */
function Noted() {
  const [failed, setFailed] = useState(false);
  return (
    <BottomBar note={failed ? <p>Not sent</p> : undefined}>
      <button type="button" onClick={() => setFailed(true)}>
        Send
      </button>
    </BottomBar>
  );
}

describe('BottomBar', () => {
  it('holds its presses to the content column at a PC when it is given one', () => {
    const { body, leave } = drawInFrame(
      <BottomBar column={640}>
        <button type="button">Go</button>
      </BottomBar>,
      true,
    );
    const bar = within(body).getByTestId('bottom-bar');
    expect(bar.style.getPropertyValue(COLUMN)).toBe('640px');
    expect(bar.className).toContain('held');
    leave();
  });

  it('draws the whole width on a phone and a tablet, column or not', () => {
    const { body, leave } = drawInFrame(
      <BottomBar column={640}>
        <button type="button">Go</button>
      </BottomBar>,
      false,
    );
    const bar = within(body).getByTestId('bottom-bar');
    expect(bar.style.getPropertyValue(COLUMN)).toBe('');
    expect(bar.className).not.toContain('held');
    leave();
  });

  it('draws as before when it is given no column', () => {
    const { body, leave } = drawInFrame(
      <BottomBar>
        <button type="button">Go</button>
      </BottomBar>,
      true,
    );
    const bar = within(body).getByTestId('bottom-bar');
    expect(bar.style.getPropertyValue(COLUMN)).toBe('');
    expect(bar.className).not.toContain('held');
    leave();
  });

  it('has the room for its note as soon as the note is drawn, and follows a height that changes by itself', () => {
    let noteHeight = 100;
    let tell = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(measure: () => void) {
          tell = measure;
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    // jsdom lays nothing out: the bar is 90 tall, its note as tall as said
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        const height =
          this.dataset.testid === 'bottom-bar'
            ? 90
            : this.textContent === 'Not sent'
              ? noteHeight
              : 0;
        return { height } as DOMRect;
      });
    draw(<Noted />);
    const room = () =>
      (screen.getByTestId('bottom-bar').previousElementSibling as HTMLElement).style.height;
    expect(room()).toBe('90px');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(room()).toBe('190px');
    noteHeight = 120;
    act(() => tell());
    expect(room()).toBe('210px');
    rect.mockRestore();
    vi.unstubAllGlobals();
  });

  it.each([
    // the wider first: a phone's tap holds the window for half a second
    ['wide', 2],
    ['phone', 1],
  ] as const)(
    'on a %s takes %s of two quick taps at one place, which a phone’s thumb may give two presses',
    (width, taken) => {
      atWidth(width);
      const press = vi.fn();
      draw(
        <BottomBar>
          <button type="button" onClick={press}>
            Send
          </button>
        </BottomBar>,
      );

      fireEvent.click(screen.getByRole('button'), { detail: 1 });
      fireEvent.click(screen.getByRole('button'), { detail: 1 });

      expect(press).toHaveBeenCalledTimes(taken);
    },
  );
});
