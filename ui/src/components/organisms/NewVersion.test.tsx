import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { NewVersion } from './NewVersion';

const vi_ = DICTIONARIES.vi;

describe('NewVersion', () => {
  it('the offer says there is a new version in Vietnamese and its one button reloads', async () => {
    const onReload = vi.fn();
    draw(<NewVersion state="offer" onReload={onReload} />, 'vi');

    expect(screen.getByRole('status').textContent).toContain(vi_.newVersion.offer);
    await userEvent.click(screen.getByRole('button', { name: vi_.crash.reload }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('the refusal says nothing was saved and what was typed is still there, and reloads too', async () => {
    const onReload = vi.fn();
    draw(<NewVersion state="refused" onReload={onReload} />, 'vi');

    expect(screen.getByRole('alert').textContent).toContain(vi_.newVersion.refused);
    await userEvent.click(screen.getByRole('button', { name: vi_.crash.reload }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('is the same words in English', () => {
    draw(<NewVersion state="offer" onReload={vi.fn()} />, 'en');

    expect(screen.getByRole('status').textContent).toContain('Credo has a new version');
  });
});
