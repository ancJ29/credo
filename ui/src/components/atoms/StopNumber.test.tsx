import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { StopNumber } from './StopNumber';

const words = DICTIONARIES.en;

describe('the number of a stop', () => {
  it('is named as the stop it is', () => {
    draw(<StopNumber n={3} />);
    expect(
      screen.getByRole('img', { name: words.stops.number.replace('{{n}}', '3') }).textContent,
    ).toBe('3');
  });

  it('is a dot nobody hears for a delivery with no place in the order', () => {
    const { container } = draw(<StopNumber />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(container.querySelector('[aria-hidden]')!.textContent).toBe('·');
  });
});
