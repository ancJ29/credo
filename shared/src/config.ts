import { z } from 'zod';

export const LANGUAGES = ['vi', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/** The tenant's settings, the one record the root edits. */
export type TenantConfig = {
  name: string;
  /** The brand colour, `#rrggbb`. */
  colour: string;
  /** The header on white instead of the brand's colour. */
  whiteHeader: boolean;
  /** The side menu on white instead of the brand's colour. */
  whiteMenu: boolean;
  /** A PC's hidden menu leaves a strip of icons instead of hiding whole. */
  menuIcons: boolean;
  /** The languages offered, each once. */
  languages: Language[];
  defaultLanguage: Language;
  /** The name as typed, HTML, at most `MAX_FORMATTED_NAME` characters; empty where none. */
  formattedName: string;
  /** A short line under the name on the sign-in card, trimmed, at most `MAX_DESCRIPTION`; empty where none. */
  description: string;
};

export const isHexColour = (value: string) => /^#[0-9a-f]{6}$/i.test(value);

/** At least one language, each once, and the default among them. */
export function languagesAreValid({
  languages,
  defaultLanguage,
}: Pick<TenantConfig, 'languages' | 'defaultLanguage'>) {
  return (
    languages.length > 0 &&
    new Set(languages).size === languages.length &&
    languages.includes(defaultLanguage)
  );
}

/** Credo's own colour, a new client's until its root changes it. */
export const CREDO_COLOUR = '#3e618c';

export const MAX_LOGO_BYTES = 200 * 1024;

/** The company's pictures, each a record of its own: the logo, the logo for the coloured header, the tab icon and the phone-app icon. */
export const PICTURE_KINDS = ['logo', 'logo-on-colour', 'tab-icon', 'app-icon'] as const;
export type PictureKind = (typeof PICTURE_KINDS)[number];
export const pictureKindSchema = z.enum(PICTURE_KINDS);

/** The longest formatted name, in characters, as the legacy app held it. */
export const MAX_FORMATTED_NAME = 1000;

/** The longest description, in characters, once trimmed. */
export const MAX_DESCRIPTION = 200;

const IMAGE_DATA_URL = /^data:image\/([a-z0-9.+-]+);base64,([A-Za-z0-9+/]*)(={0,2})$/;

/** The image type and the decoded size in bytes of an image data URL, or null when it is not a
 * well-formed one with a payload. */
export function imageDataUrl(url: string) {
  const match = IMAGE_DATA_URL.exec(url);
  const payload = match?.[2] ?? '';
  const padding = match?.[3] ?? '';
  if (!match || payload.length === 0 || (payload.length + padding.length) % 4 !== 0) return null;
  return {
    type: match[1],
    bytes: ((payload.length + padding.length) / 4) * 3 - padding.length,
  };
}

/** An image data URL whose decoded bytes are at most `MAX_LOGO_BYTES`. */
export function logoIsValid(logo: string) {
  const image = imageDataUrl(logo);
  return image !== null && image.bytes <= MAX_LOGO_BYTES;
}

/** A picture as stored: an image data URL within the bound, in a record of its own. */
export const storedPictureSchema = z.strictObject({
  picture: z.string().refine(logoIsValid, 'an image of at most 200 KB'),
  /** The phone-app icon's smaller size, which an iPhone is served: no other kind holds one. */
  small: z.string().refine(logoIsValid, 'an image of at most 200 KB').optional(),
});
export type StoredPicture = z.infer<typeof storedPictureSchema>;

const configShape = {
  name: z.string().trim().min(1),
  colour: z.string().refine(isHexColour, '#rrggbb'),
  whiteHeader: z.boolean().default(false),
  whiteMenu: z.boolean().default(false),
  menuIcons: z.boolean().default(false),
  languages: z.array(z.enum(LANGUAGES)),
  defaultLanguage: z.enum(LANGUAGES),
  formattedName: z.string().max(MAX_FORMATTED_NAME).default(''),
  description: z.string().trim().max(MAX_DESCRIPTION).default(''),
};
const languagesRule = {
  path: ['languages'],
  error: 'at least one language, each once, the default among them',
};

/** The settings as a save sends them and a reply names them: no logo, which is a picture of its own. */
export const tenantConfigSchema = z
  .strictObject(configShape)
  .refine(languagesAreValid, languagesRule) satisfies z.ZodType<TenantConfig>;

/** The settings as an older company stored them: the inline logo still there, a data URL or null.
 * Read by the move of that logo to a picture and by the seed's freshness check alone. */
export const storedConfigSchema = z
  .strictObject({
    ...configShape,
    logo: z.string().refine(logoIsValid, 'an image of at most 200 KB').nullable().optional(),
  })
  .refine(languagesAreValid, languagesRule);
export type StoredConfig = z.infer<typeof storedConfigSchema>;

/** The groups of the root's Settings that are live, and so the ones credo may hide from a company. */
export const SHOWN_GROUPS = ['branding', 'languages', 'staff'] as const;
export type ShownGroup = (typeof SHOWN_GROUPS)[number];

/** Which groups of its Settings a company is shown. A group the record lacks reads as shown, so a
 * group added later is shown on an older record. */
export const settingsShownSchema = z.strictObject({
  branding: z.boolean().default(true),
  languages: z.boolean().default(true),
  staff: z.boolean().default(true),
});
export type SettingsShown = z.infer<typeof settingsShownSchema>;

/** Every group shown: what a company credo has not touched is. */
export const ALL_SHOWN: SettingsShown = { branding: true, languages: true, staff: true };

/** The groups a company is shown: those saved, or all where none were. */
export const settingsShownOf = (shown?: SettingsShown | null): SettingsShown => shown ?? ALL_SHOWN;

/** The nine settings' keys in the schema's order: the order a settings file writes them and lists
 * their problems in. */
export const SETTINGS = Object.keys(configShape) as readonly (keyof TenantConfig)[];

/** The group of the root's Settings that saves each setting, `null` for one no group shows. The one
 * table the compiler holds whole: a setting added to `TenantConfig` is a type error here until it
 * names its group, so it cannot escape the hidden groups. The staff group keeps a record of its
 * own, so holds no setting. */
export const SETTING_GROUP: Record<keyof TenantConfig, ShownGroup | null> = {
  name: 'branding',
  colour: 'branding',
  whiteHeader: 'branding',
  whiteMenu: 'branding',
  menuIcons: 'branding',
  languages: 'languages',
  defaultLanguage: 'languages',
  formattedName: 'branding',
  description: 'branding',
};

const fieldsOf = (group: ShownGroup) => SETTINGS.filter((field) => SETTING_GROUP[field] === group);

/** The fields of the stored settings each group saves, read off `SETTING_GROUP`: the one home the
 * root's page and the BFF's refusal both read. */
export const GROUP_FIELDS: Record<ShownGroup, readonly (keyof TenantConfig)[]> = {
  branding: fieldsOf('branding'),
  languages: fieldsOf('languages'),
  staff: fieldsOf('staff'),
};

/** Whether a save of the settings changes a group the company is not shown: some field of that group
 * differs from the settings now stored. A save that sends such a group as stored passes. */
export function changesHiddenGroup(
  shown: SettingsShown,
  stored: TenantConfig,
  next: TenantConfig,
): boolean {
  return (Object.keys(GROUP_FIELDS) as (keyof typeof GROUP_FIELDS)[]).some(
    (group) =>
      !shown[group] &&
      GROUP_FIELDS[group].some(
        (field: keyof TenantConfig) =>
          JSON.stringify(stored[field]) !== JSON.stringify(next[field]),
      ),
  );
}
