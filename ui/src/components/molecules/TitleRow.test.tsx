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

  it('draws the way back as a chevron and the parent’s name, named by its full label, 44 px to press, and no heading where it has no title', () => {
    draw(
      <TitleRow back={{ to: '/staff', label: 'Back to staff', words: 'Staff' }} />,
      'en',
      '/staff/1',
    );

    const link = screen.getByRole('link', { name: 'Back to staff' });
    expect(link.getAttribute('href')).toBe('/staff');
    expect(link.textContent).toBe('Staff');
    expect(link.style.minHeight).toBe('44px');
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('a title beside its way back is a page title’s size (22 px) and the parent’s name stays', () => {
    draw(
      <TitleRow title="Add passkey" back={{ to: '/more', label: 'More', words: 'More' }} />,
      'en',
      '/passkey',
    );

    const title = screen.getByRole('heading', { level: 2, name: 'Add passkey' });
    expect(title.getAttribute('style') ?? '').not.toContain('--mantine-h1-font-size');
    expect(screen.getByRole('link', { name: 'More' }).textContent).toBe('More');
  });

  it('a long title keeps the parent’s name, whole and on one line, and takes a second line itself', () => {
    draw(
      <TitleRow
        title="Settings: Staff and their fields"
        back={{ to: '/settings', label: 'Settings', words: 'Settings' }}
      />,
      'en',
      '/settings/staff',
    );

    const link = screen.getByRole('link', { name: 'Settings' });
    expect(link.textContent).toBe('Settings');
    expect(link.style.whiteSpace).toBe('nowrap');
    expect(link.style.flexShrink).toBe('0');
    expect(screen.getByRole('heading', { name: 'Settings: Staff and their fields' })).toBeDefined();
    expect(screen.getByRole('heading').getAttribute('style') ?? '').not.toContain('line-clamp');
  });
});
