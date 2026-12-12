import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { pointer } from '../../../tests/pointer';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { en } from '../../i18n/en';
import { ActionButton } from './ActionButton';
import { ActionRow } from './ActionRow';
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

  it('shuts on Escape and on the scrim when it is plain, and on neither when it is held', async () => {
    const user = userEvent.setup({ delay: null });
    const onClose = vi.fn();
    const plain = draw(
      <BottomSheet opened onClose={onClose} title="Lan">
        <p>Body</p>
      </BottomSheet>,
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    await user.click(plain.container.querySelector('[class*="overlay"]')!);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(2));
    plain.unmount();

    const held = vi.fn();
    const own = draw(
      <BottomSheet opened onClose={held} title="Lan" hold>
        <p>Body</p>
      </BottomSheet>,
    );
    await user.keyboard('{Escape}');
    await user.click(own.container.querySelector('[class*="overlay"]')!);
    expect(held).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Lan' })).toBeDefined();
  });

  it('a button in a sheet that stands in an ActionRow keeps its own width on a phone, while the row’s own is full', () => {
    atWidth('phone');
    draw(
      <ActionRow>
        <ActionButton meaning="other">Row</ActionButton>
        <BottomSheet opened onClose={vi.fn()} title="Lan">
          <ActionButton meaning="main">Inside</ActionButton>
        </BottomSheet>
      </ActionRow>,
    );
    expect(screen.getByRole('button', { name: 'Row' }).getAttribute('style')).toContain(
      'width: 100%',
    );
    expect(screen.getByRole('button', { name: 'Inside' }).getAttribute('style')).toContain(
      'width: fit-content',
    );
  });
});
