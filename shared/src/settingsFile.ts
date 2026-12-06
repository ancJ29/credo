import type { z } from 'zod';
import {
  LANGUAGES,
  languagesAreValid,
  settingsShownSchema,
  tenantConfigSchema,
  type SettingsShown,
  type TenantConfig,
} from './config';
import { staffSwitchesSchema, type StaffSwitches } from './fields';
import { clientCodeSchema } from './records';
import { signInMethodsIsValid, signInMethodsSchema, type SignInMethods } from './sign-in-methods';

/** The name a settings file gives its own kind, so another file is never read as one. */
export const SETTINGS_FILE_FORMAT = 'credo-settings';
/** The version of the settings file's shape: 2 carries what credo switches for the client beside the nine settings; 1, the nine settings alone, is still read. */
export const SETTINGS_FILE_VERSION = 2;

/** What a client's file holds, a part each: the nine settings, the groups its Settings shows, its sign-in methods and its staff record's items. */
export type ClientConfiguration = {
  settings: TenantConfig;
  shown: SettingsShown;
  signInMethods: SignInMethods;
  staffSwitches: StaffSwitches;
};
/** The name of one part of the file. */
export type FilePart = keyof ClientConfiguration;
/** The parts, in the order the file writes them and the problems are listed in. */
export const FILE_PARTS = [
  'settings',
  'shown',
  'signInMethods',
  'staffSwitches',
] as const satisfies readonly FilePart[];

/** The nine settings in the schema's order, which the problems are listed in. */
const SETTINGS = [
  'name',
  'colour',
  'whiteHeader',
  'whiteMenu',
  'menuIcons',
  'languages',
  'defaultLanguage',
  'formattedName',
  'description',
] as const satisfies readonly (keyof TenantConfig)[];

/** The keys of a part's record in its schema's order: what a file takes from a record that may hold more. */
const take = (keys: readonly string[], record: object): Record<string, unknown> =>
  Object.fromEntries(keys.map((key) => [key, (record as Record<string, unknown>)[key]]));

/** Each part but the settings: its schema and its keys in the schema's order. */
const OTHER_PARTS = {
  shown: { schema: settingsShownSchema, keys: Object.keys(settingsShownSchema.shape) },
  signInMethods: { schema: signInMethodsSchema, keys: Object.keys(signInMethodsSchema.shape) },
  staffSwitches: { schema: staffSwitchesSchema, keys: Object.keys(staffSwitchesSchema.shape) },
} as const;

/** The client's configuration as the text of a file: the format, the version, the company's code and each part held, in order, each part's keys in its schema's order. Nothing else the records given hold passes into it: no version tag, id or time, so the same parts are the same bytes. */
export function settingsFileOf(parts: Partial<ClientConfiguration>, company: string): string {
  const file: Record<string, unknown> = {
    format: SETTINGS_FILE_FORMAT,
    version: SETTINGS_FILE_VERSION,
    company,
  };
  // The schema is strict, so the nine settings are taken first and the rest of the record is left behind.
  if (parts.settings) file.settings = tenantConfigSchema.parse(take(SETTINGS, parts.settings));
  for (const part of ['shown', 'signInMethods', 'staffSwitches'] as const) {
    const held = parts[part];
    if (held) file[part] = OTHER_PARTS[part].schema.parse(take(OTHER_PARTS[part].keys, held));
  }
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** The name the file is saved under. */
export const settingsFileName = (company: string): string => `${company}-settings.json`;

/** The largest settings file the import reads, in bytes: far above what the parts make. */
export const SETTINGS_FILE_MAX_BYTES = 64 * 1024;

/** What is wrong with a file, one problem to tell. `missing` and `invalid` name the part and its item, a setting, a group, a method or a staff record's item (an `invalid` with no item is a part that is no object; an `invalid` text setting whose value is no text at all says `notText`); `unknown` names the key that is none and the part it is in, none for a key beside the parts; `methodsNone` is every sign-in method off; `version` holds what the file says its version is, as text. */
export type SettingsFileProblem =
  | { kind: 'not-json' }
  | { kind: 'not-settings' }
  | { kind: 'version'; version: string }
  | { kind: 'missing'; part: FilePart; setting: string }
  | { kind: 'invalid'; part: FilePart; setting?: string; notText?: true }
  | { kind: 'unknown'; key: string; part?: FilePart }
  | { kind: 'methodsNone' };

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
const TEXT_SETTINGS: readonly string[] = ['name', 'formattedName', 'description'];

/** The keys a file may hold: a version 1 file, the settings alone; a version 2 file, every part. */
const KEYS = ['format', 'version', 'company'];
const FILE_KEYS: Record<number, readonly string[]> = {
  1: [...KEYS, 'settings'],
  2: [...KEYS, ...FILE_PARTS],
};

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
 * or of a version other than 1 and 2, else each part held read by the save's own schema, so what
 * this refuses the BFF refuses. A version 1 file is a file of the settings alone, and holds them;
 * a version 2 file may leave any part out, and a part left out is not held. A setting left out that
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
  if (file.version !== 1 && file.version !== SETTINGS_FILE_VERSION) {
    return refused({ kind: 'version', version: JSON.stringify(file.version) });
  }
  if (file.version === 1 && !isObject(file.settings)) return refused({ kind: 'not-settings' });
  const problems: SettingsFileProblem[] = [];
  const parts: Record<string, unknown> = {};
  const held = (part: FilePart) => part in file && (file.version === 2 || part === 'settings');
  for (const part of FILE_PARTS) {
    if (!held(part)) continue;
    const read =
      part === 'settings'
        ? readPart(part, file.settings, tenantConfigSchema, SETTINGS)
        : readPart(part, file[part], OTHER_PARTS[part].schema, OTHER_PARTS[part].keys);
    problems.push(...read.problems);
    if (read.data !== undefined) parts[part] = read.data;
    if (
      part === 'signInMethods' &&
      read.data &&
      !signInMethodsIsValid(read.data as SignInMethods)
    ) {
      problems.push({ kind: 'methodsNone' });
    }
  }
  for (const key of Object.keys(file)) {
    if (!FILE_KEYS[file.version as number].includes(key)) problems.push({ kind: 'unknown', key });
  }
  if (problems.length > 0) return refused(...problems);
  return {
    kind: 'read',
    company: file.company as string,
    parts,
  };
}
