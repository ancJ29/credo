import { z } from 'zod';
import {
  LANGUAGES,
  PICTURE_KINDS,
  type PictureKind,
  languagesAreValid,
  SETTINGS,
  settingsShownSchema,
  tenantConfigSchema,
  type SettingsShown,
  type TenantConfig,
} from './config';
import {
  customFieldSchema,
  customFieldsSchema,
  fieldKeyIsReserved,
  MAX_CUSTOM_FIELDS,
  numberingSchema,
  PICKED_FIELDS_MAX,
  staffSwitchesSchema,
  type CustomField,
  type Numbering,
  type StaffSwitches,
} from './fields';
import type { FlowConfig } from './flow-config';
import { checkLine, lineSchema, type Line, type LineProblem } from './line';
import { type SetupList } from './list-setup';
import {
  PRESS_LIMITS,
  type SaveClientPressesRequest,
  stepKeySchema,
  stepsOf,
  unaskedSteps,
} from './presses';
import {
  PERMISSIONS,
  commonLayer,
  permissionLayerSchema,
  type PermissionLayer,
} from './permissions';
import { clientCodeSchema, nameSchema } from './records';
import { signInMethodsIsValid, signInMethodsSchema, type SignInMethods } from './sign-in-methods';
import {
  namesHeldTwice,
  staffConfig,
  type SaveStaffSetupRequest,
  type StaffSetup,
  type StaffUnit,
} from './staff';
import { storedOf } from './stored';
import { type ConfigDoc, type PictureView, pictureAddress, pictureOfAddress } from './wire';

/** The settings a file brings, laid over the company's own: a file that names no choice about prices, about stock, about reconciling, no reasons for a delivery not made or a cancelled order, no ready numbers of a quantity, no shop's place, no choice about a place from a delivery photo, no paper slip, no choice about speaking in place of typing, or no mark letters (one written before the
 * choice, or by a company that had made none) leaves the company's as it is. */
export const settingsAfterFile = (file: TenantConfig, held: TenantConfig): TenantConfig => {
  const kept: Partial<TenantConfig> = {
    ...(file.prices === undefined && held.prices !== undefined ? { prices: held.prices } : {}),
    ...(file.stock === undefined && held.stock !== undefined ? { stock: held.stock } : {}),
    ...(file.reconcile === undefined && held.reconcile !== undefined
      ? { reconcile: held.reconcile }
      : {}),
    ...(file.failReasons === undefined && held.failReasons !== undefined
      ? { failReasons: held.failReasons }
      : {}),
    ...(file.cancelReasons === undefined && held.cancelReasons !== undefined
      ? { cancelReasons: held.cancelReasons }
      : {}),
    ...(file.quantityPicks === undefined && held.quantityPicks !== undefined
      ? { quantityPicks: held.quantityPicks }
      : {}),
    ...(file.shopPlace === undefined && held.shopPlace !== undefined
      ? { shopPlace: held.shopPlace }
      : {}),
    ...(file.placeFromPhoto === undefined && held.placeFromPhoto !== undefined
      ? { placeFromPhoto: held.placeFromPhoto }
      : {}),
    ...(file.speakToType === undefined && held.speakToType !== undefined
      ? { speakToType: held.speakToType }
      : {}),
    ...(file.changeDriver === undefined && held.changeDriver !== undefined
      ? { changeDriver: held.changeDriver }
      : {}),
    ...(file.owedLate === undefined && held.owedLate !== undefined
      ? { owedLate: held.owedLate }
      : {}),
    ...(file.repackOnCorrect === undefined && held.repackOnCorrect !== undefined
      ? { repackOnCorrect: held.repackOnCorrect }
      : {}),
    ...(file.usualPlaces === undefined && held.usualPlaces !== undefined
      ? { usualPlaces: held.usualPlaces }
      : {}),
    ...(file.orderMemos === undefined && held.orderMemos !== undefined
      ? { orderMemos: held.orderMemos }
      : {}),
    ...(file.deliverTomorrow === undefined && held.deliverTomorrow !== undefined
      ? { deliverTomorrow: held.deliverTomorrow }
      : {}),
    ...(file.orderByMessage === undefined && held.orderByMessage !== undefined
      ? { orderByMessage: held.orderByMessage }
      : {}),
    ...(file.speakMessage === undefined && held.speakMessage !== undefined
      ? { speakMessage: held.speakMessage }
      : {}),
    ...(file.changedMark === undefined && held.changedMark !== undefined
      ? { changedMark: held.changedMark }
      : {}),
    ...(file.deliverySlip === undefined && held.deliverySlip !== undefined
      ? { deliverySlip: held.deliverySlip }
      : {}),
    ...(file.customerTracking === undefined && held.customerTracking !== undefined
      ? { customerTracking: held.customerTracking }
      : {}),
    ...(file.markLetters === undefined && held.markLetters !== undefined
      ? { markLetters: held.markLetters }
      : {}),
  };
  return Object.keys(kept).length === 0 ? file : { ...file, ...kept };
};

