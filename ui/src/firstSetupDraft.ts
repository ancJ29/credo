import {
  alike,
  codesFor,
  FIRST_SETUP_MAX,
  type FirstSetupPlan,
  type Numbering,
  nextCode,
  numberIn,
  type PlannedCodes,
  savedColourSlots,
} from '@credo/shared';

/** What the first setup's screen stands on: the departments she is typing, the letters and digits of the
 * code, and what is needed to draw them, with no word of the screen's and no call. Every function takes
 * the draft and gives the next, so that a page keeps it as state and a test reads it alone. */

/** One department as she types it: a key of its own (the name changes as she types), its name and its
 * number of people, none for an empty box. */
type DraftRow = { key: string; name: string; count: number | null };

export type Draft = {
  rows: DraftRow[];
  /** The code's letters as typed, in capitals. */
  letters: string;
  digits: number;
  /** The names the dots are worked out from, by key: a name as it was when its box was last left, and
   * every name again at an add, a remove or an undo. A row with none has a grey ring. */
  settled: Record<string, string>;
  /** The department last taken away, and the place it was in, for the undo. */
  removed: { row: DraftRow; at: number } | null;
  /** The rows whose name box was left or pressed over: an empty name is said only for these. */
  left: string[];
  next: number;
};

/** The most digits a code takes, and the fewest. */
const DIGITS = { most: 8, fewest: 1 } as const;
/** The most people a box takes: the box's own three figures. */
const BOX_MAX = 999;
const LETTERS = /^[A-Z0-9-]{0,10}$/;

/** The draft she is first given: the suggested departments, each with no number, and the code as the
 * company has it now (credo's operator may have set another before she opened the app). */
export function startDraft(names: readonly string[], numbering: Numbering): Draft {
  const rows = names.map((name, at) => ({ key: `row${at}`, name, count: null }));
  return {
    rows,
    letters: numbering.prefix,
    digits: numbering.digits,
    settled: Object.fromEntries(rows.map(({ key, name }) => [key, name])),
    removed: null,
    left: [],
    next: rows.length,
  };
}

/** Every name as it stands, trimmed, for the rows that have one. */
const settle = (rows: readonly DraftRow[]) =>
  Object.fromEntries(
    rows.filter(({ name }) => name.trim() !== '').map(({ key, name }) => [key, name.trim()]),
  );

const edit = (draft: Draft, key: string, change: (row: DraftRow) => DraftRow): Draft => ({
  ...draft,
  rows: draft.rows.map((row) => (row.key === key ? change(row) : row)),
});

/** The name typed in a row's box: the dot stays where it was until the box is left. */
export const setName = (draft: Draft, key: string, name: string): Draft =>
  edit(draft, key, (row) => ({ ...row, name }));

/** A row's box left: its name settles, so its dot moves now, and an empty name may be said. */
export function leaveName(draft: Draft, key: string): Draft {
  const name = draft.rows.find((row) => row.key === key)!.name.trim();
  const { [key]: _was, ...rest } = draft.settled;
  return {
    ...draft,
    settled: name === '' ? rest : { ...rest, [key]: name },
    left: draft.left.includes(key) ? draft.left : [...draft.left, key],
  };
}

/** The number of a row: none, or a whole number up to what a box takes. */
export const setCount = (draft: Draft, key: string, count: number | null): Draft =>
  edit(draft, key, (row) => ({
    ...row,
    count: count === null ? null : Math.min(Math.max(Math.trunc(count), 0), BOX_MAX),
  }));

/** A department added at the end, with no name and no number, and a grey ring until its box is left. */
export function addRow(draft: Draft): Draft {
  const row = { key: `row${draft.next}`, name: '', count: null };
  const rows = [...draft.rows, row];
  return { ...draft, rows, settled: settle(rows), removed: null, next: draft.next + 1 };
}

/** A department taken away, asking nothing: it is kept to be put back, and the one removed before it is
 * given up. */
export function removeRow(draft: Draft, key: string): Draft {
  const at = draft.rows.findIndex((row) => row.key === key);
  const rows = draft.rows.filter((row) => row.key !== key);
  return {
    ...draft,
    rows,
    settled: settle(rows),
    removed: { row: draft.rows[at], at },
    left: draft.left.filter((one) => one !== key),
  };
}

/** The last removal put back where it was, with what was typed in it. */
export function undo(draft: Draft): Draft {
  if (!draft.removed) return draft;
  const { row, at } = draft.removed;
  const rows = [...draft.rows.slice(0, at), row, ...draft.rows.slice(at)];
  return { ...draft, rows, settled: settle(rows), removed: null };
}

/** Every name box counted as left, as the press does, so that each empty name is said. */
export const leaveAll = (draft: Draft): Draft => ({
  ...draft,
  left: draft.rows.map(({ key }) => key),
});

