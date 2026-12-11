import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth, backToWide } from '../../../tests/width';
import { ValueBadge, ValueLine, valueLine } from './ValueBadge';
import classes from './ValueBadge.module.css';

afterEach(() => vi.restoreAllMocks());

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
});

describe('ValueBadge slot', () => {
  it('fills a department with its slot’s colour and white words, and a value with no slot keeps its hashed tone', () => {
    draw(
      <>
        <ValueBadge value="Kho" slot={3} />
        <ValueBadge value="Quản lý" />
      </>,
    );
    const department = screen.getByText('Kho').closest('.mantine-Badge-root') as HTMLElement;
    expect(department.getAttribute('style')).toContain('background: var(--credo-dept-3)');
    expect(department.getAttribute('style')).toContain('color: var(--mantine-color-white)');
    const position = screen.getByText('Quản lý').closest('.mantine-Badge-root') as HTMLElement;
    expect(position.getAttribute('style') ?? '').not.toContain('--credo-dept-');
  });

  it('lets a line take a department as its name and slot beside plain strings', () => {
    draw(<ValueLine text="HT" values={[{ name: 'Giao hàng', slot: 5 }, 'Quản lý', null]} />);
    expect(
      (screen.getByText('Giao hàng').closest('.mantine-Badge-root') as HTMLElement).getAttribute(
        'style',
      ),
    ).toContain('var(--credo-dept-5)');
    expect(screen.getByText('Quản lý')).toBeTruthy();
    expect(valueLine('', [{ name: 'Kho', slot: 1 }])).not.toBeNull();
  });
});

describe('ValueBadge whole', () => {
  it('keeps its whole word: its own stylesheet, not the line’s width', () => {
    draw(<ValueBadge value="Văn phòng" whole />);
    const badge = screen.getByText('Văn phòng').closest('.mantine-Badge-root') as HTMLElement;
    expect(badge.className).toContain(classes.root);
    expect(badge.style.flexShrink).toBe('');
    expect(badge.style.maxWidth).toBe('');
    expect(badge.querySelector('.mantine-Badge-label')?.className).toContain(classes.label);
  });
});

describe('ValueBadge on a phone', () => {
  it('draws plain case at the theme’s 12 px, and capitals on a PC', () => {
    atWidth('wide');
    const wide = draw(<ValueBadge value="Kế toán" />);
    const pc = wide.getByText('Kế toán').closest('.mantine-Badge-root') as HTMLElement;
    expect(pc.getAttribute('style')).not.toContain('text-transform');
    wide.unmount();
    atWidth('phone');
    draw(<ValueBadge value="Kế toán" />);
    const badge = screen.getByText('Kế toán').closest('.mantine-Badge-root') as HTMLElement;
    expect(badge.getAttribute('style')).toContain('text-transform: none');
    expect(badge.getAttribute('style')).toContain('font-size: var(--mantine-font-size-xs)');
    backToWide();
  });
});

describe('ValueLine', () => {
  it('wraps its badges onto a second line where they do not fit', () => {
    const { container } = draw(
      <ValueLine text="HT · NV-1" values={['Bộ phận chăm sóc khách hàng', 'Trưởng phòng']} />,
    );
    const line = container.firstElementChild as HTMLElement;
    expect(line.style.getPropertyValue('--group-wrap')).not.toBe('nowrap');
  });

  it('keys a department and a position of one name apart', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    draw(<ValueLine text="" values={['Kế toán', 'Kế toán']} />);
    expect(screen.getAllByText('Kế toán')).toHaveLength(2);
    expect(error).not.toHaveBeenCalled();
  });

  it('leaves the missing values out', () => {
    draw(<ValueLine text="HT" values={[null, 'Kế toán']} />);
    expect(screen.getAllByText('Kế toán')).toHaveLength(1);
  });
});

describe('valueLine', () => {
  it('draws nothing where a person has no words and no value', () => {
    expect(valueLine('', [null, null])).toBeNull();
  });

  it('draws the line for words alone or a value alone', () => {
    expect(valueLine('HT', [null])).not.toBeNull();
    expect(valueLine('', ['Kế toán'])).not.toBeNull();
  });
});