/** The name a settings file gives its own kind, so another file is never read as one. */
export const SETTINGS_FILE_FORMAT = 'credo-settings';
/** The version of the settings file's shape, the one that is read. */
export const SETTINGS_FILE_VERSION = 5;
/** The versions of the file's shape that are read. A file of 3 or 4 is read where it holds no statuses; one with
 * the old statuses (`flow`) is refused by that name, never converted. */
const READ_VERSIONS: readonly unknown[] = [3, 4, SETTINGS_FILE_VERSION];

/** A department or position as the file carries it: its name and what it may do, never its id, `extra` or a person. */
export type FileUnit = { name: string; permissions: PermissionLayer };

/** The four pictures as the file carries them: each kind's address in credo with its version, or `null` where none is stored; a kind a file leaves out is not held. */
export type FilePictures = Partial<Record<PictureKind, string | null>>;

/** What a client's file holds, a part each: the settings, the groups its Settings shows, its sign-in methods, its staff record's items, its departments and positions by name, its own fields and its code's numbering. */
export type ClientConfiguration = {
  settings: TenantConfig;
  /** The groups a file names: a file from before a group was added names fewer, and a group it does not name is left as the company has it. */
  shown: Partial<SettingsShown>;
  signInMethods: SignInMethods;
  staffSwitches: StaffSwitches;
  departments: FileUnit[];
  positions: FileUnit[];
  customFields: CustomField[];
  numbering: Numbering;
  customerFields: CustomField[];
  productFields: CustomField[];
  /** An order's own fields; a file of a company with none holds no part. */
  orderFields: CustomField[];
  /** A delivery note's own fields, as the orders'. */
  deliveryFields: CustomField[];
  /** The company's line of order and delivery steps, whole: credo's default for a company that set none. */
  line: Line;
  /** Who presses each limited step; absent for a company that limits none. */
  presses?: FilePresses;
  pictures: FilePictures;
};

/** Who presses each limited step as the file carries it: the names of its departments, and never a person. A step
 * given to people alone names none, which lets the owner alone. */
export type FilePresses = Record<string, string[]>;
/** The name of one part of the file. */
export type FilePart = keyof ClientConfiguration;
/** The parts, in the order the file writes them and the problems are listed in. */
export const FILE_PARTS = [
  'settings',
  'shown',
  'signInMethods',
  'staffSwitches',
  'departments',
  'positions',
  'customFields',
  'numbering',
  'customerFields',
  'productFields',
  'orderFields',
  'deliveryFields',
  'line',
  'presses',
  'pictures',
] as const satisfies readonly FilePart[];

/** The parts that are the own fields of a list of the company, each saved as a step of its own, and the list each belongs to. */
export const LIST_FIELD_PARTS = {
  customerFields: 'customers',
  productFields: 'products',
  orderFields: 'orders',
  deliveryFields: 'deliveries',
} as const satisfies Partial<Record<FilePart, SetupList>>;
/** The name of one such part. */
export type ListFieldPart = keyof typeof LIST_FIELD_PARTS;

/** The parts that are the client's staff setup, saved together. */
export const STAFF_PARTS = [
  'departments',
  'positions',
  'customFields',
  'numbering',
] as const satisfies readonly FilePart[];

/** The keys of a part's record in its schema's order: what a file takes from a record that may hold more. */
const take = (keys: readonly string[], record: object): Record<string, unknown> =>
  Object.fromEntries(keys.map((key) => [key, (record as Record<string, unknown>)[key]]));

/** Each part but the settings: its schema and its keys in the schema's order. */
const TICK_PARTS = {
  shown: { schema: settingsShownSchema, keys: Object.keys(settingsShownSchema.shape) },
  signInMethods: { schema: signInMethodsSchema, keys: Object.keys(signInMethodsSchema.shape) },
  staffSwitches: { schema: staffSwitchesSchema, keys: Object.keys(staffSwitchesSchema.shape) },
} as const;

/** A record of names in one order, whatever order its names were held in. */
const byName = <T>(record: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)));

