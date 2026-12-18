import { describe, expect, it } from 'vitest';
import { DEFAULT_NUMBERING } from './fields';
import {
  alike,
  alone,
  codesFor,
  FIRST_SETUP_MAX,
  firstSetupPartSchema,
  firstSetupPlanSchema,
  firstSetupQuietRequestSchema,
  firstSetupReplySchema,
  firstSetupRequestSchema,
  maySetUp,
} from './first-setup';
import { DELETED_KEY } from './staff';
import { firstSetupViewSchema, meReplySchema, sessionReplySchema } from './wire';

const USR4 = { prefix: 'USR-', digits: 4 };
const plan = (people: number[], numbering = USR4) => ({
  departments: people.map((count, at) => ({ name: `Phòng ${at}`, people: count })),
  numbering,
});

describe('names alike', () => {
  it('holds two names the same once the capitals and the spaces at the ends are set aside', () => {
    expect(alike(['Kho', 'văn phòng', ' KHO ', 'Văn Phòng'])).toEqual([2, 3]);
  });

  it('holds an empty name alike to nothing', () => {
    expect(alike(['', ' ', 'Kho'])).toEqual([]);
  });
});

describe('the codes of a plan', () => {
  it('follows the new format for her number, then the people after her', () => {
    expect(codesFor(USR4, DEFAULT_NUMBERING, 'NV-001', 10, [])).toEqual({
      owner: 'USR-0001',
      first: 'USR-0002',
      last: 'USR-0011',
      fits: true,
    });
  });

  it('goes on after the codes held, whatever their format, and leaves theirs as they are', () => {
    expect(codesFor(USR4, DEFAULT_NUMBERING, 'NV-001', 2, ['NV-002', 'NV-003'])).toEqual({
      owner: 'USR-0001',
      first: 'USR-0002',
      last: 'USR-0003',
      fits: true,
    });
    expect(
      codesFor(DEFAULT_NUMBERING, DEFAULT_NUMBERING, 'NV-001', 2, ['NV-002', 'NV-003']),
    ).toMatchObject({
      first: 'NV-004',
      last: 'NV-005',
    });
    expect(codesFor(USR4, USR4, 'USR-0001', 2, ['USR-0050', 'USR-0004'])).toMatchObject({
      first: 'USR-0051',
      last: 'USR-0052',
    });
    expect(codesFor(USR4, USR4, 'USR-0001', 1, ['KH-007'])).toMatchObject({ first: 'USR-0002' });
  });

  it('starts the first person after the others where hers is a word of her own', () => {
    expect(codesFor(USR4, USR4, 'CHU', 1, ['USR-0001', 'USR-0002'])).toMatchObject({
      owner: 'CHU',
      first: 'USR-0003',
    });
  });

  it('leaves her code as it is where a colleague holds the one meant for her', () => {
    expect(codesFor(USR4, DEFAULT_NUMBERING, 'NV-001', 1, ['USR-0001'])).toEqual({
      owner: 'NV-001',
      first: 'USR-0002',
      last: 'USR-0002',
      fits: true,
    });
  });

  it('judges the last number against the digits, the people held counted in it', () => {
    const two = { prefix: 'NV-', digits: 2 };
    expect(codesFor(two, DEFAULT_NUMBERING, 'NV-001', 96, ['NV-002', 'NV-003']).fits).toBe(true);
    expect(codesFor(two, DEFAULT_NUMBERING, 'NV-001', 97, ['NV-002', 'NV-003'])).toMatchObject({
      fits: false,
      last: 'NV-100',
    });
    expect(codesFor(USR4, USR4, 'USR-0001', 0, ['USR-0999'])).toMatchObject({
      first: null,
      fits: true,
    });
  });

  it('reads her number under the format the company has now, else under the one every company is made with: NV-001 under an operator’s USR- is still hers to follow', () => {
    expect(codesFor(USR4, USR4, 'NV-001', 10, [])).toEqual({
      owner: 'USR-0001',
      first: 'USR-0002',
      last: 'USR-0011',
      fits: true,
    });
    expect(codesFor(DEFAULT_NUMBERING, USR4, 'USR-0007', 1, [])).toMatchObject({ owner: 'NV-007' });
    expect(codesFor(USR4, USR4, 'CHU', 1, [])).toMatchObject({ owner: 'CHU', first: 'USR-0001' });
  });

  it('leaves the owner of a company made before as she is, `USR-0001` with no format stored, and numbers the people `NV-`: no code twice', () => {
    expect(codesFor(DEFAULT_NUMBERING, DEFAULT_NUMBERING, 'USR-0001', 2, ['USR-0002'])).toEqual({
      owner: 'USR-0001',
      first: 'NV-001',
      last: 'NV-002',
      fits: true,
    });
    expect(codesFor(USR4, DEFAULT_NUMBERING, 'USR-0001', 1, [])).toMatchObject({
      owner: 'USR-0001',
      first: 'USR-0002',
    });
  });

  it('keeps the format when it is the same one', () => {
    expect(codesFor(DEFAULT_NUMBERING, DEFAULT_NUMBERING, 'NV-001', 2, [])).toEqual({
      owner: 'NV-001',
      first: 'NV-002',
      last: 'NV-003',
      fits: true,
    });
  });

  it('keeps a word of her own and starts the people at one', () => {
    expect(codesFor(USR4, DEFAULT_NUMBERING, 'CHU', 3, [])).toEqual({
      owner: 'CHU',
      first: 'USR-0001',
      last: 'USR-0003',
      fits: true,
    });
  });

  it('says no first and no last for nobody, her own code still following', () => {
    expect(codesFor(USR4, DEFAULT_NUMBERING, 'NV-001', 0, [])).toEqual({
      owner: 'USR-0001',
      first: null,
      last: null,
      fits: true,
    });
  });

  it('holds 100 and 101 people only where the digits do: 99 under two digits are one too many, since she is the first', () => {
    const two = { prefix: 'NV-', digits: 2 };
    expect(codesFor(two, DEFAULT_NUMBERING, 'NV-001', 98, []).fits).toBe(true);
    expect(codesFor(two, DEFAULT_NUMBERING, 'NV-001', 99, [])).toMatchObject({
      last: 'NV-100',
      fits: false,
    });
    expect(codesFor({ prefix: 'NV-', digits: 3 }, DEFAULT_NUMBERING, 'NV-001', 100, []).fits).toBe(
      true,
    );
  });
});

