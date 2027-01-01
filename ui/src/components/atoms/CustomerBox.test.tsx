import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { CustomerBox } from './CustomerBox';

describe('CustomerBox', () => {
  it('draws the letters, the name, each line on its own and the acts under them', () => {
    const { container } = draw(
      <CustomerBox
        letters="VA"
        name="Van An"
        lines={['12 Le Loi', '0901 234 567']}
        acts={<button type="button">Map</button>}
      />,
    );
    expect(screen.getByText('VA').getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByText('Van An')).not.toBeNull();
    expect(screen.getByText('12 Le Loi')).not.toBeNull();
    expect(screen.getByText('0901 234 567')).not.toBeNull();
    const box = container.querySelector('[data-part="customer-card"]') as HTMLElement;
    expect(box.lastElementChild?.textContent).toBe('Map');
  });

  it('holds the run named `whole` on one line, and draws a line without it as before', () => {
    const drawn = (whole?: string) =>
      draw(
        <CustomerBox
          letters="VA"
          name="Van An"
          lines={['12 Le Loi · 0901 234 567']}
          whole={whole}
          acts={null}
        />,
      );
    const line = () => screen.getByText(/12 Le Loi/);
    const plain = drawn();
    expect(line().children).toHaveLength(0);
    plain.unmount();

    drawn('0901 234 567');
    expect(screen.getByText('0901 234 567').tagName).toBe('SPAN');
    expect(screen.getByText('0901 234 567').parentElement!.textContent).toBe(
      '12 Le Loi · 0901 234 567',
    );
  });
});