/** A unit as the file carries it: its name and its permissions, the keys sorted so the same unit is the same bytes. */
const fileUnitOf = ({ name, permissions }: FileUnit): FileUnit => ({
  name,
  permissions: byName(
    Object.fromEntries(Object.entries(permissions).filter(([, allowed]) => allowed !== undefined)),
  ),
});

/** What a department comes to over the company's layer everybody has: every right its own value names, else the layer's, those allowed. The file carries it so, and never the layer itself: a company that holds none reads the same file as it always did, and each department arrives as what it comes to. */
const comesTo = (permissions: PermissionLayer, base: PermissionLayer): PermissionLayer =>
  Object.fromEntries(
    PERMISSIONS.filter((id) => (permissions[id] ?? base[id]) === true).map((id) => [id, true]),
  );

/** What a department of a file keeps over a company's layer: the rights where what it comes to differs from the layer, a refusal where the layer allows and the file does not. */
const againstLayer = (permissions: PermissionLayer, base: PermissionLayer): PermissionLayer =>
  Object.fromEntries(
    PERMISSIONS.flatMap((id) => {
      const comes = permissions[id] === true;
      return comes === (base[id] === true) ? [] : [[id, comes]];
    }),
  );

/** The staff parts of a stored setup as the file carries them: each unit by name with its permissions (a department as it comes to over the company's layer, where it holds one), the own fields and the numbering (the defaults where the setup says nothing). */
export function staffPartsOf(
  setup: Partial<StaffSetup> & Pick<StaffSetup, 'departments' | 'positions'>,
): Pick<ClientConfiguration, (typeof STAFF_PARTS)[number]> {
  const { customFields, numbering } = staffConfig(setup);
  const layer = commonLayer(setup.base);
  return {
    departments: setup.departments.map(({ name, permissions }) =>
      fileUnitOf({ name, permissions: layer ? comesTo(permissions, layer) : permissions }),
    ),
    positions: setup.positions.map(fileUnitOf),
    customFields,
    numbering,
  };
}

/** The pictures a settings' doc names, as the file carries them: each its address with its version, `null` where none is stored (a drawn icon's version is `''`). */
export const picturesOf = (doc: ConfigDoc, code: string): Record<PictureKind, string | null> =>
  Object.fromEntries(
    PICTURE_KINDS.map((kind) => {
      const view = doc.pictures[kind];
      return [kind, view && view.version !== '' ? pictureAddress(code, kind, view.version) : null];
    }),
  ) as Record<PictureKind, string | null>;

