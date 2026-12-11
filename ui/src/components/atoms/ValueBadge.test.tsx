import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { ValueBadge } from './ValueBadge';
import classes from './ValueBadge.module.css';

describe('ValueBadge', () => {
  it('is a span that never shrinks and is never wider than its line (break 3, later 4)', () => {
    draw(
      <p data-testid="para">
        <ValueBadge value="Kế toán" />
      </p>,
    );
    const badge = screen.getByText('Kế toán').closest('.mantine-Badge-root') as HTMLElement;
    expect(badge.tagName).toBe('SPAN');
    expect(screen.getByTestId('para').querySelector('div')).toBeNull();
    expect(badge.style.flexShrink).toBe('0');
    expect(badge.style.maxWidth).toBe('100%');
  });

  it('is a light tone, never solid: the brand’s light shade for the ground, the same for every value', () => {
    draw(
      <>
        <ValueBadge value="Chính thức" />
        <ValueBadge value="Thử việc" />
      </>,
    );
    for (const word of ['Chính thức', 'Thử việc']) {
      const badge = screen.getByText(word).closest('.mantine-Badge-root') as HTMLElement;
      expect(badge.getAttribute('data-variant')).toBe('light');
      expect(badge.getAttribute('style') ?? '').not.toContain('--credo-dept-');
    }
  });

  it('keeps its whole word: its own stylesheet, not the line’s width', () => {
    draw(<ValueBadge value="Văn phòng" whole />);
    const badge = screen.getByText('Văn phòng').closest('.mantine-Badge-root') as HTMLElement;
    expect(badge.className).toContain(classes.root);
    expect(badge.style.flexShrink).toBe('');
    expect(badge.style.maxWidth).toBe('');
    expect(badge.querySelector('.mantine-Badge-label')?.className).toContain(classes.label);
  });

  it('draws plain case at the theme’s 12 px at every width', () => {
    draw(<ValueBadge value="Kế toán" />);
    const badge = screen.getByText('Kế toán').closest('.mantine-Badge-root') as HTMLElement;
    expect(badge.getAttribute('style')).toContain('text-transform: none');
    expect(badge.getAttribute('style')).toContain('font-size: var(--mantine-font-size-xs)');
  });
});
