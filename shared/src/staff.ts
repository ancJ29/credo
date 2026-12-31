import { z } from 'zod';
import { sameValue } from './equal';
import { extraInputSchema, extraSchema } from './extra';
import {
  type CustomField,
  customFieldsSchema,
  DEFAULT_NUMBERING,
  DELETED_KEY,
  dayIsValid,
  type Numbering,
  numberingSchema,
  type StaffFields,
  staffFieldsSchema,
  NO_FIELDS,
} from './fields';
import { idSchema } from './ids';
import { type PermissionId, PERMISSIONS, permissionLayerSchema } from './permissions';
import { emailSchema, nameSchema } from './records';
import { type RecordKind, schemaVersionSchema, storedRecordOf } from './schema-forms';
import { storedOf } from './stored';
import {
  confirmationSchema,
  copyMovedSchema,
  copyReplyOf,
  recordDocOf,
  storedListOf,
  tagSchema,
} from './wire';

/** The forms a person has had, oldest first (`schema-forms.ts`, `kinds.ts`). */
export const PERSON_KIND: RecordKind = {
  forms: [{ version: '20261214-1434-4e9d', migrate: null }],
};

/** A code is 2 to 20 of the letters A to Z, digits and hyphens, unique in any case: a code is
 * typed in any case and kept in capitals. */
const EMPLOYEE_CODE = /^[A-Z0-9-]{2,20}$/;
export const normaliseEmployeeCode = (raw: string) => raw.trim().toUpperCase();
/** The list's order, code order: the one comparison the BFF's list and the fake's both sort by, so
 * the page shows the list as it is answered. */
export const byCode = (a: { code: string }, b: { code: string }) => (a.code < b.code ? -1 : 1);
export const employeeCodeIsValid = (raw: string) => EMPLOYEE_CODE.test(normaliseEmployeeCode(raw));
/** A code as a record keeps it, in capitals: the customers' and the products' codes follow the
 * employees' rule, and are this one schema. */
export const codeSchema = z.string().regex(EMPLOYEE_CODE);

/** 8 to 128 printable characters (spaces inside, any script, no control or format character) with a
 * capital, a small letter, a digit and one of `@$!%*?&`, and no space at either end: it would not
 * show on the screen the password is shown once on. */
