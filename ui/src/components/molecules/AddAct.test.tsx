import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { AddAct } from './AddAct';

describe('AddAct', () => {
  it('is a "+" named by the act’s words and leading to its address', () => {
    draw(<AddAct label="Add a key" to="/key" />);

    expect(screen.getByRole('link', { name: 'Add a key' }).getAttribute('href')).toBe('/key');
  });

  it('is a press where the act is one', async () => {
    const onClick = vi.fn();
    draw(<AddAct label="Add a key" onClick={onClick} />);

    await userEvent.click(screen.getByRole('button', { name: 'Add a key' }));

    expect(onClick).toHaveBeenCalledOnce();
  });
});
