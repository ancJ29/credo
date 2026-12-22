import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { HeldPhotos } from './HeldPhotos';

const ONE = { id: 'a', picture: 'data:image/png;base64,AA' };
const TWO = { id: 'b', picture: 'data:image/png;base64,BB' };

const words = {
  alt: 'Whole',
  thumb: (n: number) => `Photo ${n}`,
  remove: 'Remove',
  caption: 'Look again',
};

describe('HeldPhotos', () => {
  it('draws the one photo whole with its remove press and no small squares', async () => {
    const remove = vi.fn();
    draw(<HeldPhotos photos={[ONE]} shown={ONE} onShow={vi.fn()} onRemove={remove} {...words} />);
    expect(screen.getByAltText('Whole').getAttribute('src')).toBe(ONE.picture);
    expect(screen.queryByAltText('Photo 1')).toBeNull();
    expect(screen.getByText('Look again')).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(remove).toHaveBeenCalledWith('a');
  });

  it('draws the others as small squares, each pressed to be shown and removed on its own', async () => {
    const show = vi.fn();
    const remove = vi.fn();
    draw(<HeldPhotos photos={[ONE, TWO]} shown={ONE} onShow={show} onRemove={remove} {...words} />);
    expect(screen.queryByAltText('Photo 1')).toBeNull();
    await userEvent.click(screen.getByAltText('Photo 2'));
    expect(show).toHaveBeenCalledWith('b');
    const removes = screen.getAllByRole('button', { name: 'Remove' });
    expect(removes).toHaveLength(2);
    await userEvent.click(removes[1]);
    expect(remove).toHaveBeenCalledWith('b');
  });
});
