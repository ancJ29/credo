import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { BuildVersion } from './BuildVersion';

afterEach(cleanup);

describe('BuildVersion', () => {
  it('says the label the screen gives, and the copied word for a moment after a press that copies the value', async () => {
    draw(<BuildVersion value="whole-commit" label="Phiên bản 6165041" copied="Đã sao chép!" />);
    const user = userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, 'writeText');
    expect(screen.getByText('Phiên bản 6165041')).toBeTruthy();

    await user.click(screen.getByRole('button'));

    expect(copy).toHaveBeenCalledWith('whole-commit');
    await waitFor(() => expect(screen.getByText('Đã sao chép!')).toBeTruthy());
  });

  it('is 44 px tall below 1200 and its own height from 1200', () => {
    atWidth('rows');
    draw(<BuildVersion value="v" label="Phiên bản" copied="Đã sao chép!" />);
    expect(screen.getByRole('button').style.minHeight).toBe('var(--credo-press)');
    cleanup();

    atWidth('wide');
    draw(<BuildVersion value="v" label="Phiên bản" copied="Đã sao chép!" />);
    expect(screen.getByRole('button').style.minHeight).toBe('');
  });
});
