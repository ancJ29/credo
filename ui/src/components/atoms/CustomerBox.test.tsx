import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { CustomerBox } from './CustomerBox';

describe('CustomerBox', () => {
  it('draws the letters, the name, each line and the press at the end', () => {
    draw(
      <CustomerBox
        letters="VA"
        name="Van An"
        lines={['0901 234 567 · 12 Le Loi']}
        end={<button type="button">Call</button>}
      />,
    );
    expect(screen.getByText('VA').getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByText('Van An')).not.toBeNull();
    expect(screen.getByText('0901 234 567 · 12 Le Loi')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Call' })).not.toBeNull();
  });

  it('is drawn whole where it has acts: each line on its own, the acts under them', () => {
    const { container } = draw(
      <CustomerBox
        letters="VA"
        name="Van An"
        lines={['12 Le Loi', '0901 234 567']}
        acts={<button type="button">Map</button>}
      />,
    );
    expect(screen.getByText('12 Le Loi')).not.toBeNull();
    expect(screen.getByText('0901 234 567')).not.toBeNull();
    const box = container.querySelector('[data-part="customer-card"]') as HTMLElement;
    expect(box.lastElementChild?.textContent).toBe('Map');
  });
});
