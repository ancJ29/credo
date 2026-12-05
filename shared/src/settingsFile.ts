import { tenantConfigSchema, type TenantConfig } from './config';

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
