import { DEFAULT_NUMBERING, savedColourSlots } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import {
  addRow,
  check,
  type Draft,
  dotsOf,
  leaveAll,
  leaveName,
  planOf,
  removeRow,
  setCount,
  setDigits,
  setLetters,
  setName,
  startDraft,
  undo,
} from './firstSetupDraft';

const NAMES = ['Văn phòng', 'Kho', 'Giao nhận'];
const fresh = () => startDraft(NAMES, DEFAULT_NUMBERING);
const keys = (draft: Draft) => draft.rows.map(({ key }) => key);
const asked = (draft: Draft, ownerCode = 'NV-001', held: string[] = []) =>
  check(draft, DEFAULT_NUMBERING, ownerCode, held);
/** The draft with each row given its number, in order. */
const counted = (draft: Draft, ...counts: (number | null)[]) =>
  counts.reduce((held, count, at) => setCount(held, keys(held)[at], count), draft);

describe('the first look', () => {
  it('starts from the format the company has now, an operator’s USR- with four digits as it is', () => {
    const draft = startDraft(NAMES, { prefix: 'USR-', digits: 4 });

    expect([draft.letters, draft.digits]).toEqual(['USR-', 4]);
    expect(planOf(draft).numbering).toEqual({ prefix: 'USR-', digits: 4 });
  });

  it('holds the three suggestions with no number, the code as every company starts, and nothing removed or left', () => {
    const draft = fresh();

    expect(draft.rows.map(({ name, count }) => [name, count])).toEqual(
      NAMES.map((name) => [name, null]),
    );
    expect([draft.letters, draft.digits]).toEqual(['NV-', 3]);
    expect([draft.removed, draft.left]).toEqual([null, []]);
    const seen = asked(draft);
    expect(seen).toMatchObject({
      departments: 3,
      people: 0,
      button: 'departments',
      blocked: false,
      said: false,
    });
    expect(seen.codes).toEqual({ owner: 'NV-001', first: null, last: null, fits: true });
  });

  it('gives the dots the colours the server will give the same names, in order', () => {
    const draft = fresh();
    const slots = savedColourSlots(
      NAMES.map((name) => ({ name })),
      [],
    ).map((one) => one.colourSlot);

    expect(keys(draft).map((key) => dotsOf(draft)[key])).toEqual(slots);
  });
});

describe('the numbers', () => {
  it('takes none as nobody, counts each box, and keeps a box between nought and what a box takes, whole', () => {
    let draft = counted(fresh(), 4, null, 5);
    expect(asked(draft).people).toBe(9);
    draft = setCount(draft, keys(draft)[0], -3);
    expect(draft.rows[0].count).toBe(0);
    draft = setCount(draft, keys(draft)[0], 12.7);
    expect(draft.rows[0].count).toBe(12);
    draft = setCount(draft, keys(draft)[0], 5000);
    expect(draft.rows[0].count).toBe(999);
    draft = setCount(draft, keys(draft)[0], null);
    expect(draft.rows[0].count).toBeNull();
  });

  it('the button says the people, then the departments alone, then to start', () => {
    expect(asked(counted(fresh(), 4, 5, 1)).button).toBe('people');
    expect(asked(fresh()).button).toBe('departments');
    const none = keys(fresh()).reduce((held, key) => removeRow(held, key), fresh());
    expect(asked(none)).toMatchObject({ button: 'start', departments: 0, people: 0 });
  });

  it('holds 100 people and refuses 101, said at once and held back from the press', () => {
    expect(asked(counted(fresh(), 50, 50, null))).toMatchObject({ over: false, blocked: false });
    const over = asked(counted(fresh(), 50, 51, null));
    expect(over).toMatchObject({ over: true, said: true, blocked: true, people: 101 });
  });
});

describe('the names', () => {
  it('holds two names alike with capitals and spaces set aside, said on the later one at once', () => {
    let draft = fresh();
    draft = setName(draft, keys(draft)[2], '  kho ');

    const seen = asked(draft);

    expect(seen.names).toEqual({ row0: null, row1: null, row2: 'alike' });
    expect(seen).toMatchObject({ said: true, blocked: true });
  });

  it('says an empty name only once its box is left or the press tried, and holds the button back before', () => {
    let draft = fresh();
    draft = setName(draft, 'row1', '   ');

    const quiet = asked(draft);
    expect(quiet.names.row1).toBeNull();
    expect(quiet).toMatchObject({ said: false, blocked: true });

    const left = asked(leaveName(draft, 'row1'));
    expect(left.names.row1).toBe('empty');
    expect(left).toMatchObject({ said: true, blocked: true });
    // leaving it again counts it once
    expect(leaveName(leaveName(draft, 'row1'), 'row1').left).toEqual(['row1']);

    const pressed = asked(leaveAll(draft));
    expect(pressed.names).toEqual({ row0: null, row1: 'empty', row2: null });
  });

  it('leaving a box with a name does not say it empty', () => {
    const draft = leaveName(setName(fresh(), 'row0', 'Điều hành'), 'row0');
    expect(asked(draft).names.row0).toBeNull();
    expect(draft.settled.row0).toBe('Điều hành');
  });
});

