import { z } from 'zod';
import { DEFAULT_NUMBERING, type Numbering, nextCode, numberIn, numberingSchema } from './fields';
import { idSchema } from './ids';
import { nameSchema } from './records';
import { isDeleted, namesHeldTwice, type StaffSetup } from './staff';
import { FIRST_SETUP_QUIET } from './wire';

/** The most people one press of the first setup makes, the owner not counted: one call's rows, which
 * the page says in words and the server refuses past. */
export const FIRST_SETUP_MAX = 100;

/** The places whose name an earlier one holds, capitals set aside and the ends trimmed: the staff
 * setup's rule (`namesHeldTwice`), read over the names as the screen shows them. */
export const alike = (names: readonly string[]): number[] =>
  namesHeldTwice(names.map((name) => ({ name: name.toLowerCase() })));

/** One number of a numbering as its code: the prefix, then the digits. */
const coded = ({ prefix, digits }: Numbering, number: number) =>
  `${prefix}${String(number).padStart(digits, '0')}`;

/** What a plan's numbering makes of the codes. `owner` is her code once the press is made: a number of
 * the company's format now, else of the one every company is made with (`USR-`), follows the new format, a word of her own stays. `first` and `last` are
 * the codes of the people, none where there are none; `fits` is whether the digits hold the last number. */
export type PlannedCodes = {
  owner: string;
  first: string | null;
  last: string | null;
  fits: boolean;
};

/** The codes a plan comes to: the owner's, the first person's and the last's, and whether the digits
 * hold them. `held` is the codes of everybody else not deleted: they keep theirs, whatever the new
 * format, and the new people go on after the highest number held under the format, hers included. A
 * colleague who already holds the code meant for her leaves hers as it is. Numbers go on after those;
 * one over the digits is `fits: false`, and the codes are still said. */
export function codesFor(
  numbering: Numbering,
  was: Numbering,
  ownerCode: string,
  people: number,
  held: readonly string[],
): PlannedCodes {
  const heldAs = numberIn(ownerCode, was.prefix) || numberIn(ownerCode, DEFAULT_NUMBERING.prefix);
  const meant = heldAs > 0 ? coded(numbering, heldAs) : ownerCode;
  const owner = meant !== ownerCode && held.includes(meant) ? ownerCode : meant;
  const base = numberIn(owner, numbering.prefix);
  const top =
    people > 0 ? Math.max(base, ...held.map((code) => numberIn(code, numbering.prefix))) : base;
  return {
    owner,
    first: people > 0 ? nextCode(numbering, [owner, ...held]) : null,
    last: people > 0 ? coded(numbering, top + people) : null,
    fits: top + people < 10 ** numbering.digits,
  };
}

/** Whether a company may be set up: it holds no department. The press and the grey line read it. */
export const maySetUp = (setup: Pick<StaffSetup, 'departments'>) => setup.departments.length === 0;

/** Whether the owner is alone: nobody besides her who is not deleted (the list holds her). The
 * question at the opening asks it beside `maySetUp`; the press does not. */
export const alone = (people: readonly { extra: Record<string, unknown> }[]) =>
  people.filter((person) => !isDeleted(person)).length <= 1;

/** One department of a plan: its name and how many people it holds. */
const plannedDepartmentSchema = z.strictObject({
  name: nameSchema,
  people: z.number().int().min(0).max(FIRST_SETUP_MAX),
});

/** What the owner asks for: the departments with their people, and how a code is numbered. No two names
 * alike and at most `FIRST_SETUP_MAX` people. */
export const firstSetupPlanSchema = z
  .strictObject({
    departments: z.array(plannedDepartmentSchema).max(FIRST_SETUP_MAX),
    numbering: numberingSchema,
  })
  .superRefine(({ departments }, context) => {
    for (const index of alike(departments.map(({ name }) => name))) {
      context.addIssue({ code: 'custom', path: ['departments', index, 'name'], message: 'alike' });
    }
    if (departments.reduce((sum, { people }) => sum + people, 0) > FIRST_SETUP_MAX) {
      context.addIssue({ code: 'custom', path: ['departments'], message: 'too many people' });
    }
  });
export type FirstSetupPlan = z.infer<typeof firstSetupPlanSchema>;

/** The press: the plan, or none where it finishes what it began (the app opened on a setup begun). */
export const firstSetupRequestSchema = z.strictObject({ plan: firstSetupPlanSchema.optional() });
export type FirstSetupRequest = z.input<typeof firstSetupRequestSchema>;

/** What was made, as the owner is told it. `null`: the company had a department already, and
 * nothing was written. */
export const firstSetupReplySchema = z.strictObject({
  made: z.strictObject({ departments: z.number().int(), people: z.number().int() }).nullable(),
});
export type FirstSetupReply = z.infer<typeof firstSetupReplySchema>;

/** The words an owner may put off for good: the question ("Để sau") and each of the two reminders on the staff list. */
export const firstSetupQuietRequestSchema = z.strictObject({ quiet: z.enum(FIRST_SETUP_QUIET) });
export type FirstSetupQuietRequest = z.infer<typeof firstSetupQuietRequestSchema>;
export type FirstSetupQuiet = FirstSetupQuietRequest['quiet'];

/** The part of the settings record that holds it all: where the first setup stands, and what is put
 * off. `begun` holds each planned person's id and department, chosen once, so a press again finds
 * the people made and makes the rest; `ownerCode` is her code before and after, while hers follows. */
export const firstSetupPartSchema = z.strictObject({
  made: z.discriminatedUnion('state', [
    z.strictObject({ state: z.literal('open') }),
    z.strictObject({
      state: z.literal('begun'),
      departments: z.number().int().min(0),
      people: z.array(z.strictObject({ id: idSchema, departmentId: idSchema.nullable() })),
      /** How many people besides her stood in the list when it began (a setup begun before this reads as none). */
      others: z.number().int().min(0).default(0),
      ownerCode: z.strictObject({ from: z.string(), to: z.string() }).optional(),
    }),
    z.strictObject({
      state: z.literal('done'),
      departments: z.number().int().min(0),
      people: z.number().int().min(0),
    }),
  ]),
  quiet: z.array(z.enum(FIRST_SETUP_QUIET)),
});
export type FirstSetupPart = z.infer<typeof firstSetupPartSchema>;
