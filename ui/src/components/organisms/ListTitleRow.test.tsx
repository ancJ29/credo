import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { ListTitleRow } from './ListTitleRow';

describe('ListTitleRow', () => {
  it('is the list’s title and one "+" at its end, named by the act’s words and leading to its address', () => {
    draw(<ListTitleRow title="Companies" add={{ label: 'Add a company', to: '/operator/new' }} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Companies' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Add a company' }).getAttribute('href')).toBe(
      '/operator/new',
    );
  });

  it('is a press where the act is one', async () => {
    const onClick = vi.fn();
    draw(<ListTitleRow title="Keys" add={{ label: 'Add a key', onClick }} />);

    await userEvent.click(screen.getByRole('button', { name: 'Add a key' }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('is the title alone where there is nothing to add', () => {
    draw(<ListTitleRow title="Orders" />);

    expect(screen.getByRole('heading', { level: 2, name: 'Orders' })).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('draws the way back it is given before the title', () => {
    draw(
      <ListTitleRow title="Products" back={{ to: '/more', label: 'More', words: 'More' }} />,
      'en',
      '/products',
    );

    expect(screen.getByRole('link', { name: 'More' }).getAttribute('href')).toBe('/more');
  });

  it('calm: the title row is the calm one, the title at the calm size', () => {
    draw(<ListTitleRow title="Staff" look="calm" add={{ label: 'Add', to: '/staff/new' }} />);

    expect(
      screen.getByRole('heading', { level: 2, name: 'Staff' }).getAttribute('style'),
    ).toContain('--credo-list-title-size');
  });
});
