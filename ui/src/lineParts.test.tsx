import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { lineParts } from './lineParts';

describe('lineParts', () => {
  it('joins the parts with " · ", each part one unbroken piece, the dot staying with the part before it', () => {
    const { container } = render(
      <p>{lineParts(['DH-261104-002', '3.500.000 đ', 'Đặng Hoài Nam'])}</p>,
    );
    expect(container.textContent).toBe('DH-261104-002 · 3.500.000 đ · Đặng Hoài Nam');
    const pieces = [...container.querySelectorAll('span')];
    expect(pieces.map((piece) => piece.textContent)).toEqual([
      'DH-261104-002 ·',
      '3.500.000 đ ·',
      'Đặng Hoài Nam',
    ]);
    expect(pieces.every((piece) => piece.style.whiteSpace === 'nowrap')).toBe(true);
  });

  it('takes a row’s class for its parts in place of the unbroken rule', () => {
    const { container } = render(<p>{lineParts(['DH-261104-002', 'Đặng Hoài Nam'], 'part')}</p>);
    const pieces = [...container.querySelectorAll('span')];
    expect(pieces.map((piece) => piece.outerHTML)).toEqual([
      '<span class="part">DH-261104-002 ·</span>',
      '<span class="part">Đặng Hoài Nam</span>',
    ]);
  });

  it('leaves out a part that is empty or missing, and draws one part alone with no dot', () => {
    const { container } = render(<p>{lineParts(['GH-261103-002', undefined, ''])}</p>);
    expect(container.textContent).toBe('GH-261103-002');
  });

  it('gives no line at all where no part is left, so a row draws its placeholder and no empty description', () => {
    expect(lineParts([])).toBeUndefined();
    expect(lineParts([undefined, ''])).toBeUndefined();
  });
});
