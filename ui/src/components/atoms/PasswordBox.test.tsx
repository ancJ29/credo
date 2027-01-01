import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { PasswordBox } from './PasswordBox';

const user = userEvent.setup({ delay: null });

describe('PasswordBox', () => {
  it.each(['vi', 'en'] as const)('names its eye in the language shown, %s', async (language) => {
    draw(<PasswordBox label="Secret" defaultValue="abc" />, language);
    const eye = screen.getByRole('button', {
      name: DICTIONARIES[language].auth.showPassword,
      hidden: true,
    });
    const box = screen.getByLabelText<HTMLInputElement>('Secret');
    expect(box.type).toBe('password');

    await user.click(eye);

    expect(box.type).toBe('text');
    expect(eye.getAttribute('aria-pressed')).toBe('true');
  });

  it('says a new password’s rules with the box, beside what is wrong with it', () => {
    draw(<PasswordBox label="Secret" rules="Eight at least." error="Too short." />);
    const box = screen.getByLabelText<HTMLInputElement>('Secret');
    const said = box
      .getAttribute('aria-describedby')!
      .split(/ +/)
      .map((id) => document.getElementById(id)?.textContent);

    expect(said).toEqual(['Too short.', 'Eight at least.']);
  });
});
