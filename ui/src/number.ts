import {
  numberMarks,
  QUANTITY_MAX,
  readNumberText,
  toCollectOf,
  type DeliveryRequest,
} from '@credo/shared';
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

/** What a note has the driver collect, in words (`toCollectOf` gives the amount): its money, "no money" at 0, none where
 * the note holds no total. */
export function useCollectWords() {
  const { t } = useTranslation();
  const money = useMoney();
  return useCallback(
    (amount: number | undefined) =>
      amount === undefined ? undefined : amount > 0 ? money(amount) : t('myDeliveries.noCollect'),
    [money, t],
  );
}

/** What a note shows as money to collect: none on a cancelled note, which collects nothing (`toCollectOf` is the sums' own). */
export const toCollectShown = (note: Pick<DeliveryRequest, 'state' | 'total' | 'collect'>) =>
  note.state === 'cancelled' ? undefined : toCollectOf(note);

/** The thousands mark and the decimal mark the language writes a number with: the one rule of `@credo/shared`'s `numberMarks`. */
export const marksOf = numberMarks;

/** What a quantity box holds, read: nothing typed, a quantity, or text that is no quantity. */
export type TypedQuantity =
  { kind: 'none' } | { kind: 'bad' } | { kind: 'quantity'; value: number };

const NO_QUANTITY: TypedQuantity = { kind: 'bad' };

/** A quantity as a person types it, from a thousandth to `QUANTITY_MAX`, at most three figures after
 * the mark, read as every number of the app is (`readNumberText`: "1.250" in Vietnamese is 1250, "2.5"
 * is 2,5). A minus, 0 and a quantity above the most are no quantity. */
export function quantityOf(text: string, language: string): TypedQuantity {
  const read = readNumberText(text, language, { minus: false, decimals: 3 });
  if (read.kind === 'none') return read;
  if (read.kind === 'bad' || read.value < 0.001 || read.value > QUANTITY_MAX) return NO_QUANTITY;
  return { kind: 'quantity', value: read.value };
}

/** A box of the size grid, read: a 0 there is an empty box, as a person leaves a size out. */
export const cellOf = (text: string, language: string): TypedQuantity => {
  const read = readNumberText(text, language, { minus: false, decimals: 3 });
  return read.kind !== 'bad' && read.kind !== 'none' && read.value === 0
    ? { kind: 'none' }
    : quantityOf(text, language);
};

/** A quantity one press away: what the box holds one more (`by` 1) or one less (-1), in thousandths, so that 2,5
 * becomes 3,5; an empty box counts as 1. None where the box holds no quantity, where one less would be under 1 (a
 * line is taken away by its own press) and where one more passes `QUANTITY_MAX`. */
export function steppedQuantity(typed: TypedQuantity, by: 1 | -1): number | null {
  if (typed.kind === 'bad') return null;
  const thousandths = Math.round((typed.kind === 'none' ? 1 : typed.value) * 1000) + by * 1000;
  const next = thousandths / 1000;
  return (by < 0 && next < 1) || next > QUANTITY_MAX ? null : next;
}

/** A box of the grid one press away: as `steppedQuantity`, but an empty box counts as 0, so that one more gives 1, and
 * one less from 1 or under empties it (`''`). None where nothing can be done. */
export function steppedCell(typed: TypedQuantity, by: 1 | -1): number | '' | null {
  if (typed.kind === 'bad' || (typed.kind === 'none' && by < 0)) return null;
  const thousandths = Math.round((typed.kind === 'none' ? 0 : typed.value) * 1000) + by * 1000;
  const next = thousandths / 1000;
  if (next > QUANTITY_MAX) return null;
  return next <= 0 ? '' : next;
}
