import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { Swatch } from './Swatch';

describe('Swatch', () => {
  it('is hidden from a reader and draws its colour at the size of its place', () => {
    const { container } = draw(<Swatch hue="#2f7d6d" place="palette" />);
    const swatch = container.querySelector('[data-size="palette"]') as HTMLElement;
    expect(swatch.getAttribute('aria-hidden')).toBe('true');
    expect(swatch.style.background).not.toBe('');
    expect(swatch.style.width).toBe('22px');
  });

  it('says its name to a reader when it has one, and holds what stands in it', () => {
    draw(
      <Swatch hue="#2f7d6d" place="tile" ink="#ffffff" label="Logo" className="own">
        A
      </Swatch>,
    );
    const mark = screen.getByRole('img', { name: 'Logo' });
    expect(mark.textContent).toBe('A');
    expect(mark.className).toContain('own');
  });

  it('grows the step with the text size', () => {
    const { container } = draw(<Swatch hue="#eee" place="step" />);
    expect((container.querySelector('[data-size="step"]') as HTMLElement).style.width).toContain(
      '--credo-scale',
    );
  });
});