/** The client's configuration as the text of a file: the format, the version, the company's code and each part held, in order, each part's keys in its schema's order. Nothing else the records given hold passes into it: no version tag, id or time, so the same parts are the same bytes. */
export function settingsFileOf(parts: Partial<ClientConfiguration>, company: string): string {
  const file: Record<string, unknown> = {
    format: SETTINGS_FILE_FORMAT,
    version: SETTINGS_FILE_VERSION,
    company,
  };
  // The schema is strict, so the settings are taken first and the rest of the record is left behind.
  if (parts.settings) file.settings = tenantConfigSchema.parse(take(SETTINGS, parts.settings));
  for (const part of ['shown', 'signInMethods', 'staffSwitches'] as const) {
    const held = parts[part];
    if (held) file[part] = TICK_PARTS[part].schema.parse(take(TICK_PARTS[part].keys, held));
  }
  for (const part of ['departments', 'positions'] as const) {
    const held = parts[part];
    if (held) file[part] = held.map(fileUnitOf);
  }
  if (parts.customFields) file.customFields = customFieldsSchema.parse(parts.customFields);
  if (parts.numbering)
    file.numbering = numberingSchema.parse(take(['prefix', 'digits'], parts.numbering));
  for (const part of ['customerFields', 'productFields'] as const) {
    const held = parts[part];
    if (held) file[part] = customFieldsSchema.parse(held);
  }
  // no field, no part: a company with none writes the file it always wrote
  for (const part of ['orderFields', 'deliveryFields'] as const) {
    if (parts[part]?.length) file[part] = customFieldsSchema.parse(parts[part]);
  }
  // by the reading the line is stored by: the schema's order, and no line the app holds is refused
  if (parts.line) file.line = storedOf(lineSchema).parse(parts.line);
  // no list, no part: a company that limits no step writes the file it always wrote
  if (parts.presses && Object.keys(parts.presses).length > 0) file.presses = byName(parts.presses);
  if (parts.pictures) {
    const held = parts.pictures;
    file.pictures = Object.fromEntries(
      PICTURE_KINDS.filter((kind) => held[kind] !== undefined).map((kind) => [kind, held[kind]]),
    );
  }
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** The name the file is saved under. */
export const settingsFileName = (company: string): string => `${company}-settings.json`;

/** The largest settings file the import reads, in bytes: far above what the parts make (`MAX_CUSTOM_FIELDS` own fields with their options are the most). */
export const SETTINGS_FILE_MAX_BYTES = 256 * 1024;

/** What is wrong with a file, one problem to tell. `missing` and `invalid` name the part and its item, a setting, a group, a method or a staff record's item (an `invalid` with no item is a part that is no object; an `invalid` text setting whose value is no text at all says `notText`); `unknown` names the key that is none and the part it is in, none for a key beside the parts; `item` is the entry of a list part (a unit or an own field), counted from 1, that its schema refuses, or the one past the most a list may hold; `twice` a name (a key, for own fields) that a list holds more than once; `numbering` a numbering the save would refuse; `picture` a picture's line that is no address in credo for its own kind (an outside URL, a host, another kind's path, no version); `pictureGone` a picture the file names that the client it names no longer holds at that version (found by the page, never by the file's own read); `fieldKey` an own field whose key the app keeps for itself; `storedTwice` a name that a file's unit would match in a list where the client holds it twice, `heldTwice` a name the client holds twice that the file does not name (the save's staff step would refuse it), and `fieldsMost` the own fields the file would make with the client's, over the most a save takes (both found by the page against the client's setup); `picksMost` the own fields picked on orders, over the most a save takes (told by the file's read for the file alone, by the page for the file laid over the client's); `methodsNone` is every sign-in method off; `line` the line of steps that the check refuses, with its reason and where; `version` holds what the file says its version is, as text. */
export type SettingsFileProblem =
  | { kind: 'not-json' }
  | { kind: 'not-settings' }
  | { kind: 'version'; version: string }
  | { kind: 'missing'; part: FilePart; setting: string }
  | { kind: 'invalid'; part: FilePart; setting?: string; notText?: true }
  | { kind: 'unknown'; key: string; part?: FilePart }
  | { kind: 'item'; part: FilePart; at: number }
  | { kind: 'twice'; part: FilePart; name: string }
  | { kind: 'numbering' }
  | { kind: 'picture'; picture: PictureKind }
  | { kind: 'pictureGone'; picture: PictureKind; company: string }
  | { kind: 'fieldKey'; key: string; part?: FilePart }
  | { kind: 'storedTwice'; part: FilePart; name: string }
  | { kind: 'heldTwice'; part: FilePart; name: string }
  | { kind: 'fieldsMost'; count: number; most: number; part?: FilePart }
  | { kind: 'picksMost'; count: number; most: number; part: FilePart }
  | { kind: 'methodsNone' }
  | { kind: 'pressStep'; step: string }
  | { kind: 'pressGiven'; step: string }
  | { kind: 'pressDepartment'; step: string; name: string }
  | { kind: 'line'; problem: LineProblem; at: string };

/** A file read: the code of the company it was copied from and the parts it holds, as the saves' own schemas read them (a part left out is not held); or every problem it holds. */
export type SettingsFileRead =
  | { kind: 'read'; company: string; parts: Partial<ClientConfiguration> }
  | { kind: 'refused'; problems: SettingsFileProblem[] };

const refused = (...problems: SettingsFileProblem[]): SettingsFileRead => ({
  kind: 'refused',
  problems,
});

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether the file's languages and default language each read alone as the schema reads them. */
const languagesRead = (settings: Record<string, unknown>) =>
  Array.isArray(settings.languages) &&
  settings.languages.every((language) => (LANGUAGES as readonly unknown[]).includes(language)) &&
  (LANGUAGES as readonly unknown[]).includes(settings.defaultLanguage);

/** The settings that are text. */
const TEXT_SETTINGS: readonly string[] = ['name', 'formattedName', 'description', 'markLetters'];

/** One unit as the file carries it, read as the save reads a unit's name and permissions. */
const fileUnitSchema = z.strictObject({ name: nameSchema, permissions: permissionLayerSchema });

/** A list part read entry by entry: every entry the schema refuses, then a name (or key) twice; the entries read, or the problems. */
function readList(
  part: FilePart,
  value: unknown,
  schema: z.ZodType,
  nameOf: (entry: never) => string,
  most = Infinity,
): { data?: unknown[]; problems: SettingsFileProblem[] } {
  if (!Array.isArray(value)) return { problems: [{ kind: 'invalid', part }] };
  const entries: unknown[] = [];
  const problems: SettingsFileProblem[] = [];
  value.forEach((entry, at) => {
    const parsed = schema.safeParse(entry);
    if (parsed.success) entries.push(parsed.data);
    else problems.push({ kind: 'item', part, at: at + 1 });
  });
  if (value.length > most) problems.push({ kind: 'item', part, at: most + 1 });
  if (problems.length > 0) return { problems };
  const names = entries.map((entry) => nameOf(entry as never));
  const twice = [...new Set(names.filter((name, at) => names.indexOf(name) !== at))];
  return twice.length > 0
    ? { problems: twice.map((name) => ({ kind: 'twice' as const, part, name })) }
    : { data: entries, problems };
}

/** The one problem of a list of own fields that picks more on orders than a save takes, or none. */
export function picksProblems(
  part: FilePart,
  fields: readonly CustomField[],
): SettingsFileProblem[] {
  const count = fields.filter((field) => field.pickedOnOrder).length;
  return count > PICKED_FIELDS_MAX
    ? [{ kind: 'picksMost', part, count, most: PICKED_FIELDS_MAX }]
    : [];
}

/** An own fields part read, the staff's or a list's: its fields by the save's schema, a key the app keeps for itself told by its name, any other fault by the field's place, which only a list has. */
function readOwnFields(
  part: FilePart,
  value: unknown,
): { data?: unknown; problems: SettingsFileProblem[] } {
  const read = readList(
    part,
    value,
    customFieldSchema,
    (field: CustomField) => field.key,
    MAX_CUSTOM_FIELDS,
  );
  if (read.data) {
    return { ...read, problems: picksProblems(part, read.data as CustomField[]) };
  }
  const sent = value as ({ key?: unknown } | null)[];
  return {
    ...read,
    problems: read.problems.map((problem) => {
      const key = problem.kind === 'item' ? sent[problem.at - 1]?.key : undefined;
      return typeof key === 'string' && fieldKeyIsReserved(key)
        ? { kind: 'fieldKey', key, ...(part === 'customFields' ? {} : { part }) }
        : problem;
    }),
  };
}

/** One of the staff parts read: a list of units or own fields, or the numbering. */
function readStaffPart(
  part: (typeof STAFF_PARTS)[number],
  value: unknown,
): { data?: unknown; problems: SettingsFileProblem[] } {
  if (part === 'numbering') {
    if (!isObject(value)) return { problems: [{ kind: 'invalid', part }] };
    const parsed = numberingSchema.safeParse(value);
    return parsed.success
      ? { data: parsed.data, problems: [] }
      : { problems: [{ kind: 'numbering' }] };
  }
  if (part === 'customFields') return readOwnFields(part, value);
  const units = readList(part, value, fileUnitSchema, (unit: FileUnit) => unit.name);
  return units.data
    ? { ...units, data: units.data.map((unit) => fileUnitOf(unit as FileUnit)) }
    : units;
}

/** The pictures part read: each kind held is `null` or the address credo writes for its own kind; a key that is no kind is none. */
function readPictures(value: unknown): { data?: FilePictures; problems: SettingsFileProblem[] } {
  if (!isObject(value)) return { problems: [{ kind: 'invalid', part: 'pictures' }] };
  const data: Record<string, string | null> = {};
  const problems: SettingsFileProblem[] = [];
  for (const kind of PICTURE_KINDS) {
    if (!(kind in value)) continue;
    const line = value[kind];
    if (line === null) data[kind] = null;
    else if (typeof line === 'string' && pictureOfAddress(line)?.kind === kind) data[kind] = line;
    else problems.push({ kind: 'picture', picture: kind });
  }
  for (const key of Object.keys(value)) {
    if (!(PICTURE_KINDS as readonly string[]).includes(key)) {
      problems.push({ kind: 'unknown', key, part: 'pictures' });
    }
  }
  return problems.length > 0 ? { problems } : { data, problems };
}

/** The line read by the check the save makes: the line, or the one thing it refuses and where. */
function readLine(value: unknown): { data?: Line; problems: SettingsFileProblem[] } {
  const checked = checkLine(value);
  return 'problem' in checked
    ? { problems: [{ kind: 'line', problem: checked.problem, at: checked.at }] }
    : { data: checked.line, problems: [] };
}

const filePressesSchema = z
  .record(stepKeySchema, z.array(nameSchema).max(PRESS_LIMITS.departments))
  .refine((presses) => Object.keys(presses).length <= PRESS_LIMITS.steps);

/** Who presses, read: each step's departments by name, each once. */
function readFilePresses(value: unknown): { data?: FilePresses; problems: SettingsFileProblem[] } {
  const parsed = filePressesSchema.safeParse(value);
  return parsed.success
    ? {
        data: Object.fromEntries(
          Object.entries(parsed.data).map(([step, names]) => [step, [...new Set(names)]]),
        ),
        problems: [],
      }
    : { problems: [{ kind: 'invalid', part: 'presses' }] };
}

/** The keys a file may hold. */
const FILE_KEYS: readonly string[] = ['format', 'version', 'company', ...FILE_PARTS];

/** One part read by its schema: its data, or its problems, one an item in the given order, the keys that are none after them. */
function readPart(
  part: FilePart,
  value: unknown,
  schema: z.ZodType,
  order: readonly string[],
): { data?: unknown; problems: SettingsFileProblem[] } {
  if (!isObject(value)) return { problems: [{ kind: 'invalid', part }] };
  const parsed = schema.safeParse(value);
  const items = new Map<string, SettingsFileProblem>();
  const unknown: SettingsFileProblem[] = [];
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      if (issue.code === 'unrecognized_keys') {
        for (const key of issue.keys) unknown.push({ kind: 'unknown', key, part });
      } else {
        // The schemas are strict, so any other issue is on one of the part's own items.
        const setting = String(issue.path[0]);
        const notText = TEXT_SETTINGS.includes(setting) && typeof value[setting] !== 'string';
        items.set(
          setting,
          setting in value
            ? { kind: 'invalid', part, setting, ...(notText ? { notText: true as const } : {}) }
            : { kind: 'missing', part, setting },
        );
      }
    }
  }
  // The schema's own check of the languages is skipped by it while another setting fails.
  if (
    part === 'settings' &&
    languagesRead(value) &&
    !languagesAreValid(value as Pick<TenantConfig, 'languages' | 'defaultLanguage'>)
  ) {
    items.set('languages', { kind: 'invalid', part, setting: 'languages' });
  }
  const problems = [...order.flatMap((key) => items.get(key) ?? []), ...unknown];
  // The schemas are strict, so one that fails always leaves a problem above.
  return problems.length > 0
    ? { problems }
    : { data: (parsed as { data?: unknown }).data, problems };
}

