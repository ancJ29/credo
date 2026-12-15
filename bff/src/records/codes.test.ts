import { describe, expect, it } from 'vitest';
import { counting, mustHoldCode, ROOT_CODE } from './codes';

const here = [
  { id: 'a', code: 'EMP-0001' },
  { id: 'b', code: 'EMP-0002' },
];

describe('the judgment of a code', () => {
  it('is refused where another record holds it, and `ROOT` for a person in any case, with a 409 marked code-taken', () => {
    expect(ROOT_CODE).toBe('ROOT');
    for (const [code, reserved] of [
      ['EMP-0002', false],
      ['ROOT', true],
    ] as const) {
      expect(() => mustHoldCode(here, here[0], code, { reserved }), code).toThrow(
        'That code is taken',
      );
    }
    try {
      mustHoldCode(here, here[0], 'EMP-0002');
    } catch (error) {
      expect(error).toMatchObject({ status: 409, extra: { details: 'code-taken' } });
    }
  });

  it('lets a record keep its own code, take a free one, and take `ROOT` where no person is the asker', () => {
    expect(() => mustHoldCode(here, here[0], 'EMP-0001', { reserved: true })).not.toThrow();
    expect(() => mustHoldCode(here, here[0], 'EMP-0009', { reserved: true })).not.toThrow();
    expect(() => mustHoldCode(here, here[0], 'ROOT')).not.toThrow();
  });
});

describe('the numbers given', () => {
  const numbering = { prefix: 'EMP-', digits: 4 };

  it('counts a freed code’s number, never lowers a number given, and leaves a code of another prefix at none', () => {
    expect(counting({ 'EMP-': 9, 'NV-': 1 }, numbering, 'EMP-0007')).toEqual({
      'EMP-': 9,
      'NV-': 1,
    });
    expect(counting({ 'EMP-': 3 }, numbering, 'EMP-0007')).toEqual({ 'EMP-': 7 });
    expect(counting(undefined, numbering, 'NV-1')).toEqual({ 'EMP-': 0 });
  });

  it('leaves the numbering where it is for a number of ten figures or more, a phone or an identity card', () => {
    expect(counting({ 'EMP-': 3 }, numbering, 'EMP-0901234567')).toEqual({ 'EMP-': 3 });
    expect(counting({ 'EMP-': 3 }, numbering, 'EMP-999999999')).toEqual({ 'EMP-': 3 });
    expect(counting({ 'EMP-': 3 }, numbering, 'EMP-999999998')).toEqual({ 'EMP-': 999999998 });
  });
});