const PASSWORD = /^(?!\s)(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[^\p{C}]{8,128}(?<!\s)$/u;
export const passwordIsValid = (password: string) => PASSWORD.test(password);

/** The password's five rules, each by its key and whether a password meets it, in the order they are
 * read: a screen ticks them as the password is typed. `passwordIsValid` stays the guard (it also
 * bounds the length at 128 and refuses a space at an end or a control character). */
export const PASSWORD_CHECKS = [
  { key: 'length', met: (password: string) => password.length >= 8 },
  { key: 'capital', met: (password: string) => /[A-Z]/.test(password) },
  { key: 'small', met: (password: string) => /[a-z]/.test(password) },
  { key: 'digit', met: (password: string) => /\d/.test(password) },
  { key: 'special', met: (password: string) => /[@$!%*?&]/.test(password) },
] as const;

/** A department or position as a person names it: the minted id, and the name as it was saved,
 * which shows when the unit has since been removed. */
export const unitLinkSchema = z.strictObject({ id: idSchema, name: z.string() });
export type UnitLink = z.infer<typeof unitLinkSchema>;

/** The licence classes, the 2025 law's fifteen first, then the older ones still carried until they
 * expire. */
export const LICENCE_CLASSES = [
  'A1',
  'A',
  'B1',
  'B',
  'C1',
  'C',
  'D1',
  'D2',
  'D',
  'BE',
  'C1E',
  'CE',
  'D1E',
  'D2E',
  'DE',
  'A2',
  'A3',
  'A4',
  'B2',
  'E',
  'FB2',
  'FC',
  'FD',
  'FE',
] as const;
export type LicenceClass = (typeof LICENCE_CLASSES)[number];

const dayText = z.string().refine(dayIsValid, 'a day');

/** The most characters a short name holds. */
export const SHORT_NAME_MAX = 20;
/** A short name: 1 to 20 characters, trimmed. */
export const shortNameSchema = z.string().trim().min(1).max(SHORT_NAME_MAX);

/** A driving licence: each part optional, as a class A1 licence has no end. */
export const licenceSchema = z.strictObject({
  number: z
    .string()
    .regex(/^[A-Za-z0-9]{1,20}$/)
    .optional(),
  class: z.enum(LICENCE_CLASSES).optional(),
  expires: dayText.optional(),
});

/** What a person's page keeps apart as personal: drawn only to who may see it, and only the items the
 * company switched on. Each item is optional, and the switch that keeps it has its name. The one list
 * of the items: what loops over them reads {@link PERSONAL_ITEMS}. */
export const personalSchema = z.strictObject({
  idCard: z
    .string()
    .regex(/^\d{12}$/)
    .optional(),
  licence: licenceSchema.optional(),
  startDate: dayText.optional(),
  birthDate: dayText.optional(),
  address: z.string().trim().min(1).max(500).optional(),
});
export type Personal = z.infer<typeof personalSchema>;
/** The personal items, in the order a person's page shows them. */
export const PERSONAL_ITEMS = personalSchema.keyof().options;
export type PersonalItem = (typeof PERSONAL_ITEMS)[number];

/** The personal items a save sends: an item left out is kept as stored, and `null` empties it. A page
 * sends `null` only for an item it drew with a value and the person emptied. */
export const savedPersonalSchema = z.strictObject(
  Object.fromEntries(
    PERSONAL_ITEMS.map((item) => [item, personalSchema.shape[item].nullable()]),
  ) as { [Item in PersonalItem]: z.ZodNullable<(typeof personalSchema)['shape'][Item]> },
);
export type SavedPersonal = z.infer<typeof savedPersonalSchema>;

/** A person: what the BFF reasons about is typed; the phone, the note and a company's own fields
 * are in `extra`, and the short name and the personal items are typed apart. */
export const employeeSchema = z.strictObject({
  id: idSchema,
  code: codeSchema,
  name: nameSchema,
  department: unitLinkSchema.nullable(),
  position: unitLinkSchema.nullable(),
  /** The second sign-in name, the root's to give; absent until one is. */
  email: emailSchema.nullable().optional(),
  /** What the person is called in the list; drawn only while the company keeps it. */
  shortName: shortNameSchema.optional(),
  /** Drawn only to who may see personal information, and only the items switched on. */
  personal: personalSchema.optional(),
  /** Only what differs from the position's, and the department's. */
  permissions: permissionLayerSchema.default({}),
  archived: z.boolean().default(false),
  /** `false` for a person made from now on, until their first sign-in makes it `true`; none for a person of before (read as
   * signed in) and for the owner. */
  signedIn: z.boolean().optional(),
  extra: extraSchema,
  /** Said only where true, by the BFF's answers and never stored: the company owner, its first person. */
  owner: z.literal(true).optional(),
  schemaVersion: schemaVersionSchema.optional(),
});
export type Employee = z.infer<typeof employeeSchema>;

/** The staff as the store keeps them, one list whole: every person, those who left and the deleted too,
 * their personal items with them. Nothing that signs in is in it, and it never says who the owner is. */
export const storedStaffSchema = storedOf(
  storedListOf(recordDocOf(storedRecordOf(PERSON_KIND, employeeSchema.omit({ owner: true })))),
);
export type StoredStaff = z.infer<typeof storedStaffSchema>;

/** A person with the version they were read at, and how they sign in: by their code, once the root
 * has given them a password. */
export const employeeDocSchema = z.strictObject({
  employee: storedRecordOf(PERSON_KIND, employeeSchema),
  version: z.string(),
  signIn: z.strictObject({ name: z.string(), ready: z.boolean() }),
});
export type EmployeeDoc = z.infer<typeof employeeDocSchema>;

/** What a change to a person answers: the person as they are now, and how the write moved the staff's
 * list. */
export const savedEmployeeSchema = employeeDocSchema.extend({ copy: copyMovedSchema });
export type SavedEmployee = z.infer<typeof savedEmployeeSchema>;

/** Adding a person. Only the root's add carries a department and a position, and gets a first
 * password back. A code left out is numbered by the BFF. */
export const addEmployeeRequestSchema = z.strictObject({
  /** The page's own, made once as its form opens (see `addCustomerRequestSchema`). */
  id: idSchema.optional(),
  name: nameSchema,
  code: z.string().refine(employeeCodeIsValid, 'a code').optional(),
  extra: extraInputSchema,
  shortName: shortNameSchema.optional(),
  personal: personalSchema.optional(),
  departmentId: idSchema.nullable().optional(),
  positionId: idSchema.nullable().optional(),
});
export type AddEmployeeRequest = z.infer<typeof addEmployeeRequestSchema>;

/** A row of the root's import: the add's own values, and never an id. */
export const importPersonRowSchema = addEmployeeRequestSchema.omit({ id: true });
export type ImportPersonRow = z.infer<typeof importPersonRowSchema>;

export const addEmployeeReplySchema = z.strictObject({
  employee: employeeDocSchema,
  /** Shown once, to the root who added; null when the one who added may not give a sign-in. */
  password: z.string().nullable(),
  copy: copyMovedSchema,
});
export type AddEmployeeReply = z.infer<typeof addEmployeeReplySchema>;

/** Saving a person over the version read. The name and `extra` are for whoever may change a person,
 * and each is required, since a save replaces `extra` whole; the department, position and
 * permissions only for the root, and an absent one is unchanged. */
export const saveEmployeeRequestSchema = z.strictObject({
  version: tagSchema,
  name: nameSchema,
  /** Absent keeps the code; typed, in any case, it is the person's new one. */
  code: z.string().refine(employeeCodeIsValid, 'a code').optional(),
  extra: extraInputSchema,
  /** Absent keeps the short name, null empties it. */
  shortName: shortNameSchema.nullable().optional(),
  /** Absent keeps every item; present, an item left out is kept and a `null` one emptied. Only for
   * who sees personal information. */
  personal: savedPersonalSchema.optional(),
  departmentId: idSchema.nullable().optional(),
  positionId: idSchema.nullable().optional(),
  permissions: permissionLayerSchema.optional(),
});
export type SaveEmployeeRequest = z.infer<typeof saveEmployeeRequestSchema>;

/** `password` null asks the app to make one. */
export const setPasswordRequestSchema = z.strictObject({
  password: z.string().refine(passwordIsValid, 'a password').nullable(),
});
export type SetPasswordRequest = z.infer<typeof setPasswordRequestSchema>;
export const setPasswordReplySchema = z.strictObject({ password: z.string() });
export type SetPasswordReply = z.infer<typeof setPasswordReplySchema>;

/** A client's root password set anew by an operator: `password` null asks the app to make one, and
 * `confirm` is the operator's fresh touch, made for this act. */
export const setRootPasswordRequestSchema = z.strictObject({
  password: z.string().refine(passwordIsValid, 'a password').nullable(),
  confirm: confirmationSchema,
});
export type SetRootPasswordRequest = z.infer<typeof setRootPasswordRequestSchema>;

export const archiveEmployeeRequestSchema = z.strictObject({ version: tagSchema });

/** How many colour slots a department can take: the one home of the nine. */
export const COLOUR_SLOTS = 9;

/** A department's colour: one of nine slots, 1 to 9, each a `--credo-dept-<slot>` colour of the
 * company's palette. */
export const colourSlotSchema = z.number().int().min(1).max(COLOUR_SLOTS);

/** A department or a position: a minted id, a name, what its staff may do, and `extra`. A
 * department keeps its colour slot; a position holds none (the save drops it). */
export const staffUnitSchema = z.strictObject({
  id: idSchema,
  name: nameSchema,
  colourSlot: colourSlotSchema.optional(),
  permissions: permissionLayerSchema.default({}),
  extra: extraSchema,
});
export type StaffUnit = z.infer<typeof staffUnitSchema>;

/** A department: always with its colour slot, which the server gives. */
export const departmentSchema = staffUnitSchema.extend({ colourSlot: colourSlotSchema });

const encoder = new TextEncoder();

/** The slot a name hashes to: FNV-1a 32 over the UTF-8 bytes of the name trimmed, lower-cased and
 * NFC, mod 9, plus 1. A history row's avatar, which knows no department, takes this colour. */
export function colourSlotOfName(name: string): number {
  let hash = 0x811c9dc5;
  for (const byte of encoder.encode(name.trim().toLowerCase().normalize('NFC'))) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  }
  return (hash % COLOUR_SLOTS) + 1;
}