/**
 * A settings file's text read: refused as a whole when it is not JSON, not a credo settings file
 * or of another version, else each part held read by the save's own schema, so what this refuses the
 * BFF refuses. A file may leave any part out, and a part left out is not held. A setting left out that
 * has a default reads as that default. Problems come a part at a time in the file's order, one an
 * item in the schema's order, the keys that are none of a part after its items, and a key that is no
 * part last.
 */
export function readSettingsFile(text: string): SettingsFileRead {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return refused({ kind: 'not-json' });
  }
  if (
    !isObject(file) ||
    file.format !== SETTINGS_FILE_FORMAT ||
    !clientCodeSchema.safeParse(file.company).success ||
    file.version === undefined
  ) {
    return refused({ kind: 'not-settings' });
  }
  if (!READ_VERSIONS.includes(file.version)) {
    return refused({ kind: 'version', version: JSON.stringify(file.version) });
  }
  const problems: SettingsFileProblem[] = [];
  const parts: Record<string, unknown> = {};
  for (const part of FILE_PARTS) {
    if (!(part in file)) continue;
    const read =
      part === 'settings'
        ? readPart(part, file.settings, tenantConfigSchema, SETTINGS)
        : part in TICK_PARTS
          ? readPart(
              part,
              file[part],
              TICK_PARTS[part as keyof typeof TICK_PARTS].schema,
              TICK_PARTS[part as keyof typeof TICK_PARTS].keys,
            )
          : part === 'pictures'
            ? readPictures(file[part])
            : part === 'line'
              ? readLine(file[part])
              : part === 'presses'
                ? readFilePresses(file[part])
                : part in LIST_FIELD_PARTS
                  ? readOwnFields(part, file[part])
                  : readStaffPart(part as (typeof STAFF_PARTS)[number], file[part]);
    problems.push(...read.problems);
    if (read.data !== undefined) {
      // A group the file does not name is no answer of the file's: the schema's default for it is dropped.
      parts[part] =
        part === 'shown'
          ? Object.fromEntries(
              Object.entries(read.data as object).filter(([key]) => key in (file.shown as object)),
            )
          : read.data;
    }
    if (
      part === 'signInMethods' &&
      read.data &&
      !signInMethodsIsValid(read.data as SignInMethods)
    ) {
      problems.push({ kind: 'methodsNone' });
    }
  }
  for (const key of Object.keys(file)) {
    if (!FILE_KEYS.includes(key)) problems.push({ kind: 'unknown', key });
  }
  if (problems.length > 0) return refused(...problems);
  return {
    kind: 'read',
    company: file.company as string,
    parts,
  };
}