describe('who may be set up', () => {
  const department = { id: 'a', name: 'Kho', colourSlot: 1, permissions: {}, extra: {} };
  it('is a company with no department, whoever is there', () => {
    expect(maySetUp({ departments: [] })).toBe(true);
    expect(maySetUp({ departments: [department] })).toBe(false);
  });

  it('finds the owner alone where nobody besides her is there, a deleted person counted for nobody', () => {
    expect(alone([])).toBe(true);
    expect(alone([{ extra: {} }])).toBe(true);
    expect(alone([{ extra: {} }, { extra: {} }])).toBe(false);
    expect(alone([{ extra: {} }, { extra: { [DELETED_KEY]: true } }])).toBe(true);
  });
});

describe('the plan an owner sends', () => {
  it('takes capitals and spaces in the names as written, and refuses two alike', () => {
    expect(firstSetupPlanSchema.safeParse(plan([3, 4])).success).toBe(true);
    const twice = {
      departments: [
        { name: 'Kho', people: 1 },
        { name: ' kho', people: 1 },
      ],
      numbering: USR4,
    };
    const refused = firstSetupPlanSchema.safeParse(twice);
    expect(refused.success).toBe(false);
    expect(refused.error?.issues[0]?.path).toEqual(['departments', 1, 'name']);
  });

  it('takes 100 people and refuses 101, in one department or over several', () => {
    expect(firstSetupPlanSchema.safeParse(plan([FIRST_SETUP_MAX])).success).toBe(true);
    expect(firstSetupPlanSchema.safeParse(plan([FIRST_SETUP_MAX + 1])).success).toBe(false);
    expect(firstSetupPlanSchema.safeParse(plan([60, 41])).success).toBe(false);
    expect(firstSetupPlanSchema.safeParse(plan([60, 40])).success).toBe(true);
  });

  it('refuses no name, a count below nought, and a number of people that is not whole', () => {
    expect(
      firstSetupPlanSchema.safeParse({ departments: [{ name: ' ', people: 1 }], numbering: USR4 })
        .success,
    ).toBe(false);
    expect(firstSetupPlanSchema.safeParse(plan([-1])).success).toBe(false);
    expect(firstSetupPlanSchema.safeParse(plan([1.5])).success).toBe(false);
  });

  it('refuses a letter outside A to Z and no letters with one digit', () => {
    expect(firstSetupPlanSchema.safeParse(plan([1], { prefix: 'NVĐ-', digits: 3 })).success).toBe(
      false,
    );
    expect(firstSetupPlanSchema.safeParse(plan([1], { prefix: '', digits: 1 })).success).toBe(
      false,
    );
    expect(firstSetupPlanSchema.safeParse(plan([1], { prefix: '', digits: 2 })).success).toBe(true);
  });

  it('takes no department and nobody: the press to start using the app', () => {
    expect(firstSetupRequestSchema.safeParse({ plan: plan([]) }).success).toBe(true);
  });

  it('takes no plan, which finishes what was begun, and refuses a field it does not know', () => {
    expect(firstSetupRequestSchema.safeParse({}).success).toBe(true);
    expect(firstSetupRequestSchema.safeParse({ plan: plan([1]), more: 1 }).success).toBe(false);
  });
});

