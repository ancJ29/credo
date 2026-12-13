import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { RefusedSignUp } from './RefusedSignUp';

const words = DICTIONARIES.en;

describe('RefusedSignUp', () => {
  it('says the sign-up was not approved in one sentence, and offers one press: to sign up again', async () => {
    const again = vi.fn();
    draw(<RefusedSignUp onAgain={again} />);

    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(words.signUp.refusedTitle);
    expect(screen.getByText(words.signUp.refusedText)).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: words.signUp.again }));
    expect(again).toHaveBeenCalledOnce();
  });
});