/** The own fields a file's replace over the stored ones, by key: the file's replace the same key, new ones are added last, none is removed. */
export const mergeFields = (
  stored: readonly CustomField[],
  held: readonly CustomField[],
): CustomField[] => [
  ...stored.map((field) => held.find((one) => one.key === field.key) ?? field),
  ...held.filter((one) => !stored.some((field) => field.key === one.key)),
];

/** What a file's staff parts do to a client's stored setup: the setup to save, the names the client holds twice that the file would match and the own fields the setup would hold. A unit is matched by its name, exactly: a match keeps its id and `extra` and takes the file's permissions, a new name is added last with no id, a unit the file lacks stays; own fields by key (the file's replace the same key, new ones are added last, none is removed); the numbering is the file's; a part the file does not hold and the setup's `extra` stay as stored. Nothing is removed. */
export function mergeStaff(
  file: Partial<ClientConfiguration>,
  stored: StaffSetup,
): {
  setup: SaveStaffSetupRequest['setup'];
  /** Every name the merged setup holds twice in a part the file holds, by the rule the save's schema refuses (`namesHeldTwice`); `inFile` is that the file names it too (its unit would give its permissions to both). */
  heldTwice: { part: 'departments' | 'positions'; name: string; inFile: boolean }[];
  /** How many own fields the merged setup holds. */
  fieldCount: number;
} {
  /** What a unit takes of the file's: a department of a company that holds the layer takes what it comes to over that layer; the file never gives nor removes the layer. */
  const taken = (permissions: PermissionLayer, over: PermissionLayer | undefined) =>
    over ? againstLayer(permissions, over) : permissions;
  const units = (kept: StaffUnit[], held: FileUnit[] | undefined, over?: PermissionLayer) => {
    if (!held) return kept;
    return [
      ...kept.map((unit) => {
        const match = held.find((one) => one.name === unit.name);
        return match ? { ...unit, permissions: taken(match.permissions, over) } : unit;
      }),
      ...held
        .filter((one) => !kept.some((unit) => unit.name === one.name))
        .map((one) => ({
          name: one.name,
          permissions: taken(one.permissions, over),
          extra: {},
        })),
    ];
  };
  const customFields = file.customFields
    ? mergeFields(stored.customFields ?? [], file.customFields)
    : stored.customFields;
  const numbering = file.numbering ?? stored.numbering;
  return {
    setup: {
      departments: units(stored.departments, file.departments, commonLayer(stored.base)),
      positions: units(stored.positions, file.positions),
      ...(customFields ? { customFields } : {}),
      ...(numbering ? { numbering } : {}),
      extra: stored.extra,
    },
    heldTwice: (['departments', 'positions'] as const).flatMap((part) => {
      const held = file[part];
      if (!held) return [];
      const merged = units(
        stored[part],
        held,
        part === 'departments' ? commonLayer(stored.base) : undefined,
      );
      const names = new Set(
        namesHeldTwice(merged).flatMap((at) =>
          merged.slice(at, at + 1).map((unit) => unit.name.trim()),
        ),
      );
      return [...names].map((name) => ({
        part,
        name,
        inFile: held.some((one) => one.name.trim() === name),
      }));
    }),
    fieldCount: customFields?.length ?? 0,
  };
}