describe('what is answered and what is kept', () => {
  it('answers what was made, or nothing', () => {
    expect(firstSetupReplySchema.safeParse({ made: { departments: 3, people: 10 } }).success).toBe(
      true,
    );
    expect(firstSetupReplySchema.safeParse({ made: null }).success).toBe(true);
    expect(firstSetupReplySchema.safeParse({}).success).toBe(false);
  });

  it('puts off the question and each of the two reminders, and no other word', () => {
    for (const quiet of ['ask', 'setup', 'names']) {
      expect(firstSetupQuietRequestSchema.safeParse({ quiet }).success).toBe(true);
    }
    expect(firstSetupQuietRequestSchema.safeParse({ quiet: 'other' }).success).toBe(false);
    expect(firstSetupQuietRequestSchema.safeParse({}).success).toBe(false);
  });

  it('keeps each state of the setup, begun with the people chosen', () => {
    const id = '01HZZZZZZZZZZZZZZZZZZZZZZZ';
    for (const made of [
      { state: 'open' },
      { state: 'begun', departments: 2, people: [{ id, departmentId: null }] },
      {
        state: 'begun',
        departments: 2,
        people: [{ id, departmentId: id }],
        others: 2,
        ownerCode: { from: 'NV-001', to: 'USR-0001' },
      },
      { state: 'done', departments: 2, people: 10 },
    ]) {
      expect(firstSetupPartSchema.safeParse({ made, quiet: ['ask', 'names'] }).success).toBe(true);
    }
    const old = firstSetupPartSchema.parse({
      made: { state: 'begun', departments: 1, people: [] },
      quiet: [],
    });
    expect(old.made).toMatchObject({ others: 0 });
    expect(
      firstSetupPartSchema.safeParse({
        made: { state: 'begun', departments: 1, people: [], others: -1 },
        quiet: [],
      }).success,
    ).toBe(false);
    expect(
      firstSetupPartSchema.safeParse({ made: { state: 'open' }, quiet: ['other'] }).success,
    ).toBe(false);
    expect(firstSetupPartSchema.safeParse({ made: { state: 'gone' }, quiet: [] }).success).toBe(
      false,
    );
  });
});

describe('what the answers of `me` and of a sign-in tell the owner', () => {
  const user = { name: 'Hoa', root: true };
  const told = { state: 'open', ask: true, quiet: [] };

  it('says where the setup stands beside the user, and nothing for who is not asked', () => {
    expect(firstSetupViewSchema.safeParse(told).success).toBe(true);
    expect(meReplySchema.parse({ user, firstSetup: told }).firstSetup).toEqual(told);
    expect(meReplySchema.parse({ user }).firstSetup).toBeUndefined();
    expect(
      sessionReplySchema.parse({ authId: 'd.s', expiresAt: 1, user, firstSetup: told }).firstSetup,
    ).toEqual(told);
    expect(
      sessionReplySchema.parse({ authId: 'd.s', expiresAt: 1, user }).firstSetup,
    ).toBeUndefined();
  });

  it('refuses a state it does not know', () => {
    expect(firstSetupViewSchema.safeParse({ ...told, state: 'gone' }).success).toBe(false);
    expect(meReplySchema.safeParse({ user, firstSetup: { ...told, ask: 1 } }).success).toBe(false);
  });
});
