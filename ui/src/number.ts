import { QUANTITY_MAX } from '@credo/shared';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

const formatters = new Map<string, Intl.NumberFormat>();
/** One formatter a language (and its grouping), made once. */
function formatterOf(language: string, grouped = true) {
  const key = `${language}|${grouped}`;
  let kept = formatters.get(key);
  if (!kept) {
    kept = new Intl.NumberFormat(language, { useGrouping: grouped });
    formatters.set(key, kept);
  }
  return kept;
}

/** A number as the language writes it, the same everywhere: `1.250.000` in Vietnamese, `1,250,000`
 * in English. The language's own code is the locale, as the screens wrote it before. */
export function numberOf(value: number, language: string) {
  return formatterOf(language).format(value);
}

/** A number as a quantity box holds it: the language's decimal mark and no thousands mark, so a key
 * typed or taken back leaves the figures as they were ("1250,5", never "1.250,5"). */
export function plainNumberOf(value: number, language: string) {
  return formatterOf(language, false).format(value);
}

/** A price in đồng without its unit, as a table's cell writes it: a number of the language, so a
 * price and a quantity group their thousands alike. `useMoney` adds the unit. */
export function priceOf(amount: number, language: string) {
  return numberOf(amount, language);
}

/** An amount in đồng as the language writes a number, with its unit. The same function until the language
 * changes, so that what is worked out with it can be kept. */
export function useMoney() {
  const { t, i18n } = useTranslation();
  const { language } = i18n;
  return useCallback(
    (amount: number) => t('orders.money', { amount: priceOf(amount, language) }),
    [t, language],
  );
}

/** The thousands mark and the decimal mark the language writes a number with. */
export function marksOf(language: string) {
  const parts = formatterOf(language).formatToParts(1000.5);
  const mark = (type: string) =>
    parts
      .filter((part) => part.type === type)
      .map((part) => part.value)
      .join('');
  return { group: mark('group'), decimal: mark('decimal') };
}

/** What a quantity box holds, read: nothing typed, a quantity, or text that is no quantity. */
export type TypedQuantity =
  { kind: 'none' } | { kind: 'bad' } | { kind: 'quantity'; value: number };

const NO_QUANTITY: TypedQuantity = { kind: 'bad' };

/** A quantity as a person types it, from a thousandth to `QUANTITY_MAX`, at most three figures after
 * the mark. The language's own decimal mark starts the part; the other mark is thousands where it is
 * set between groups of exactly three figures ("1.250" in Vietnamese is 1250) and else a decimal mark
 * too ("2.5" is 2,5), since a phone's number keys may offer only the point. Spaces are ignored, "05"
 * is 5 and "2," is 2. Anything else (a minus, a letter, two decimal marks, a fourth figure after the
 * mark, 0, above the most) is no quantity. */
export function quantityOf(text: string, language: string): TypedQuantity {
  const typed = text.replace(/\s/g, '');
  if (typed === '') return { kind: 'none' };
  const marks = marksOf(language);
  if (!/^[\d.,]+$/.test(typed)) return NO_QUANTITY;
  const own = (typed.match(new RegExp(`\\${marks.decimal}`, 'g')) ?? []).length;
  const other = (typed.match(new RegExp(`\\${marks.group}`, 'g')) ?? []).length;
  let whole: string;
  let part = '';
  if (own > 1) return NO_QUANTITY;
  if (own === 1) {
    const at = typed.indexOf(marks.decimal);
    whole = typed.slice(0, at);
    part = typed.slice(at + 1);
    // the other mark before the decimal one can only be thousands
    if (whole.includes(marks.group)) {
      if (!/^[1-9]\d{0,2}(?:[.,]\d{3})+$/.test(whole)) return NO_QUANTITY;
      whole = whole.replaceAll(marks.group, '');
    }
  } else if (other === 0) {
    whole = typed;
  } else if (/^[1-9]\d{0,2}(?:[.,]\d{3})+$/.test(typed)) {
    whole = typed.replaceAll(marks.group, '');
  } else if (other === 1) {
    const at = typed.indexOf(marks.group);
    whole = typed.slice(0, at);
    part = typed.slice(at + 1);
  } else {
    return NO_QUANTITY;
  }
  if (!/^\d*$/.test(whole) || !/^\d{0,3}$/.test(part) || (whole === '' && part === '')) {
    return NO_QUANTITY;
  }
  const value = Number(`${whole || '0'}.${part || '0'}`);
  return value < 0.001 || value > QUANTITY_MAX ? NO_QUANTITY : { kind: 'quantity', value };
}
