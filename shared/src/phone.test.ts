import { describe, expect, it } from 'vitest';
import {
  normalizePhone,
  phoneFits,
  phoneIsValid,
  phoneKept,
  phoneShown,
  phoneTyped,
} from './phone';

describe('normalizePhone', () => {
  it('turns +84 into 0 and drops the signs', () => {
    expect(normalizePhone('+84 912 345 678')).toBe('0912345678');
    expect(normalizePhone('+84912345678')).toBe('0912345678');
    expect(normalizePhone('+ 84-912.345.678')).toBe('0912345678');
  });
  it('reads a 0 typed after +84 as the same 0', () => {
    expect(normalizePhone('+84 (0) 912 345 678')).toBe('0912345678');
  });
  it('drops dashes, spaces, dots, brackets', () => {
    expect(normalizePhone('0912-345-678')).toBe('0912345678');
    expect(normalizePhone('(0912) 345.678')).toBe('0912345678');
  });
  it('drops a plus that is not +84', () => {
    expect(normalizePhone('+0912345678')).toBe('0912345678');
    expect(normalizePhone('+85912')).toBe('85912');
  });
  it('never cuts: a number over 11 digits stays whole, so it is not valid', () => {
    expect(normalizePhone('0909 123 456 / 0283 123 4567')).toBe('090912345602831234567');
    expect(phoneIsValid(normalizePhone('0909 123 456 / 0283 123 4567'))).toBe(false);
  });
  it('keeps what does not start with 0 as digits', () => {
    expect(normalizePhone('912345678')).toBe('912345678');
    expect(normalizePhone('')).toBe('');
  });
});

describe('phoneTyped', () => {
  it('keeps +84 while it is typed by hand, then turns it into 0', () => {
    expect(phoneTyped('+')).toBe('+');
    expect(phoneTyped('+8')).toBe('+8');
    expect(phoneTyped('+84')).toBe('0');
    expect(phoneTyped('+849')).toBe('09');
  });
  it('stops the box at 11 digits', () => {
    expect(phoneTyped('0912345678901234')).toBe('09123456789');
    expect(phoneTyped('+84 912 345 678 901 234')).toBe('09123456789');
  });
  it('normalizes a paste', () => {
    expect(phoneTyped('+84 912 345 678')).toBe('0912345678');
    expect(phoneTyped('0912-345-678')).toBe('0912345678');
  });
});

describe('phoneIsValid', () => {
  it('takes 10 or 11 digits from 0', () => {
    expect(phoneIsValid('0912345678')).toBe(true);
    expect(phoneIsValid('02434567890')).toBe(true);
  });
  it('refuses too short, too long and not from 0', () => {
    expect(phoneIsValid('091234567')).toBe(false);
    expect(phoneIsValid('091234567890')).toBe(false);
    expect(phoneIsValid('9123456789')).toBe(false);
    expect(phoneIsValid('')).toBe(false);
  });
});

describe('phoneShown', () => {
  it('shows 4-3-rest', () => {
    expect(phoneShown('0912345678')).toBe('0912-345-678');
    expect(phoneShown('0312345678')).toBe('0312-345-678');
    expect(phoneShown('02434567890')).toBe('0243-456-7890');
  });
  it('reads older stored forms', () => {
    expect(phoneShown('0903 111 001')).toBe('0903-111-001');
    expect(phoneShown('+84 903 111 001')).toBe('0903-111-001');
    expect(phoneShown('0912-345-678')).toBe('0912-345-678');
  });
  it('shows a number that is not valid as its digits', () => {
    expect(phoneShown('091 234')).toBe('091234');
    expect(phoneShown('912345678')).toBe('912345678');
    expect(phoneShown('')).toBe('');
    expect(phoneShown('0909 123 456 / 0283 123 4567')).toBe('090912345602831234567');
  });
});

describe('phoneFits', () => {
  it('takes an empty box and a valid phone only', () => {
    expect(phoneFits('')).toBe(true);
    expect(phoneFits('0912345678')).toBe(true);
    expect(phoneFits('0912')).toBe(false);
  });
});

describe('phoneKept', () => {
  it('keeps the stored older form while the box still holds its digits, and sends the digits once they changed', () => {
    expect(phoneKept('0903111001', '0903 111 001')).toBe('0903 111 001');
    expect(phoneKept('0903111002', '0903 111 001')).toBe('0903111002');
    expect(phoneKept('', '')).toBe('');
  });
});
