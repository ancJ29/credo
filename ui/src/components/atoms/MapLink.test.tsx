import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { MapLink } from './MapLink';

describe('a place’s map link', () => {
  it('is a link named “View map” that opens the url in a new tab, safely', () => {
    draw(<MapLink url="https://maps.app.goo.gl/x" />);

    const link = screen.getByRole('link', { name: DICTIONARIES.en.places.view });
    expect(link.getAttribute('href')).toBe('https://maps.app.goo.gl/x');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });
});