describe('the dots', () => {
  it('never moves while a name is typed, moves when its box is left, and a new row has a grey ring until then', () => {
    let draft = fresh();
    const before = dotsOf(draft);

    draft = setName(draft, 'row1', 'Kế toán');
    expect(dotsOf(draft)).toEqual(before);
    draft = leaveName(draft, 'row1');
    const after = dotsOf(draft);
    expect(after.row1).toBe(
      savedColourSlots(
        ['Văn phòng', 'Kế toán', 'Giao nhận'].map((name) => ({ name })),
        [],
      )[1].colourSlot,
    );

    draft = addRow(draft);
    expect(dotsOf(draft).row3).toBeNull();
    draft = leaveName(setName(draft, 'row3', 'Kho'), 'row3');
    expect(dotsOf(draft).row3).not.toBeNull();
  });

  it('works every name out again at an add, a remove and an undo', () => {
    let draft = setName(fresh(), 'row1', 'Kế toán');
    expect(draft.settled.row1).toBe('Kho');

    draft = addRow(draft);
    expect(draft.settled.row1).toBe('Kế toán');
    expect(draft.settled.row3).toBeUndefined();
    draft = setName(draft, 'row2', 'Vận chuyển');
    draft = removeRow(draft, 'row0');
    expect(draft.settled.row2).toBe('Vận chuyển');
    draft = setName(draft, 'row2', 'Khác');
    draft = undo(draft);
    expect(draft.settled.row2).toBe('Khác');
  });

  it('gives a name emptied no dot and leaves the others as they were settled', () => {
    const draft = leaveName(setName(fresh(), 'row1', ''), 'row1');
    expect(dotsOf(draft).row1).toBeNull();
    expect(dotsOf(draft).row0).not.toBeNull();
  });
});

describe('the rows added and taken away', () => {
  it('adds one with no name and no number at the end, each with a key of its own', () => {
    const draft = addRow(addRow(fresh()));
    expect(draft.rows.slice(3)).toEqual([
      { key: 'row3', name: '', count: null },
      { key: 'row4', name: '', count: null },
    ]);
  });

  it('takes one away asking nothing, and puts it back where it was with what was typed in it', () => {
    let draft = counted(fresh(), 4, 5, 1);
    draft = leaveName(draft, 'row1');
    draft = removeRow(draft, 'row1');
    expect(draft.rows.map(({ name }) => name)).toEqual(['Văn phòng', 'Giao nhận']);
    expect(draft.removed).toMatchObject({ at: 1, row: { name: 'Kho', count: 5 } });
    expect(draft.left).toEqual([]);

    draft = undo(draft);

    expect(draft.rows.map(({ name, count }) => [name, count])).toEqual([
      ['Văn phòng', 4],
      ['Kho', 5],
      ['Giao nhận', 1],
    ]);
    expect(draft.removed).toBeNull();
  });

  it('can undo only the last removal: the one before is given up, and an undo with nothing removed changes nothing', () => {
    let draft = removeRow(removeRow(fresh(), 'row0'), 'row1');
    draft = undo(draft);
    expect(draft.rows.map(({ name }) => name)).toEqual(['Kho', 'Giao nhận']);
    expect(undo(draft)).toBe(draft);
  });

  it('an add after a removal gives the removal up', () => {
    const draft = addRow(removeRow(fresh(), 'row0'));
    expect(draft.removed).toBeNull();
  });
});

