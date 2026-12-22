import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ToneBox } from './ToneBox';

describe('ToneBox', () => {
  it('sets the three tone variables of its colour, and keeps its role, class and marks', () => {
    render(
      <ToneBox tone="success" className="x" role="status" data={{ 'data-gap': 'exact' }}>
        Ok
      </ToneBox>,
    );

    const box = screen.getByRole('status');
    expect(box.className).toBe('x');
    expect(box.getAttribute('data-gap')).toBe('exact');
    const style = box.getAttribute('style') ?? '';
    expect(style).toContain('--tone-bg');
    expect(style).toContain('--tone-edge');
    expect(style).toContain('--tone-ink');
  });

  it('sets none given no tone or a name that is not one', () => {
    render(
      <>
        <ToneBox role="note">Plain</ToneBox>
        <ToneBox tone={'nothing' as never} role="status">
          Unknown
        </ToneBox>
      </>,
    );

    expect(screen.getByRole('note').getAttribute('style')).toBeNull();
    expect(screen.getByRole('status').getAttribute('style')).toBeNull();
  });
});