/** A picture the file names that this client does not hold at that version: where to copy it from. */
export type PictureCopy = { picture: PictureKind; from: { code: string; version: string } };

/** The pictures a file names at a version other than the one this client holds now, in the kinds' order. A `null` line, a kind left out and a line that reads as no address name none: nothing is ever removed. */
export function pictureCopies(file: FilePictures | undefined, now: FilePictures): PictureCopy[] {
  return PICTURE_KINDS.flatMap((picture): PictureCopy[] => {
    const named = file?.[picture] ? pictureOfAddress(file[picture]) : null;
    if (!named) return [];
    const held = now[picture] ? pictureOfAddress(now[picture]) : null;
    return held?.version === named.version
      ? []
      : [{ picture, from: { code: named.code, version: named.version } }];
  });
}

/** One picture the file would change: the picture now, the one the file names (each the view to draw, `now` none where nothing is stored) and the client it is copied from. */
export type PictureRow = {
  picture: PictureKind;
  now: PictureView | null;
  file: PictureView;
  from: string;
};

/**
 * The pictures a file names set against what credo holds: for each picture at another version than
 * this client's, a row when the client it names holds that picture at exactly that version (a
 * client's own address is read against its own doc), else a problem naming the picture and the
 * client: gone, changed, drawn since, moving or deleted (`sources` holds none for a client whose
 * read was a 404 or a 409).
 */
