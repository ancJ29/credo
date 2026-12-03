import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { TitleRow } from './TitleRow';

describe('TitleRow', () => {
  it('draws the title as a level-2 heading at the list title’s size, and the acts it is given at the end', () => {
    draw(<TitleRow title="Staff" acts={<button type="button">Search</button>} />);

    const title = screen.getByRole('heading', { level: 2, name: 'Staff' });
    expect(title.getAttribute('style')).toContain('--title-fz: var(--mantine-h1-font-size)');
    expect(screen.getByRole('button', { name: 'Search' })).toBeDefined();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('draws the way back at its start as an icon link named by its words, and no heading where it has no title', () => {
    draw(<TitleRow back={{ to: '/staff', label: 'Back to staff' }} />, 'en', '/staff/1');

    expect(screen.getByRole('link', { name: 'Back to staff' }).getAttribute('href')).toBe('/staff');
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('given short words, the way back is a chevron and those words, named by its full label, 44 px to press', () => {
    draw(
      <TitleRow back={{ to: '/staff', label: 'Back to staff', words: 'Staff' }} />,
      'en',
      '/staff/1',
    );

    const link = screen.getByRole('link', { name: 'Back to staff' });
    expect(link.getAttribute('href')).toBe('/staff');
    expect(link.textContent).toBe('Staff');
    expect(link.style.minHeight).toBe('44px');
  });

  it('2, 3: a title beside its way back is a page title’s size (22 px) and keeps the parent’s name where both fit', () => {
    draw(
      <TitleRow title="Add passkey" back={{ to: '/more', label: 'More', words: 'More' }} />,
      'en',
      '/passkey',
    );

    const title = screen.getByRole('heading', { level: 2, name: 'Add passkey' });
    expect(title.getAttribute('style') ?? '').not.toContain('--mantine-h1-font-size');
    expect(screen.getByRole('link', { name: 'More' }).textContent).toBe('More');
  });

  it('3: where the parent’s name and the title would not fit 390 px the name is left out, the chevron alone, still 44 px and named by its label', () => {
    draw(
      <TitleRow
        title="Settings: Staff and their fields"
        back={{ to: '/settings', label: 'Settings', words: 'Settings' }}
      />,
      'en',
      '/settings/staff',
    );

    const link = screen.getByRole('link', { name: 'Settings' });
    expect(link.textContent).toBe('');
    expect(link.getAttribute('href')).toBe('/settings');
    expect(link.querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Settings: Staff and their fields' })).toBeDefined();
  });

  it('3: a way back with no title of its own keeps the parent’s name', () => {
    draw(<TitleRow back={{ to: '/more', label: 'More', words: 'More' }} />, 'en', '/passkey');

    expect(screen.getByRole('link', { name: 'More' }).textContent).toBe('More');
  });
});