/** The slot a new department takes: the one its name hashes to, stepped to the next free one
 * (9 wraps to 1); with all nine taken, the hashed one. */
export function assignColourSlot(name: string, taken: readonly number[]): number {
  const held = new Set(taken);
  let slot = colourSlotOfName(name);
  if (held.size >= COLOUR_SLOTS) return slot;
  while (held.has(slot)) slot = (slot % COLOUR_SLOTS) + 1;
  return slot;
}

/** The departments a save writes: one sent with an id takes the stored one's slot, a new one takes a
 * free slot; a slot sent is ignored. */
export function savedColourSlots<T extends { id?: string | undefined; name: string }>(
  sent: readonly T[],
  stored: readonly { id: string; colourSlot: number }[],
): (T & { colourSlot: number })[] {
  const slotOf = new Map(stored.map((unit) => [unit.id, unit.colourSlot]));
  const kept = sent.flatMap((unit) => {
    const slot = unit.id === undefined ? undefined : slotOf.get(unit.id);
    return slot === undefined ? [] : [slot];
  });
  const taken = [...kept];
  return sent.map((unit) => {
    const slot = unit.id === undefined ? undefined : slotOf.get(unit.id);
    if (slot !== undefined) return { ...unit, colourSlot: slot };
    const colourSlot = assignColourSlot(unit.name, taken);
    taken.push(colourSlot);
    return { ...unit, colourSlot };
  });
}

