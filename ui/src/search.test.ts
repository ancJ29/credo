import { describe, expect, it } from 'vitest';
import { folded } from './search';

describe('the search fold', () => {
  it('folds case, accents and đ, so Vietnamese is found as it is typed with or without its marks', () => {
    expect(folded('Nguyễn Thị Đào')).toBe('nguyen thi dao');
    expect(folded('đặng')).toBe('dang');
    expect(folded('ĐẶNG')).toBe('dang');
    // a letter composed of two code points folds as one of one
    expect(folded('ba\u0309o')).toBe(folded('b\u1ea3o'));
  });
});
