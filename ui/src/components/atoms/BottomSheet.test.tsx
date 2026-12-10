import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { pointer } from '../../../tests/pointer';
import { draw } from '../../../tests/render';
import { en } from '../../i18n/en';
import { BottomSheet } from './BottomSheet';

describe('BottomSheet', () => {
  it('closes on a pull down past 48 px once, not on a short pull, a pull up or a pull let go', () => {
    const onClose = vi.fn();
    draw(
      <BottomSheet opened onClose={onClose} title="Lan">
        <p>Body</p>
      </BottomSheet>,
    );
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

  it('names its close by the words it is given, and by the app’s own where it is given none', () => {
    const own = draw(
      <BottomSheet opened onClose={vi.fn()} title="Lan">
        <p>Body</p>
      </BottomSheet>,
    );
    expect(screen.getByRole('button', { name: en.parts.close })).toBeDefined();
    own.unmount();
    draw(
      <BottomSheet opened onClose={vi.fn()} title="Lan" closeLabel="Shut">
        <p>Body</p>
      </BottomSheet>,
    );
    expect(screen.getByRole('button', { name: 'Shut' })).toBeDefined();
  });

  it('draws no close and ignores a pull when it is held', () => {
    const onClose = vi.fn();
    draw(
      <BottomSheet opened onClose={onClose} title="Lan" hold>
        <p>Body</p>
      </BottomSheet>,
    );
    expect(screen.queryByRole('button', { name: en.parts.close })).toBeNull();
    const handle = screen.getByTestId('picker-handle');
    pointer(handle, 'pointerdown', { y: 100 });
    pointer(handle, 'pointermove', { y: 220 });
    expect(onClose).not.toHaveBeenCalled();
  });
});
