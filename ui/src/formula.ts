import { DEFAULT_NUMBER_LANGUAGE } from './ownColumns';
import { dayIsValid, fieldValueIsValid, fieldValueToStore, type CustomField } from '@credo/shared';

/** The signs a condition may start with, `≠` `≥` `≤` being the same as `<>` `>=` `<=`. */
const SIGNS = ['>=', '<=', '<>', '≥', '≤', '≠', '=', '>', '<'] as const;
type Sign = '=' | '<>' | '>' | '<' | '>=' | '<=';
const PLAIN: Record<(typeof SIGNS)[number], Sign> = {
  '>=': '>=',
  '<=': '<=',
  '<>': '<>',
  '≥': '>=',
  '≤': '<=',
  '≠': '<>',
  '=': '=',
  '>': '>',
  '<': '<',
};
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** The joiners: both must hold, or either. Either word works in either language. */
const BOTH = ['và', 'and'];
const EITHER = ['hoặc', 'or'];

/** One condition: a sign and its operand, a day (`YYYY-MM-DD`) or a number; no operand, with `=` or `<>`, asks for the empty cells or the filled ones. */
type Condition = { sign: Sign; operand: string | number | null };

/** What a formula holds: one condition, or two joined by "both" or "either". */
export type Formula = { first: Condition; join?: { both: boolean; second: Condition } };

/** A formula read: what it holds (nothing for an empty box, which sets no filter), or that it is not understood. */
export type Parsed = { ok: true; formula: Formula | null } | { ok: false };

const BAD: Parsed = { ok: false };

/** A day written as the app writes it (`04/11/2026`, `4/11/2026`, `4 Nov 2026`) or as kept (`2026-11-04`), as the kept form; nothing for what is not a real day. */
function dayOperand(text: string) {
  const pad = (n: string) => n.padStart(2, '0');
  let day: string | null = null;
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const worded = /^(\d{1,2}) ([A-Za-z]{3,9}) (\d{4})$/.exec(text);
  if (slash) day = `${slash[3]}-${pad(slash[2])}-${pad(slash[1])}`;
  else if (worded) {
    const month = MONTHS.findIndex((name) => worded[2].toLowerCase().startsWith(name));
    if (month >= 0) day = `${worded[3]}-${pad(String(month + 1))}-${pad(worded[1])}`;
  } else day = text;
  return day !== null && dayIsValid(day) ? day : null;
}

/** One condition's text read for a field of the given kind; nothing when it is not understood. */
function conditionOf(text: string, field: CustomField, language: string): Condition | null {
  const sign = SIGNS.find((one) => text.startsWith(one));
  const rest = (sign ? text.slice(sign.length) : text).trim();
  const plain = sign ? PLAIN[sign] : '=';
  if (rest === '') return sign === '=' || sign === '<>' ? { sign: plain, operand: null } : null;
  if (field.kind === 'date') {
    const day = dayOperand(rest);
    return day === null ? null : { sign: plain, operand: day };
  }
  return fieldValueIsValid(field, rest, language)
    ? { sign: plain, operand: fieldValueToStore(field, rest, language) as number }
    : null;
}

/** A formula as typed, for a date or a number field: one condition, or two joined by "và"/"and" or "hoặc"/"or" with a space each side, any case. A bad one is not understood; an empty one holds nothing. */
export function parseFormula(
  typed: string,
  field: CustomField,
  language: string = DEFAULT_NUMBER_LANGUAGE,
): Parsed {
  const text = typed.normalize('NFC').trim();
  if (text === '') return { ok: true, formula: null };
  const joins = [...text.matchAll(/(?<=\s)(\p{L}+)(?=\s)/gu)].filter(({ 1: word }) =>
    [...BOTH, ...EITHER].includes(word.toLocaleLowerCase()),
  );
  if (joins.length > 1) return BAD;
  if (joins.length === 0) {
    const first = conditionOf(text, field, language);
    return first ? { ok: true, formula: { first } } : BAD;
  }
  const [join] = joins;
  const first = conditionOf(text.slice(0, join.index).trim(), field, language);
  const second = conditionOf(text.slice(join.index + join[0].length).trim(), field, language);
  return first && second
    ? {
        ok: true,
        formula: { first, join: { both: BOTH.includes(join[1].toLocaleLowerCase()), second } },
      }
    : BAD;
}

/** What a person's cell holds as the formula compares it: a real day as kept, a number; nothing for an empty cell or a value that is not of the kind. */
function cellOf(field: CustomField, stored: unknown, language: string): string | number | null {
  if (field.kind === 'number') {
    if (typeof stored === 'number') return stored;
    if (
      typeof stored === 'string' &&
      stored.trim() !== '' &&
      fieldValueIsValid(field, stored, language)
    )
      return fieldValueToStore(field, stored, language) as number;
    return null;
  }
  return typeof stored === 'string' && dayIsValid(stored) ? stored : null;
}

/** Whether one condition holds for a cell. As in Excel, an empty cell never passes a comparison; `<>` with an operand does pass it; `=` alone asks for the empty cells and `<>` alone for the filled ones. */
function conditionHolds({ sign, operand }: Condition, cell: string | number | null) {
  if (operand === null) return sign === '=' ? cell === null : cell !== null;
  if (cell === null) return sign === '<>';
  switch (sign) {
    case '=':
      return cell === operand;
    case '<>':
      return cell !== operand;
    case '>':
      return cell > operand;
    case '<':
      return cell < operand;
    case '>=':
      return cell >= operand;
    case '<=':
      return cell <= operand;
  }
}

/** Whether a person's stored value passes a formula. */
export function formulaHolds(
  { first, join }: Formula,
  field: CustomField,
  stored: unknown,
  language: string = DEFAULT_NUMBER_LANGUAGE,
) {
  const cell = cellOf(field, stored, language);
  const one = conditionHolds(first, cell);
  if (!join) return one;
  const two = conditionHolds(join.second, cell);
  return join.both ? one && two : one || two;
}