/** The root's setup of the company's staff: its departments and positions, the person's optional
 * fields, the company's own fields and how a code is numbered. `fields` is the operator's, laid over the
 * setup as it is served and in no stored one; the last two are absent until a save sets them.
 * `staffConfig` reads the three whole. */
export const staffSetupSchema = z.strictObject({
  departments: z.array(departmentSchema),
  positions: z.array(staffUnitSchema),
  fields: staffFieldsSchema.optional(),
  customFields: customFieldsSchema.optional(),
  numbering: numberingSchema.optional(),
  /** What every person of the company may do, the lowest layer, under the department's, the position's
   * and the person's own. Absent for a company that was made with none: it gives nothing there. */
  base: permissionLayerSchema.optional(),
  extra: extraSchema,
});
export type StaffSetup = z.infer<typeof staffSetupSchema>;

/** The setup as the store keeps it: what the operator decides (the switches and the ways to sign in) is
 * parts of the settings record of their own, so the root's save and the operator's never meet. */
export const storedStaffSetupSchema = staffSetupSchema.omit({ fields: true });
export type StoredStaffSetup = z.infer<typeof storedStaffSetupSchema>;

/** The rights a new company's layer leaves off, until the owner gives them. */
const NOT_AT_START: readonly PermissionId[] = [
  'payments.canEdit',
  'staff.canSeePersonal',
  'deliveries.canArrange',
];

/** A new company's setup: no department, no position, and the layer every person has with every right
 * ticked but those of `NOT_AT_START`, so a person given no department can do all but the owner's own
 * acts, record or cancel payments, see the colleagues' personal items and arrange delivery routes, until the owner gives
 * those. */
export function baseSetup(): StoredStaffSetup {
  return {
    departments: [],
    positions: [],
    base: Object.fromEntries(PERMISSIONS.map((right) => [right, !NOT_AT_START.includes(right)])),
    extra: {},
  };
}

/** The staff copy's data: the setup and every person, those who left too, in code order. */
export const staffCopyDataSchema = z.strictObject({
  setup: staffSetupSchema,
  people: z.array(employeeDocSchema),
});
export type StaffCopyData = z.infer<typeof staffCopyDataSchema>;
export const staffCopySchema = copyReplyOf(staffCopyDataSchema);
export type StaffCopy = z.infer<typeof staffCopySchema>;

/** What the setup says about a person's fields and codes, whole: every switch off before a setup is read,
 * no field of the company's own and `NV-001` style where it says nothing. */
export const staffConfig = (
  setup: Partial<StaffSetup>,
): { fields: StaffFields; customFields: CustomField[]; numbering: Numbering } => ({
  fields: setup.fields ?? NO_FIELDS,
  customFields: setup.customFields ?? [],
  numbering: setup.numbering ?? DEFAULT_NUMBERING,
});

export const staffSetupDocSchema = z.strictObject({ setup: staffSetupSchema, version: z.string() });
export type StaffSetupDoc = z.infer<typeof staffSetupDocSchema>;

