import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { WaitingClient } from './WaitingClient';

const words = DICTIONARIES.en;

describe('WaitingClient', () => {
  it('says Credo calls and sends the sign-in details, in credo’s own name, with no address, no copy and no promise to open by itself', () => {
    const { container } = draw(<WaitingClient onOpen={vi.fn()} />);

    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(words.signUp.waitingTitle);
    // the words are centred as the heading is: one alignment on the card
    expect(screen.getByText(words.signUp.waitingText).style.textAlign).toBe('center');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Credo');
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[data-web-address]')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      words.signUp.waitingOpen,
    ]);
  });

  it('offers the sign-in page, one press that reads the address again', async () => {
    const onOpen = vi.fn();
    draw(<WaitingClient onOpen={onOpen} />);

    await userEvent.click(screen.getByRole('button', { name: words.signUp.waitingOpen }));

    expect(onOpen).toHaveBeenCalledOnce();
  });
});
