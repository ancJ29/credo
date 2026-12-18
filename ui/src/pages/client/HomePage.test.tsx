import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { HomePage } from './HomePage';

describe('HomePage', () => {
  it('is titled Home and holds the one grey line of a page that holds nothing yet, at every width', () => {
    for (const width of ['phone', 'rows', 'wide'] as const) {
      atWidth(width);
      const { unmount } = draw(<HomePage />, 'en', '/home');
      expect(screen.getByRole('heading', { name: 'Home' })).toBeTruthy();
      expect(screen.getByText('Coming soon.')).toBeTruthy();
      unmount();
    }
  });
});
