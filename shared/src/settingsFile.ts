import { LANGUAGES, languagesAreValid, tenantConfigSchema, type TenantConfig } from './config';
import { clientCodeSchema } from './records';

/** The name a settings file gives its own kind, so another file is never read as one. */
export const SETTINGS_FILE_FORMAT = 'credo-settings';
/** The version of the settings file's shape. */
export const SETTINGS_FILE_VERSION = 1;

/** The company's settings as the text of a file: the format, the version, the company's code and the nine settings in the schema's order. Nothing else the record given holds passes into it: no version tag, id or time. */
export function settingsFileOf(config: TenantConfig, company: string): string {
  // The schema is strict, so the nine settings are taken first and the rest of the record is left behind.
  const settings = tenantConfigSchema.parse({
    name: config.name,
    colour: config.colour,
    whiteHeader: config.whiteHeader,
    whiteMenu: config.whiteMenu,
    menuIcons: config.menuIcons,
    languages: config.languages,
    defaultLanguage: config.defaultLanguage,
    formattedName: config.formattedName,
    description: config.description,
  });
  const text = JSON.stringify(
    {
      format: SETTINGS_FILE_FORMAT,
      version: SETTINGS_FILE_VERSION,
      company,
      settings,
    },
    null,
    2,
  );
  return `${text}\n`;
}

/** The name the file is saved under. */
export const settingsFileName = (company: string): string => `${company}-settings.json`;

/** The largest settings file the import reads, in bytes: far above what the nine settings make. */
export const SETTINGS_FILE_MAX_BYTES = 64 * 1024;

/** What is wrong with a file, one problem to tell. `missing`, `invalid` and `unknown` name the setting, or the key that is none (an `invalid` text setting whose value is no text at all says `notText`); `version` holds what the file says its version is, as text. */
export type SettingsFileProblem =
  | { kind: 'not-json' }
  | { kind: 'not-settings' }
  | { kind: 'version'; version: string }
  | { kind: 'missing'; setting: keyof TenantConfig }
  | { kind: 'invalid'; setting: keyof TenantConfig; notText?: true }
  | { kind: 'unknown'; key: string };

/** A file read: the code of the company it was copied from and its nine settings, as the save's own schema reads them; or every problem it holds. */
export type SettingsFileRead =
  | { kind: 'read'; company: string; settings: TenantConfig }
  | { kind: 'refused'; problems: SettingsFileProblem[] };

const refused = (...problems: SettingsFileProblem[]): SettingsFileRead => ({
  kind: 'refused',
  problems,
});

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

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

/** Whether the file's languages and default language each read alone as the schema reads them. */
const languagesRead = (settings: Record<string, unknown>) =>
  Array.isArray(settings.languages) &&
  settings.languages.every((language) => (LANGUAGES as readonly unknown[]).includes(language)) &&
  (LANGUAGES as readonly unknown[]).includes(settings.defaultLanguage);

/** The settings that are text. */
const TEXT_SETTINGS: readonly (keyof TenantConfig)[] = ['name', 'formattedName', 'description'];

const FILE_KEYS = ['format', 'version', 'company', 'settings'];

/**
 * A settings file's text read: refused as a whole when it is not JSON, not a credo settings file
 * or of another version, else each setting read by the save's own schema, so what this refuses the
 * BFF refuses. A setting left out that has a default reads as that default. Problems come one a
 * setting in the schema's order, a key that is no setting last.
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
    !isObject(file.settings)
  ) {
    return refused({ kind: 'not-settings' });
  }
  if (file.version === undefined) return refused({ kind: 'not-settings' });
  if (file.version !== SETTINGS_FILE_VERSION) {
    return refused({ kind: 'version', version: JSON.stringify(file.version) });
  }
  const settings = file.settings;
  const parsed = tenantConfigSchema.safeParse(settings);
  const problems = new Map<keyof TenantConfig, SettingsFileProblem>();
  const unknown: SettingsFileProblem[] = [];
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      if (issue.code === 'unrecognized_keys') {
        for (const key of issue.keys) unknown.push({ kind: 'unknown', key });
      } else {
        // The schema is strict, so any other issue is on one of the nine settings.
        const setting = issue.path[0] as keyof TenantConfig;
        const notText = TEXT_SETTINGS.includes(setting) && typeof settings[setting] !== 'string';
        problems.set(
          setting,
          setting in settings
            ? { kind: 'invalid', setting, ...(notText ? { notText: true as const } : {}) }
            : { kind: 'missing', setting },
        );
      }
    }
  }
  // The schema's own check of the languages is skipped by it while another setting fails.
  if (
    languagesRead(settings) &&
    !languagesAreValid(settings as Pick<TenantConfig, 'languages' | 'defaultLanguage'>)
  ) {
    problems.set('languages', { kind: 'invalid', setting: 'languages' });
  }
  for (const key of Object.keys(file)) {
    if (!FILE_KEYS.includes(key)) unknown.push({ kind: 'unknown', key });
  }
  const found = [...SETTINGS.flatMap((setting) => problems.get(setting) ?? []), ...unknown];
  if (found.length > 0 || !parsed.success) return refused(...found);
  return { kind: 'read', company: file.company as string, settings: parsed.data };
}