/** What credo's operator reads of a client's setup: the doc as the company is served it, how
 * many people work in each unit, by the unit's id (counts, never a person), and whether the company
 * names who presses any step, never who. */
export const clientStaffSetupReplySchema = staffSetupDocSchema.extend({
  // a field an answer gained: the older half sends none
  stepsSet: z.boolean().default(false),
  people: z.strictObject({
    departments: z.record(z.string(), z.number().int().min(0)),
    positions: z.record(z.string(), z.number().int().min(0)),
  }),
});
export type ClientStaffSetupReply = z.infer<typeof clientStaffSetupReplySchema>;

/** A unit sent without an id is new: the BFF mints it. A save replaces a unit whole, so its
 * permissions and `extra` are required: an absent one would erase what is stored. */
const staffUnitInputSchema = staffUnitSchema.extend({
  id: idSchema.optional(),
  permissions: permissionLayerSchema,
  extra: extraInputSchema,
});
/** What a 400 marks in its `details` where a save removes a department or a position that someone working holds. */
export const UNIT_HELD = 'setup: a unit still has people';

/** The places in a list whose name an earlier unit already holds (names compared trimmed and exact,
 * as the settings file matches units): the one rule the save's schema and the form both read. */
export function namesHeldTwice(units: readonly { name: string }[]): number[] {
  const seen = new Set<string>();
  return units.flatMap(({ name }, index) => {
    const held = name.trim();
    if (held === '') return [];
    if (seen.has(held)) return [index];
    seen.add(held);
    return [];
  });
}

export const saveStaffSetupRequestSchema = z.strictObject({
  setup: z
    .strictObject({
      departments: z.array(staffUnitInputSchema),
      positions: z.array(staffUnitInputSchema),
      fields: staffFieldsSchema.optional(),
      customFields: customFieldsSchema.optional(),
      numbering: numberingSchema.optional(),
      /** The company's own layer, which everybody has: taken only where the company holds one. */
      base: permissionLayerSchema.optional(),
      extra: extraInputSchema,
    })
    .superRefine((setup, context) => {
      for (const part of ['departments', 'positions'] as const) {
        for (const index of namesHeldTwice(setup[part])) {
          context.addIssue({
            code: 'custom',
            path: [part, index, 'name'],
            message: `${part} hold "${setup[part][index]?.name.trim()}" twice`,
          });
        }
      }
    }),
  /** The tag the setup was read at; `''` names a company that has never saved one. */
  version: tagSchema.or(z.literal('')),
});
export type SaveStaffSetupRequest = z.infer<typeof saveStaffSetupRequestSchema>;

/** The setup's optional parts after a save: each one sent replaces the stored one, and one left out
 * is the stored one, so a caller that predates a part erases nothing. `fields`, which a setup sent back
 * as it was served holds, is the operator's and is not read. */
export function keptSetupParts(
  sent: SaveStaffSetupRequest['setup'],
  stored: StoredStaffSetup,
): Pick<StoredStaffSetup, 'base' | 'customFields' | 'numbering'> {
  const customFields = sent.customFields ?? stored.customFields;
  const numbering = sent.numbering ?? stored.numbering;
  return {
    ...(customFields ? { customFields } : {}),
    ...(numbering ? { numbering } : {}),
    // The layer is kept only where the company holds one: the one sent replaces it, a request that
    // names none leaves it, and a company that holds none ignores a `base` sent to it.
    ...(stored.base ? { base: sent.base ?? stored.base } : {}),
  };
}

const without = (extra: Record<string, unknown>, keys: readonly string[]) =>
  Object.fromEntries(Object.entries(extra).filter(([key]) => !keys.includes(key)));

/** Personal items as stored: an absent item and an empty licence are no key. */
function tidyPersonal(personal: Personal): Personal | undefined {
  const { licence, ...rest } = personal;
  const kept: Personal = {
    ...Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== undefined)),
    ...(licence && Object.values(licence).some((part) => part !== undefined) ? { licence } : {}),
  };
  return Object.keys(kept).length === 0 ? undefined : kept;
}

export { DELETED_KEY };

/** Whether a person was deleted: their record stays (and their code and email stay taken), but they are gone from every list, search and picker, and every act on them answers not found. */
export const isDeleted = (person: Pick<Employee, 'extra'>): boolean =>
  person.extra[DELETED_KEY] === true;

