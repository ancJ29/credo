import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { atWidth } from '../../../tests/width';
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

  it('with no icon draws its title alone, no tile', () => {
    render(
      <MantineProvider env="test">
        <SectionCard title="Basics">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    expect(screen.queryByTestId('section-icon')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Basics', level: 3 })).toBeTruthy();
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

  it('a record’s section on a phone is plain: its title in small grey capitals over its content, no border, no tile', () => {
    atWidth('phone');
    render(
      <MantineProvider env="test">
        <SectionCard record icon={<svg />} title="Contact">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    const title = screen.getByRole('heading', { name: 'Contact', level: 3 });
    expect(title.getAttribute('style')).toContain('text-transform: uppercase');
    expect(title.closest('section')?.getAttribute('data-with-border')).toBeNull();
    expect(screen.queryByTestId('section-icon')).toBeNull();
    expect(screen.getByText('Inside')).toBeTruthy();
  });

  it('a record’s section from 768 is the card as any other', () => {
    render(
      <MantineProvider env="test">
        <SectionCard record icon={<svg />} title="Contact">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    expect(
      screen
        .getByRole('heading', { name: 'Contact' })
        .closest('section')
        ?.getAttribute('data-with-border'),
    ).toBe('true');
    expect(screen.getByTestId('section-icon')).toBeTruthy();
  });

  it('given `bare` on a phone, it is open with no title and ends with the register’s thin line', () => {
    atWidth('phone');
    render(
      <MantineProvider env="test">
        <SectionCard record collapsible bare icon={<svg />} title="Sign-in">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    expect(screen.queryByText('Sign-in')).toBeNull();
    expect(screen.getByText('Inside').closest('section')?.getAttribute('style')).toContain(
      'border-bottom: 1px solid var(--credo-border)',
    );
  });

  it('given `plain`, it is drawn plain at every width: no border, no tile, for a section inside a frame already', () => {
    render(
      <MantineProvider env="test">
        <SectionCard plain icon={<svg />} title="Contact">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    expect(
      screen
        .getByRole('heading', { name: 'Contact' })
        .closest('section')
        ?.getAttribute('data-with-border'),
    ).toBeNull();
    expect(screen.queryByTestId('section-icon')).toBeNull();
    expect(screen.getByText('Inside')).toBeTruthy();
  });
});
