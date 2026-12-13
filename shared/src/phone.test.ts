import { describe, expect, it } from 'vitest';
import {
  normalisePhone,
  phoneOfName,
  phoneIsValid,
  phoneKept,
  phoneShown,
  phoneTyped,
} from './phone';

describe('normalisePhone', () => {
  it('turns +84 into 0 and drops the signs', () => {
    expect(normalisePhone('+84 912 345 678')).toBe('0912345678');
    expect(normalisePhone('+84912345678')).toBe('0912345678');
    expect(normalisePhone('+ 84-912.345.678')).toBe('0912345678');
  });
  it('reads a 0 typed after +84 as the same 0', () => {
    expect(normalisePhone('+84 (0) 912 345 678')).toBe('0912345678');
  });
  it('drops dashes, spaces, dots, brackets', () => {
    expect(normalisePhone('0912-345-678')).toBe('0912345678');
    expect(normalisePhone('(0912) 345.678')).toBe('0912345678');
  });
  it('drops a plus that is not +84', () => {
    expect(normalisePhone('+0912345678')).toBe('0912345678');
    expect(normalisePhone('+85912')).toBe('85912');
  });
  it('never cuts: a number over 11 digits stays whole, so it is not valid', () => {
    expect(normalisePhone('0909 123 456 / 0283 123 4567')).toBe('090912345602831234567');
    expect(phoneIsValid(normalisePhone('0909 123 456 / 0283 123 4567'))).toBe(false);
  });
  it('keeps what does not start with 0 as digits', () => {
    expect(normalisePhone('912345678')).toBe('912345678');
    expect(normalisePhone('')).toBe('');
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

describe('phoneKept', () => {
  it('keeps the stored older form while the box still holds its digits, and sends the digits once they changed', () => {
    expect(phoneKept('0903111001', '0903 111 001')).toBe('0903 111 001');
    expect(phoneKept('0903111002', '0903 111 001')).toBe('0903111002');
    expect(phoneKept('', '')).toBe('');
  });
});

describe('phoneOfName', () => {
  it('reads a name with no letter that is a valid phone, in any form, as its digits', () => {
    for (const typed of [
      '0901234567',
      '0901 234 567',
      '0901-234-567',
      '090.123.4567',
      '(090) 123 4567',
      '+84 901 234 567',
      '+840901234567',
      ' 0901234567 ',
    ]) {
      expect(phoneOfName(typed), typed).toBe('0901234567');
    }
  });

  it('reads a name with a letter, one that is not a phone, or a code of digits too short as none', () => {
    for (const typed of [
      'root',
      '0901234567a',
      'a0901234567',
      'EMP-1',
      '12345',
      '',
      '901234567',
      '090123456789012',
    ]) {
      expect(phoneOfName(typed), typed).toBeNull();
    }
  });
});
