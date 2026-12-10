import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { pointer } from '../../../tests/pointer';
import { draw } from '../../../tests/render';
import { SheetHandle } from './SheetHandle';

describe('SheetHandle', () => {
  it('closes on a pull down past 48 px once, not on a short pull, a pull up or a pull let go', () => {
    const onClose = vi.fn();
    draw(<SheetHandle onClose={onClose} />);
    const handle = screen.getByTestId('picker-handle');

    // moving with no press, then a short pull, then a pull up
    pointer(handle, 'pointermove', { y: 500 });
    pointer(handle, 'pointerdown', { y: 100 });
    pointer(handle, 'pointermove', { y: 140 });
    pointer(handle, 'pointermove', { y: 40 });
    expect(onClose).not.toHaveBeenCalled();
    // let go, and a move after it is no pull
    pointer(handle, 'pointerup', { y: 140 });
    pointer(handle, 'pointermove', { y: 400 });
    expect(onClose).not.toHaveBeenCalled();
    // cancelled the same
    pointer(handle, 'pointerdown', { y: 100 });
    pointer(handle, 'pointercancel', { y: 100 });
    pointer(handle, 'pointermove', { y: 400 });
    expect(onClose).not.toHaveBeenCalled();
    // a long pull closes once
    pointer(handle, 'pointerdown', { y: 100 });
    pointer(handle, 'pointermove', { y: 170 });
    pointer(handle, 'pointermove', { y: 220 });
    expect(onClose).toHaveBeenCalledOnce();
  });
});
