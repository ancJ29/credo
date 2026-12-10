import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { SIZES, TONES } from '../../design-system/tokens';
import classes from './Tag.module.css';
import { Tag } from './Tag';

describe('Tag', () => {
  it('231 case 11: a tag draws its words light at the chip’s size, in the brand’s tone or its meaning’s', () => {
    draw(
      <>
        <Tag>Brand</Tag>
        <Tag meaning="success">Success</Tag>
        <Tag meaning="danger">Danger</Tag>
        <Tag meaning="warning">Warning</Tag>
        <Tag meaning="info">Info</Tag>
      </>,
    );

    const style = (name: string) => screen.getByText(name).closest('.mantine-Badge-root')!;
    for (const name of ['Brand', 'Success', 'Danger', 'Warning', 'Info']) {
      const badge = style(name);
      expect(badge.getAttribute('data-variant'), name).toBe('light');
      expect(badge.getAttribute('style'), name).toContain(`calc(${SIZES.chip / 16}rem`);
    }
    expect(style('Brand').getAttribute('style')).not.toMatch(
      /--mantine-color-(red|green|orange|gray)-/,
    );
    for (const [name, tone] of [
      ['Success', TONES.success],
      ['Danger', TONES.danger],
      ['Warning', TONES.warning],
      ['Info', TONES.info],
    ])
      expect(style(name).getAttribute('style'), name).toContain(`--mantine-color-${tone}-`);
  });

  it('draws a value apart from its words, in a span that keeps its own case', () => {
    draw(
      <Tag meaning="info" value="#2f7d6d">
        Own colour
      </Tag>,
    );

    const value = screen.getByText('#2f7d6d');
    expect(value.className).toContain(classes.value);
    expect(value.closest('.mantine-Badge-root')!.textContent).toBe('Own colour #2f7d6d');
  });

  it('keeps its words whole: no ellipsis, no squeezing by the row it stands in', () => {
    draw(<Tag>HÙNG</Tag>);

    const badge = screen.getByText('HÙNG').closest('.mantine-Badge-root')!;
    expect(badge.className).toContain(classes.root);
    expect(screen.getByText('HÙNG').className).toContain(classes.label);
  });
});