export function picturesAgainst(
  file: FilePictures | undefined,
  code: string,
  now: ConfigDoc,
  sources: Record<string, ConfigDoc | null>,
): { rows: PictureRow[]; problems: SettingsFileProblem[] } {
  const rows: PictureRow[] = [];
  const problems: SettingsFileProblem[] = [];
  for (const { picture, from } of pictureCopies(file, picturesOf(now, code))) {
    const view = (from.code === code ? now : sources[from.code])?.pictures[picture];
    if (view && view.version === from.version) {
      rows.push({ picture, now: now.pictures[picture], file: view, from: from.code });
    } else problems.push({ kind: 'pictureGone', picture, company: from.code });
  }
  return { rows, problems };
}

type Departments = readonly { id?: string | undefined; name: string }[];
/** A company's lists as far as a file reads them: the steps limited, each with its departments. */
type ByDepartment = Record<string, { departments: string[] }>;

/** A company's lists as its file writes them: the steps its statuses hold, in order, each with the names of its
 * departments as they are now. None where no step is limited. The step a give lands on is left out, its own
 * list being asked by nothing (`unaskedStep`). */
export function filePressesOf(
  presses: ByDepartment,
  departments: Departments,
  flow: FlowConfig,
): FilePresses | undefined {
  const steps = stepsOf(flow);
  const unasked = unaskedSteps(flow);
  const held = Object.keys(presses)
    .filter((step) => steps.has(step) && !unasked.has(step))
    .sort();
  if (held.length === 0) return undefined;
  return Object.fromEntries(
    held.map((step) => [
      step,
      departments
        .filter(({ id }) => id !== undefined && presses[step].departments.includes(id))
        .map(({ name }) => name),
    ]),
  );
}

/** What keeps a file's lists out of a company, told before anything is saved: a step its statuses (the file's,
 * else its own) lack, the step a give lands on (its list is the note's first step's), a department that neither the file nor the company holds, and more limited steps than a
 * company may have. */
export function pressesProblems(
  file: FilePresses | undefined,
  {
    stored,
    departments,
    flow,
  }: { stored: ByDepartment; departments: Departments; flow: FlowConfig },
): SettingsFileProblem[] {
  if (!file) return [];
  const steps = stepsOf(flow);
  const names = new Set(departments.map(({ name }) => name));
  const unasked = unaskedSteps(flow);
  const problems = Object.entries(file).flatMap(([step, listed]): SettingsFileProblem[] => {
    if (!steps.has(step)) return [{ kind: 'pressStep', step }];
    if (unasked.has(step)) return [{ kind: 'pressGiven', step }];
    return listed
      .filter((name) => !names.has(name))
      .map((name) => ({ kind: 'pressDepartment', step, name }));
  });
  const limited = new Set([...Object.keys(stored), ...Object.keys(file)]).size;
  return limited > PRESS_LIMITS.steps
    ? [...problems, { kind: 'invalid', part: 'presses' }]
    : problems;
}

/** A file's lists laid over a company's, by departments alone: a step the file names takes its departments, by
 * the company's ids; every other step keeps its own. The people a step names or leaves out are not said here:
 * whoever saves this keeps them (`withKeptPeople`). */
export function mergePresses(
  file: FilePresses,
  stored: ByDepartment,
  departments: Departments,
): SaveClientPressesRequest['presses'] {
  type Sent = SaveClientPressesRequest['presses'][string];
  const kept = Object.entries(stored).map(([step, list]): [string, Sent] => [
    step,
    { departments: list.departments },
  ]);
  const named = Object.entries(file).map(([step, names]): [string, Sent] => [
    step,
    {
      departments: departments.flatMap(({ id, name }) =>
        id !== undefined && names.includes(name) ? [id] : [],
      ),
    },
  ]);
  return Object.fromEntries([...kept, ...named]);
}
