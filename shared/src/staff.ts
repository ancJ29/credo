import { z } from 'zod';
import { extraInputSchema, extraSchema } from './extra';
import {
  type CustomField,
  customFieldsSchema,
  customFieldsWriteSchema,
  DEFAULT_NUMBERING,
  type Numbering,
  numberingSchema,
  type StaffFields,
  staffFieldsSchema,
  type StaffSwitches,
  SWITCHES,
} from './fields';
import { permissionLayerSchema } from './permissions';
import { emailSchema } from './records';
import { confirmationSchema, copyReplyOf, tagSchema } from './wire';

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

/** A name as a record keeps it: 1 to 200 characters, trimmed. */
export const nameSchema = z.string().trim().min(1).max(200);

/** A department or position as a person names it: the minted id, and the name as it was saved,
 * which shows when the unit has since been removed. */
export const unitLinkSchema = z.strictObject({ id: z.uuid(), name: z.string() });
export type UnitLink = z.infer<typeof unitLinkSchema>;

/** A person: what the BFF reasons about is typed; the phone, the note and a company's own fields
 * are in `extra`. */
export const employeeSchema = z.strictObject({
  id: z.uuid(),
  code: codeSchema,
  name: nameSchema,
  department: unitLinkSchema.nullable(),
  position: unitLinkSchema.nullable(),
  /** The second sign-in name, the root's to give; absent until one is. */
  email: emailSchema.nullable().optional(),
  /** Only what differs from the position's, and the department's. */
  permissions: permissionLayerSchema.default({}),
  archived: z.boolean().default(false),
  extra: extraSchema,
});
export type Employee = z.infer<typeof employeeSchema>;

/** A person with the version they were read at, and how they sign in: by their code, once the root
 * has given them a password. */
export const employeeDocSchema = z.strictObject({
  employee: employeeSchema,
  version: z.string(),
  signIn: z.strictObject({ name: z.string(), ready: z.boolean() }),
});
export type EmployeeDoc = z.infer<typeof employeeDocSchema>;

export const employeeListReplySchema = z.strictObject({ employees: z.array(employeeSchema) });
export type EmployeeListReply = z.infer<typeof employeeListReplySchema>;

/** Adding a person. Only the root's add carries a department and a position, and gets a first
 * password back. A code left out is numbered by the BFF. */
export const addEmployeeRequestSchema = z.strictObject({
  name: nameSchema,
  code: z.string().refine(employeeCodeIsValid, 'a code').optional(),
  extra: extraInputSchema,
  departmentId: z.uuid().nullable().optional(),
  positionId: z.uuid().nullable().optional(),
});
export type AddEmployeeRequest = z.infer<typeof addEmployeeRequestSchema>;

export const addEmployeeReplySchema = z.strictObject({
  employee: employeeDocSchema,
  /** Shown once, to the root who added; null when the one who added may not give a sign-in. */
  password: z.string().nullable(),
});
export type AddEmployeeReply = z.infer<typeof addEmployeeReplySchema>;

/** Saving a person over the version read. The name and `extra` are for whoever may change a person,
 * and each is required, since a save replaces `extra` whole; the rest only for the root, and an
 * absent one is unchanged. */
export const saveEmployeeRequestSchema = z.strictObject({
  version: tagSchema,
  name: nameSchema,
  extra: extraInputSchema,
  departmentId: z.uuid().nullable().optional(),
  positionId: z.uuid().nullable().optional(),
  permissions: permissionLayerSchema.optional(),
});
export type SaveEmployeeRequest = z.infer<typeof saveEmployeeRequestSchema>;

/** A new code for a person, over the version read. */
export const changeCodeRequestSchema = z.strictObject({
  version: tagSchema,
  code: z.string().refine(employeeCodeIsValid, 'a code'),
});
export type ChangeCodeRequest = z.infer<typeof changeCodeRequestSchema>;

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

/** A department or a position: a minted id, a name, what its staff may do, and `extra`. */
export const staffUnitSchema = z.strictObject({
  id: z.uuid(),
  name: nameSchema,
  permissions: permissionLayerSchema.default({}),
  extra: extraSchema,
});
export type StaffUnit = z.infer<typeof staffUnitSchema>;

/** The root's setup of the company's staff: its departments and positions, the person's optional
 * fields, the company's own fields and how a code is numbered. A setup saved before the last three
 * existed holds none of them, and `staffConfig` reads it as the defaults. */
