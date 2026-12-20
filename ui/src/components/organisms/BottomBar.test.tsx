import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { drawInFrame } from '../../../tests/frame';
import { BottomBar } from './BottomBar';

/** The bar's own variable that holds its presses to the page's content column. */
const COLUMN = '--bar-column';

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
});
