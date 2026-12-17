import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { SoonPage } from './SoonPage';

describe('SoonPage', () => {
  it('shows the section’s name as its title and says it is coming soon as the empty state’s bold title, in each language, and nothing else', () => {
    const english = draw(<SoonPage label="nav.usage" />);
    expect(screen.getByRole('heading', { level: 2, name: DICTIONARIES.en.nav.usage })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(DICTIONARIES.en.operator.soon);
    expect(english.container.querySelectorAll('button, a, input')).toHaveLength(0);
    english.unmount();

    draw(<SoonPage label="nav.activity" />, 'vi');
    expect(
      screen.getByRole('heading', { level: 2, name: DICTIONARIES.vi.nav.activity }),
    ).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(DICTIONARIES.vi.operator.soon);
  });
});
