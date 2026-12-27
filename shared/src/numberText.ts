// One rule for a number as a person types it, in a quantity box, in a company's own number field and
// in a cell of an Excel file: the language's own decimal mark, and the other mark either thousands
// or decimal, by where it stands.

const marks = new Map<string, { group: string; decimal: string }>();

/** The thousands mark and the decimal mark the language writes a number with. */
export function numberMarks(language: string) {
  let kept = marks.get(language);
  if (!kept) {
    const parts = new Intl.NumberFormat(language).formatToParts(1000.5);
    const mark = (type: string) =>
      parts
        .filter((part) => part.type === type)
        .map((part) => part.value)
        .join('');
    kept = { group: mark('group'), decimal: mark('decimal') };
    marks.set(language, kept);
  }
  return kept;
}

/** What a box holds, read: nothing typed, text that is no number, or a number. */
export type TypedNumber = { kind: 'none' } | { kind: 'bad' } | { kind: 'number'; value: number };

const BAD: TypedNumber = { kind: 'bad' };

/** What a number may be: a minus before it, and how many figures after the mark. */
export type NumberRule = { minus: boolean; decimals: number };

/**
 * A number as a person types it. The language's own decimal mark starts the part; the other mark is
 * thousands where it is set between groups of exactly three figures ("1.250" in Vietnamese is 1250,
 * "1,250" in English) and else a decimal mark too ("2.5" is 2,5), since a phone's number keys may offer
 * only the point. Spaces are ignored, "05" is 5 and "2," is 2. Anything else (a letter, two decimal
 * marks, more figures after the mark than the rule allows, a minus where the rule has none) is no
 * number. Zero is a number: a range is the caller's.
 */
export function readNumberText(text: string, language: string, rule: NumberRule): TypedNumber {
  let typed = text.replace(/\s/g, '');
  const negative = rule.minus && typed.startsWith('-');
  if (negative) typed = typed.slice(1);
  if (typed === '') return negative ? BAD : { kind: 'none' };
  const { group, decimal } = numberMarks(language);
  if (!/^[\d.,]+$/.test(typed)) return BAD;
  const own = (typed.match(new RegExp(`\\${decimal}`, 'g')) ?? []).length;
  const other = (typed.match(new RegExp(`\\${group}`, 'g')) ?? []).length;
  let whole: string;
  let part = '';
  if (own > 1) return BAD;
  if (own === 1) {
    const at = typed.indexOf(decimal);
    whole = typed.slice(0, at);
    part = typed.slice(at + 1);
    // the other mark before the decimal one can only be thousands
    if (whole.includes(group)) {
      if (!/^[1-9]\d{0,2}(?:[.,]\d{3})+$/.test(whole)) return BAD;
      whole = whole.replaceAll(group, '');
    }
  } else if (other === 0) {
    whole = typed;
  } else if (/^[1-9]\d{0,2}(?:[.,]\d{3})+$/.test(typed)) {
    whole = typed.replaceAll(group, '');
  } else if (other === 1) {
    const at = typed.indexOf(group);
    whole = typed.slice(0, at);
    part = typed.slice(at + 1);
  } else {
    return BAD;
  }
  if (!/^\d*$/.test(whole) || !/^\d*$/.test(part) || part.length > rule.decimals) return BAD;
  if (whole === '' && part === '') return BAD;
  const value = Number(`${whole || '0'}.${part || '0'}`);
  if (!Number.isFinite(value)) return BAD;
  return { kind: 'number', value: negative && value !== 0 ? -value : value };
}

/** A number as a box holds it, so that reading the box again gives the same number: the language's
 * decimal mark and no thousands mark ("1,5" in Vietnamese, never "1.500" for 1.5: a year or a code is
 * never grouped). */
export function writeNumberText(value: number, language: string) {
  return String(value).replace('.', numberMarks(language).decimal);
}

/** The largest quantity a line holds, and the largest ready number of one. */
export const QUANTITY_MAX = 100_000;