/** What a save keeps, the one home for the BFF and the fake: what the saver's page did not draw comes
 * from the stored record. A short name or an item switched off, or `personal` from who does not see it
 * (`sees`), is the stored one; `shortName: null` empties it, and within `personal` an item left out is
 * kept and a `null` one emptied. The second phone is the same: `personalPhone: null` in `extra` empties
 * it, a save without it keeps it, and it stays while it is off. */
export function keptPerson(
  sent: { extra: Record<string, unknown>; shortName?: string | null; personal?: SavedPersonal },
  stored: Pick<Employee, 'shortName' | 'personal' | 'extra'>,
  { setup, sees }: { setup: Partial<StaffSetup>; sees: boolean },
): Pick<Employee, 'extra' | 'shortName' | 'personal'> {
  const { fields } = staffConfig(setup);
  const given = sees ? sent.personal : undefined;
  /** An item the saver did not send is the stored one, a `null` one is emptied, while it is on. */
  const personal = tidyPersonal({
    // An item this version does not know stays as stored.
    ...stored.personal,
    ...Object.fromEntries(
      PERSONAL_ITEMS.map((item) => {
        const value = fields[item] ? given?.[item] : undefined;
        return [item, value === undefined ? stored.personal?.[item] : (value ?? undefined)];
      }),
    ),
  });
  const shortName =
    fields.shortName && sent.shortName !== undefined
      ? (sent.shortName ?? undefined)
      : stored.shortName;
  const sentPhone = sent.extra.personalPhone;
  const deleted = stored.extra[DELETED_KEY];
  const phone =
    fields.personalPhone && sentPhone !== undefined
      ? (sentPhone ?? undefined)
      : stored.extra.personalPhone;
  return {
    extra: {
      ...without(sent.extra, ['personalPhone', DELETED_KEY]),
      ...(phone !== undefined ? { personalPhone: phone } : {}),
      ...(deleted === true ? { [DELETED_KEY]: true } : {}),
    },
    ...(shortName !== undefined ? { shortName } : {}),
    ...(personal ? { personal } : {}),
  };
}

/** The given name of a person: in a Vietnamese full name its last word ("Tạ Minh Phúc" gives
 * "Phúc"), trimmed and composed (NFC); a name of one word is itself. The one home for the avatar's
 * letter and the staff list's order. */
export function givenName(name: string) {
  const words = name.trim().split(/\s+/);
  return words[words.length - 1].normalize('NFC');
}

/** The letter of a person's avatar, in capitals: the first letter of the given name; a name of one
 * word gives its first letter. A composed letter is kept whole. */
export function avatarLetters(name: string) {
  return [...givenName(name)].slice(0, 1).join('').toUpperCase();
}

/** Whether a person is not named yet: their name is their code. "Not named yet" is read, never stored. */
export const notNamed = (person: Pick<Employee, 'code' | 'name'>): boolean =>
  person.name === person.code;

/** A person as a change leaves them, the one home for the BFF and the fake: one who is not named yet
 * and whose code changes with their name left as it was takes the new code as their name, so they
 * stay unnamed. */
export function withCodeName<Person extends Pick<Employee, 'code' | 'name'>>(
  was: Pick<Employee, 'code' | 'name'>,
  now: Person,
): Person {
  return notNamed(was) && now.code !== was.code && now.name === was.name
    ? { ...now, name: now.code }
    : now;
}

/** Whether a person holds what an add sent: the code only where one was typed, the name, the
 * department's and the position's ids, and what `keptPerson` makes of `extra`, the short name and the
 * personal items. What the server made (a code left out, the permissions) is never compared. */
export function personAddedAs(
  row: AddEmployeeRequest,
  record: Employee,
  context: { setup: Partial<StaffSetup>; sees: boolean },
) {
  const kept = keptPerson(row, { extra: {} }, context);
  return (
    (row.code === undefined || normaliseEmployeeCode(row.code) === record.code) &&
    row.name === record.name &&
    (row.departmentId ?? null) === (record.department?.id ?? null) &&
    (row.positionId ?? null) === (record.position?.id ?? null) &&
    sameValue(kept.extra, record.extra) &&
    kept.shortName === record.shortName &&
    sameValue(kept.personal, record.personal)
  );
}
