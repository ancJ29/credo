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
});