export const staffSetupSchema = z.strictObject({
  departments: z.array(staffUnitSchema),
  positions: z.array(staffUnitSchema),
  fields: staffFieldsSchema.optional(),
  customFields: customFieldsSchema.optional(),
  numbering: numberingSchema.optional(),
  extra: extraSchema,
});
export type StaffSetup = z.infer<typeof staffSetupSchema>;

/** The staff copy's data: the setup and every person, those who left too, in code order. */
export const staffCopyDataSchema = z.strictObject({
  setup: staffSetupSchema,
  people: z.array(employeeDocSchema),
});
export const staffCopySchema = copyReplyOf(staffCopyDataSchema);
export type StaffCopy = z.infer<typeof staffCopySchema>;

/** What the setup says about a person's fields and codes, whole: off (the email, QR and passkey sign-ins on), none and
 * `EMP-0001` style where it says nothing; a saved `email: false`, `qr: false` or `passkey: false` is kept. The one place those
 * defaults are written. */
export function staffConfig(setup: Partial<StaffSetup>): {
  fields: Required<StaffFields>;
  customFields: CustomField[];
  numbering: Numbering;
} {
  return {
    fields: {
      personalPhone: false,
      avatar: false,
      email: true,
      qr: true,
      passkey: true,
      startDate: false,
      birthDate: false,
      address: false,
      ...setup.fields,
    },
    customFields: setup.customFields ?? [],
    numbering: setup.numbering ?? DEFAULT_NUMBERING,
  };
}

export const staffSetupDocSchema = z.strictObject({ setup: staffSetupSchema, version: z.string() });
export type StaffSetupDoc = z.infer<typeof staffSetupDocSchema>;

/** A unit sent without an id is new: the BFF mints it. A save replaces a unit whole, so its
 * permissions and `extra` are required: an absent one would erase what is stored. */
const staffUnitInputSchema = staffUnitSchema.extend({
  id: z.uuid().optional(),
  permissions: permissionLayerSchema,
  extra: extraInputSchema,
});
export const saveStaffSetupRequestSchema = z.strictObject({
  setup: z.strictObject({
    departments: z.array(staffUnitInputSchema),
    positions: z.array(staffUnitInputSchema),
    fields: staffFieldsSchema.optional(),
    customFields: customFieldsWriteSchema.optional(),
    numbering: numberingSchema.optional(),
    extra: extraInputSchema,
  }),
  /** The tag the setup was read at; `''` names a company that has never saved one. */
  version: tagSchema.or(z.literal('')),
});
export type SaveStaffSetupRequest = z.infer<typeof saveStaffSetupRequestSchema>;

/** The switches as a company has them: credo's own record where it has been saved, else what the
 * setup stored before the record read: nothing changes for a company until the operator first saves
 * its switches. */
export function staffSwitchesOf(
  record: StaffSwitches | null,
  setup: Partial<StaffSetup>,
): StaffSwitches {
  if (record) return record;
  const { fields } = staffConfig(setup);
  return {
    avatar: fields.avatar,
    personalPhone: fields.personalPhone,
    birthDate: fields.birthDate,
    startDate: fields.startDate,
    address: fields.address,
  };
}

/** The setup as it is served: credo's switches over the setup's own. */
export function withSwitches(setup: StaffSetup, switches: StaffSwitches): StaffSetup {
  return { ...setup, fields: { ...setup.fields, ...switches } };
}

/** The setup's optional parts after a save: each one sent replaces the stored one, and one left out
 * is the stored one, so a caller that predates a part erases nothing. The switches are credo's: the
 * stored ones stay whatever the save sends. */
export function keptSetupParts(sent: SaveStaffSetupRequest['setup'], stored: StaffSetup) {
  const sentFields = sent.fields ?? stored.fields;
  const fields = sentFields
    ? {
        ...sentFields,
        ...Object.fromEntries(SWITCHES.map((key) => [key, stored.fields?.[key] ?? false])),
      }
    : undefined;
  const customFields = sent.customFields ?? stored.customFields;
  const numbering = sent.numbering ?? stored.numbering;
  return {
    ...(fields ? { fields } : {}),
    ...(customFields ? { customFields } : {}),
    ...(numbering ? { numbering } : {}),
  };
}