describe('the code', () => {
  it('turns small letters into capitals as she types and keeps a letter refused where she can read it', () => {
    const draft = setLetters(fresh(), 'nvđ-');
    expect(draft.letters).toBe('NVĐ-');
    expect(asked(draft)).toMatchObject({ letters: true, blocked: true, said: true, codes: null });
  });

  it('refuses more than ten letters, and takes digits and hyphens', () => {
    expect(asked(setLetters(fresh(), 'ABCDEFGHIJK')).letters).toBe(true);
    expect(asked(setLetters(fresh(), 'A1-B2')).letters).toBe(false);
  });

  it('keeps the digits from one to eight', () => {
    expect([0, 3, 9, 4.9].map((digits) => setDigits(fresh(), digits).digits)).toEqual([1, 3, 8, 4]);
  });

  it('refuses no letters with one digit, a code of one character', () => {
    const draft = setDigits(setLetters(fresh(), ''), 1);
    expect(asked(draft)).toMatchObject({ oneChar: true, said: true, blocked: true, codes: null });
    expect(asked(setDigits(draft, 2)).oneChar).toBe(false);
    expect(asked(setLetters(setDigits(draft, 1), 'N')).oneChar).toBe(false);
  });

  it('follows her number to the new format: USR- and four digits are USR-0001 for her, USR-0002 to USR-0011 for ten', () => {
    const draft = setDigits(setLetters(counted(fresh(), 4, 5, 1), 'USR-'), 4);

    expect(asked(draft).codes).toEqual({
      owner: 'USR-0001',
      first: 'USR-0002',
      last: 'USR-0011',
      fits: true,
    });
    expect(asked(draft).digits).toBeNull();
  });

  it('keeps a word of her own and numbers the people from one', () => {
    const draft = setDigits(setLetters(counted(fresh(), 3, null, null), 'USR-'), 4);

    expect(asked(draft, 'CHU').codes).toEqual({
      owner: 'CHU',
      first: 'USR-0001',
      last: 'USR-0003',
      fits: true,
    });
  });

  it('goes on after the codes of the people already there, theirs left as they are', () => {
    const draft = setDigits(setLetters(counted(fresh(), 4, 5, 1), 'USR-'), 4);

    expect(asked(draft, 'NV-001', ['NV-002', 'NV-003']).codes).toEqual({
      owner: 'USR-0001',
      first: 'USR-0002',
      last: 'USR-0011',
      fits: true,
    });
    expect(asked(draft, 'NV-001', ['USR-0050']).codes).toMatchObject({
      first: 'USR-0051',
      last: 'USR-0060',
    });
  });

  it('says the first person’s code on the code line where hers is a word of her own and two are there', () => {
    const draft = setDigits(setLetters(counted(fresh(), 3, null, null), 'USR-'), 4);

    expect(asked(draft, 'CHU', ['USR-0001', 'USR-0002']).line).toBe('USR-0003');
    // nobody to make: the first the format would give after the others
    expect(asked(setDigits(setLetters(fresh(), 'USR-'), 4), 'CHU', ['USR-0004']).line).toBe(
      'USR-0005',
    );
  });

  it('says the next free code, never hers, where hers is a number of the format', () => {
    expect(asked(fresh()).line).toBe('NV-002');
    expect(asked(fresh(), 'NV-001', ['NV-002']).line).toBe('NV-003');
    expect(asked(counted(fresh(), 2, null, null), 'NV-001', ['NV-002']).line).toBe('NV-003');
  });

  it('judges the digits over the people already there: 96 under two with two there fit, 97 do not', () => {
    const two = (people: number) => setDigits(counted(fresh(), people, null, null), 2);
    const held = ['NV-002', 'NV-003'];

    expect(
      asked(setLetters(two(96), 'USR-'), 'NV-001', ['USR-0002', 'USR-0003']).digits,
    ).toBeNull();
    expect(asked(setLetters(two(97), 'USR-'), 'NV-001', ['USR-0002', 'USR-0003']).digits).toEqual({
      digits: 3,
      count: 100,
    });
    // the same format: their numbers count too
    expect(asked(two(96), 'NV-001', held).digits).toBeNull();
    expect(asked(two(97), 'NV-001', held).digits).toEqual({ digits: 3, count: 100 });
  });

  it('says the digits that hold 99 people under two, with her the 100th: three digits for 100 people', () => {
    const draft = setDigits(counted(fresh(), 99, null, null), 2);

    const seen = asked(draft);

    expect(seen.digits).toEqual({ digits: 3, count: 100 });
    expect(seen).toMatchObject({ said: true, blocked: true });
    expect(asked(setDigits(counted(fresh(), 98, null, null), 2)).digits).toBeNull();
  });

  it('says the digits for ten people under one: 11 people need two', () => {
    const seen = asked(setDigits(counted(fresh(), 10, null, null), 1));
    expect(seen.digits).toEqual({ digits: 2, count: 11 });
  });
});

describe('what a press sends', () => {
  it('is the names trimmed, an empty box as nobody, and the format as typed', () => {
    let draft = setName(counted(fresh(), 4, null, 1), 'row0', '  Văn phòng ');
    draft = setDigits(setLetters(draft, 'usr-'), 4);

    expect(planOf(draft)).toEqual({
      departments: [
        { name: 'Văn phòng', people: 4 },
        { name: 'Kho', people: 0 },
        { name: 'Giao nhận', people: 1 },
      ],
      numbering: { prefix: 'USR-', digits: 4 },
    });
  });
});
