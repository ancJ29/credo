import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { ValueBadge, ValueLine, valueLine } from './ValueBadge';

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

describe('ValueLine', () => {
  it('wraps its badges onto a second line where they do not fit (break 3)', () => {
    const { container } = draw(
      <ValueLine text="HT · NV-1" values={['Bộ phận chăm sóc khách hàng', 'Trưởng phòng']} />,
    );
    const line = container.firstElementChild as HTMLElement;
    expect(line.style.getPropertyValue('--group-wrap')).not.toBe('nowrap');
  });

  it('keys a department and a position of one name apart (later 5)', () => {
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
  it('draws nothing where a person has no words and no value (later 6)', () => {
    expect(valueLine('', [null, null])).toBeNull();
  });

  it('draws the line for words alone or a value alone', () => {
    expect(valueLine('HT', [null])).not.toBeNull();
    expect(valueLine('', ['Kế toán'])).not.toBeNull();
  });
});