/** The letters of the code as typed: small letters become capitals, nothing else is changed, so that a
 * letter refused is still there to be read. */
export const setLetters = (draft: Draft, text: string): Draft => ({
  ...draft,
  letters: text.toUpperCase(),
});

/** The digits of the code, kept from one to eight. */
export const setDigits = (draft: Draft, digits: number): Draft => ({
  ...draft,
  digits: Math.min(Math.max(Math.trunc(digits), DIGITS.fewest), DIGITS.most),
});

/** The colour slot of each department's dot, by the row's key, as the server will give them (the same
 * rule, over the names as they were settled); none for a row that has no settled name. */
export function dotsOf(draft: Draft): Record<string, number | null> {
  const named = draft.rows.filter(({ key }) => key in draft.settled);
  const slots = savedColourSlots(
    named.map(({ key }) => ({ name: draft.settled[key] })),
    [],
  );
  const given = new Map(named.map(({ key }, at) => [key, slots[at].colourSlot]));
  return Object.fromEntries(draft.rows.map(({ key }) => [key, given.get(key) ?? null]));
}

/** What a row's name says is wrong: empty (only once its box was left, or the press tried), or held
 * already by an earlier row, capitals set aside. */
type NameFault = 'empty' | 'alike' | null;

/** What the draft comes to, and every refusal in it. */
export type Check = {
  departments: number;
  people: number;
  /** What the main button says: people, departments only, or none to make. */
  button: 'people' | 'departments' | 'start';
  names: Record<string, NameFault>;
  /** More people than one press makes. */
  over: boolean;
  /** A letter the codes refuse, or more than ten. */
  letters: boolean;
  /** No letters and one digit: a code of one character. */
  oneChar: boolean;
  /** The digits that would hold the last code, and the number of people with her it counts, where they do not now. */
  digits: { digits: number; count: number } | null;
  /** The codes as they will be, where the letters and the digits are fit to number by. */
  codes: PlannedCodes | null;
  /** The code the screen's one line on the codes says: hers where it is a number of the new format, else the first person's, or the first the format would give where nobody is made. */
  line: string | null;
  /** Whether anything is wrong that the main button must wait for, an empty name not yet said included. */
  blocked: boolean;
  /** Whether any refusal is said now, which the button's red line goes with. */
  said: boolean;
};

/** The draft read: the counts, each refusal and the codes. `was` is the format the company has now and
 * `ownerCode` her code, which decide whether hers follows the new letters; `held` is the codes of the people already there, besides her, whom the press leaves as they are. */
export function check(
  draft: Draft,
  was: Numbering,
  ownerCode: string,
  held: readonly string[],
): Check {
  const people = draft.rows.reduce((sum, { count }) => sum + (count ?? 0), 0);
  const twice = new Set(alike(draft.rows.map(({ name }) => name)));
  const names = Object.fromEntries(
    draft.rows.map(({ key, name }, at): [string, NameFault] => [
      key,
      twice.has(at) ? 'alike' : name.trim() === '' && draft.left.includes(key) ? 'empty' : null,
    ]),
  );
  const letters = !LETTERS.test(draft.letters);
  const oneChar = !letters && draft.letters.length + draft.digits < 2;
  const numbering = { prefix: draft.letters, digits: draft.digits };
  const codes = letters || oneChar ? null : codesFor(numbering, was, ownerCode, people, held);
  const line = codes
    ? numberIn(codes.owner, draft.letters) > 0
      ? codes.owner
      : (codes.first ?? nextCode(numbering, [codes.owner, ...held]))
    : null;
  const last = codes && people > 0 ? numberIn(codes.last!, draft.letters) : 0;
  const digits = codes && !codes.fits ? { digits: String(last).length, count: last } : null;
  const over = people > FIRST_SETUP_MAX;
  const emptyNames = draft.rows.some(({ name }) => name.trim() === '');
  const said =
    Object.values(names).some((fault) => fault !== null) ||
    over ||
    letters ||
    oneChar ||
    digits !== null;
  return {
    departments: draft.rows.length,
    people,
    button: people > 0 ? 'people' : draft.rows.length > 0 ? 'departments' : 'start',
    names,
    over,
    letters,
    oneChar,
    digits,
    codes,
    line,
    blocked: said || emptyNames,
    said,
  };
}

/** The request a press sends: the names trimmed, an empty box as nobody, the codes' format. */
export const planOf = (draft: Draft): FirstSetupPlan => ({
  departments: draft.rows.map(({ name, count }) => ({ name: name.trim(), people: count ?? 0 })),
  numbering: { prefix: draft.letters, digits: draft.digits },
});
