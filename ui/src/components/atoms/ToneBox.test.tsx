import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { ToneBox } from './ToneBox';

describe('ToneBox', () => {
  it('draws its icon, its title and its line, and keeps the state for a reader of the page', () => {
    const { container } = draw(
      <ToneBox
        stepColour="success"
        icon={<svg data-icon="x" />}
        title="Delivered"
        line="Thanks"
        state="delivered"
      />,
    );
    expect(screen.getByText('Delivered')).not.toBeNull();
    expect(screen.getByText('Thanks')).not.toBeNull();
    expect(container.querySelector('[data-icon="x"]')).not.toBeNull();
    const box = container.querySelector('[data-part="status-box"]') as HTMLElement;
    expect(box.getAttribute('data-state')).toBe('delivered');
    expect(box.getAttribute('role')).toBeNull();
    expect(box.style.getPropertyValue('--tone-tint')).not.toBe('');
  });

  it('is announced as an alert where it is news, and draws no line where it has none', () => {
    draw(<ToneBox stepColour="danger" icon={<svg />} title="Unsent" alert />);
    expect(screen.getByRole('alert').textContent).toBe('Unsent');
  });
});
