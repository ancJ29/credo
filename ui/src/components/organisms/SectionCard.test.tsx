import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SectionCard } from './SectionCard';

describe('SectionCard', () => {
  it('draws its title and its content in a bordered section', () => {
    render(
      <MantineProvider env="test">
        <SectionCard icon={<svg />} title="Basics">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    const section = screen.getByRole('heading', { name: 'Basics' }).closest('section');
    expect(section).not.toBeNull();
    expect(section?.getAttribute('data-with-border')).toBe('true');
    expect(section?.textContent).toContain('Inside');
  });

  it('12: shows its icon in a grey tile and its title small, bold, in capitals', () => {
    render(
      <MantineProvider env="test">
        <SectionCard icon={<svg data-testid="glyph" />} title="Basics">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    const tile = screen.getByTestId('section-icon');
    expect(tile.getAttribute('style')).toContain('var(--mantine-color-gray-');
    expect(tile.contains(screen.getByTestId('glyph'))).toBe(true);
    const title = screen.getByRole('heading', { name: 'Basics', level: 3 });
    expect(title.getAttribute('style')).toContain('text-transform: uppercase');
    expect(title.getAttribute('style')).toContain('--title-fz: var(--mantine-font-size-xs)');
    expect(title.getAttribute('style')).toContain('font-weight: 700');
    expect(screen.getByText('Inside')).toBeTruthy();
  });
});
