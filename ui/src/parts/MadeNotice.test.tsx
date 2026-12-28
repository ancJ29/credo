import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { MadeNotice } from './MadeNotice';

const words = DICTIONARIES.en;

describe('what the first setup made, said above the staff list', () => {
  it('names the departments and the people, leads to naming them, and closes by its cross', async () => {
    const onClose = vi.fn();
    draw(<MadeNotice made={{ departments: 2, people: 3 }} onClose={onClose} />);

    expect(screen.getByText(words.firstSetup.madeNext)).toBeTruthy();
    expect(screen.getByRole('link', { name: words.firstSetup.nameThem }).getAttribute('href')).toBe(
      '/staff/names',
    );
    await userEvent.click(screen.getByRole('button', { name: words.parts.close }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('says the departments alone where no person was made, with no way to name anyone', () => {
    draw(<MadeNotice made={{ departments: 1, people: 0 }} onClose={vi.fn()} />);

    const one = words.firstSetup.departmentsOfOne.replace('{{count}}', '1');
    expect(
      screen.getByText(words.firstSetup.madeDepartments.replace('{{departments}}', one)),
    ).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
