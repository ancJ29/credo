import { z } from 'zod';
import { QUANTITY_MAX } from './numberText';
import { phoneIsValid } from './phone';
import { ADDRESS_MAX, pointSchema } from './point';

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
  /** Whether a price is required (`true`), or optional (`false`); absent until the company chose. Read through `pricesOn`. */
  prices?: boolean;
  /** Whether the company manages inventory (`true`) or keeps none (`false`); absent until the company chose. Read through `stockOn`. */
  stock?: boolean;
  /** Whether the company's office reconciles and closes its drivers' days (`true`) or not (`false`); absent until the company chose. Read through `reconcileOn`. */
  reconcile?: boolean;
  /** The reasons the company offers where a delivery could not be made, in its own words; absent until it saved a list. Read through `reasonsOf`. */
  failReasons?: string[];
  /** The reasons the company offers where an order is cancelled, as `failReasons`. */
  cancelReasons?: string[];
  /** For how many years the company keeps the photos of its deliveries and of what its customers sent; absent, for ever, and none is hidden or deleted. Read through `photoYearsOf`. */
  photoYears?: PhotoYears;
  /** The ready numbers offered beside an order line's quantity box; absent until the company saved them, and then none is offered. Read through `quantityPicksOf`. */
  quantityPicks?: number[];
  /** The shop's own place, its address with the point confirmed on the map: where a driver's round starts. None until it saved one, and then no note is put in order. */
  shopPlace?: ShopPlace;
  /** Whether a customer nobody has pinned takes their place from the driver's delivery photo (`photo-pin.ts`); absent or `false`, no report writes a place. Read through `placesFromPhoto`. */
  placeFromPhoto?: boolean;
  /** Whether a driver on a phone may say the reason of a delivery not made, the box opening full screen (`true`); absent or `false`, the box is as any other. Read through `speaksToType`. */
  speakToType?: boolean;
  /** Whether the driver of a delivery not delivered can be changed (`true`); absent or `false`, a note keeps the driver it was given to. Read through `changesDriver`. */
  changeDriver?: boolean;
  /** Whether an order past its planned delivery day with nobody delivering it is late (`true`); absent or `false`, an order is late as its delivery note's day says alone. Read through `owesLate`. */
  owedLate?: boolean;
  /** Whether a change of a confirmed order's products takes it back to the first step after confirming (`true`); absent or `false`, the order keeps its step. Read through `repacksOnCorrect`. */
  repackOnCorrect?: boolean;
  /** Whether a customer may have a usual delivery address (`true`). Read through `keepsUsualPlaces`. */
  usualPlaces?: boolean;
  /** Whether staff may write memos on an order (`true`); absent or `false`, no tab and no box, but memos already written are still read. Read through `keepsMemos`. */
  orderMemos?: boolean;
  /** Whether a new order's form, and a copy's, opens with the planned delivery day set to the day after it is opened (`true`); absent or `false`, the box opens empty. Read through `deliversTomorrow`. */
  deliverTomorrow?: boolean;
  /** Whether a new order offers to copy its customer's last one, a copy then opening at the products where the day is filled and holding the old note back until asked (`true`); absent or `false`, nothing is offered and a copy takes the note. Read through `offersOrderAgain`. */
  orderAgain?: boolean;
  /** Whether a walk-in buyer may be saved with a phone and no name (`true`); absent or `false`, the name is asked. Read through `walksInUnnamed`. */
  walkInNoName?: boolean;
  /** Whether a driver is shown which of their notes changed since they last opened it (`true`); absent or `false`, no mark. Read through `marksChanged`. */
  changedMark?: boolean;
  /** Whether an order may be written with no products, by what the customer sent (`true`); absent or `false`, an order holds at least one line. Read through `ordersByMessage`. */
  orderByMessage?: boolean;
  /** Whether a person on a phone may say what the customer sent, the box's microphone opening full screen (`true`); absent or `false`, the box has none. Read through `speaksMessage`. */
  speakMessage?: boolean;
  /** Whether a row of the orders' list says the pieces, the products and the delivery day (`true`); absent or `false`, a row says neither. Read through `saysGoods`. */
  rowGoods?: boolean;
  /** Whether a delivery note can be printed as the slip that goes with the goods (`on`), with the phone printed on it, kept while the tick is off; absent, no slip anywhere. Read through `slipOn`. */
  deliverySlip?: DeliverySlip;
  /** Whether a customer may follow their own unfinished orders by a private link (`on`), with the phone customers call, kept while the tick is off; absent, no link anywhere. Read through `trackingOn` (`tracking.ts`). */
  customerTracking?: CustomerTracking;
  /** The one or two letters the company's drawn mark shows where it has no logo of its own (`TH`), set by the operator; absent until given, and the name's first letter is drawn. */
  markLetters?: string;
};

/** The shop's place as the settings hold it. */
export const shopPlaceSchema = z.strictObject({
  address: z.string().trim().min(1).max(ADDRESS_MAX),
  ...pointSchema.shape,
});
export type ShopPlace = z.infer<typeof shopPlaceSchema>;

/** The paper slip's setting: whether it can be printed, and the shop's phone on it. */
export const deliverySlipSchema = z.strictObject({
  on: z.boolean(),
  phone: z.string().refine(phoneIsValid, 'a phone').optional(),
});
export type DeliverySlip = z.infer<typeof deliverySlipSchema>;

/** The customer's link to their orders: whether the company gives one, and the phone customers call. */
export const customerTrackingSchema = z.strictObject({
  on: z.boolean(),
  phone: z.string().refine(phoneIsValid, 'a phone').optional(),
});
export type CustomerTracking = z.infer<typeof customerTrackingSchema>;

/** Whether a company's mark letters are one or two characters, each one the icon drawer holds (`ICON_LETTERS` of `icons.ts`: capitals A to Z, `Đ` and digits, as stored; a test holds the two together). Written here, not read from the drawer, since the drawer's module reads this one. */
export const markLettersAreDrawn = (letters: string): boolean => /^[A-ZĐ0-9]{1,2}$/u.test(letters);

/** Whether the company requires a price: its choice, and on while it made none. The one reader of `prices`. */
export const pricesOn = (config: Pick<TenantConfig, 'prices'>) => config.prices !== false;

/** Whether the company manages inventory: its choice, and on while it made none, so a company made before the choice works as it did.
 * The one reader of `stock`. */
export const stockOn = (config: Pick<TenantConfig, 'stock'>) => config.stock !== false;

/** Whether the company's office reconciles and closes drivers' days: its choice, and on while it made none, so a company made before the choice works as it did
 * (a company made from now on is written off, `STARTING_SETTINGS`). The one reader of `reconcile`. */
export const reconcileOn = (config: Pick<TenantConfig, 'reconcile'>) => config.reconcile !== false;

/** Whether words may be said in place of typed: on only where the company ticked it. The one reader of `speakToType`. */
export const speaksToType = (config: Pick<TenantConfig, 'speakToType'>) =>
  config.speakToType === true;

/** Whether what the customer sent may be said in place of typed: on only where the company ticked it. The one reader of
 * `speakMessage`. */
export const speaksMessage = (config: Pick<TenantConfig, 'speakMessage'>) =>
  config.speakMessage === true;

/** Whether a row of the orders' list says the goods and the delivery day: on only where the company ticked it. The one reader of `rowGoods`. */
export const saysGoods = (config: Pick<TenantConfig, 'rowGoods'>) => config.rowGoods === true;

/** The mark of a change of driver refused in a company that has not turned it on. */
export const CHANGE_DRIVER_OFF = 'change-driver-off';

/** Whether a delivery not delivered may go to another driver: on only where the company ticked it. The one reader of `changeDriver`. */
export const changesDriver = (config: Pick<TenantConfig, 'changeDriver'>) =>
  config.changeDriver === true;

/** Whether an order past its planned delivery day with no driver is late: on only where the company ticked it. The one reader of `owedLate`. */
export const owesLate = (config: Pick<TenantConfig, 'owedLate'>) => config.owedLate === true;

/** Whether changing an order's products takes it back to the first step after confirming: on only where the company ticked it. The one reader of `repackOnCorrect`. */
export const repacksOnCorrect = (config: Pick<TenantConfig, 'repackOnCorrect'>) =>
  config.repackOnCorrect === true;

/** Whether a customer may have a usual delivery address: on only where the company ticked it. The one reader of `usualPlaces`. */
export const keepsUsualPlaces = (config: Pick<TenantConfig, 'usualPlaces'>) =>
  config.usualPlaces === true;

/** Whether staff may write memos on an order: on only where the company ticked it. The one reader of `orderMemos`. */
export const keepsMemos = (config: Pick<TenantConfig, 'orderMemos'>) => config.orderMemos === true;

/** Whether a new order opens with delivery set to tomorrow: on only where the company ticked it. The one reader of `deliverTomorrow`. */
export const deliversTomorrow = (config: Pick<TenantConfig, 'deliverTomorrow'>) =>
  config.deliverTomorrow === true;

/** Whether a new order offers the customer's last one: on only where the company ticked it. The one reader of `orderAgain`. */
export const offersOrderAgain = (config: Pick<TenantConfig, 'orderAgain'>) =>
  config.orderAgain === true;

/** Whether a walk-in buyer needs no name, a phone being enough: on only where the company ticked it. The one reader of `walkInNoName`. */
export const walksInUnnamed = (config: Pick<TenantConfig, 'walkInNoName'>) =>
  config.walkInNoName === true;

/** Whether a driver is shown that a note changed since they last opened it: on only where the company ticked it. The one reader of `changedMark`. */
export const marksChanged = (config: Pick<TenantConfig, 'changedMark'>) =>
  config.changedMark === true;

/** Whether an order may be written with no products: on only where the company ticked it. The one reader of `orderByMessage`. */
export const ordersByMessage = (config: Pick<TenantConfig, 'orderByMessage'>) =>
  config.orderByMessage === true;

/** Whether a delivery photo gives an unpinned customer their place: ticked, and a shop's place set (a photo taken
 * at the shop is told apart by it). The one reader of `placeFromPhoto`. */
export const placesFromPhoto = (config: Pick<TenantConfig, 'placeFromPhoto' | 'shopPlace'>) =>
  config.placeFromPhoto === true && config.shopPlace !== undefined;

/** Whether delivery slips can be printed: on only where the company ticked it. The one reader of `deliverySlip.on`. */
export const slipOn = (config: Pick<TenantConfig, 'deliverySlip'>) =>
  config.deliverySlip?.on === true;

/** The most reasons a company lists, and the longest one, once trimmed. */
export const MAX_REASONS = 10;
export const MAX_REASON = 80;

/** A reason as it is compared with another: two that differ in case alone are the same. */
export const reasonKey = (reason: string) => reason.trim().normalize('NFC').toLowerCase();

/** The reasons a person chooses from: the company's list, an empty one too, and the standard ones while it saved none. The one reader of `failReasons` and `cancelReasons`. */
export const reasonsOf = (
  saved: readonly string[] | undefined,
  standard: readonly string[],
): readonly string[] => saved ?? standard;

/** The years a company may keep its delivery and order photos for, in whole years. */
export const PHOTO_YEARS = [1, 2, 3, 5] as const;
export type PhotoYears = (typeof PHOTO_YEARS)[number];

/** How long the company keeps those photos, none while it saved none: then they are kept for ever. The one reader of
 * `photoYears`. */
export const photoYearsOf = (config: Pick<TenantConfig, 'photoYears'>): PhotoYears | undefined =>
  config.photoYears;

/** The most ready numbers a company lists. */
export const MAX_QUANTITY_PICKS = 6;

/** The ready numbers as they are saved: whole numbers from 1, each once. */
export const quantityPicksSchema = z
  .array(z.number().int().min(1).max(QUANTITY_MAX))
  .max(MAX_QUANTITY_PICKS)
  .refine((picks) => new Set(picks).size === picks.length, 'each number once');

/** The company's ready numbers from the smallest, none while it saved none. The one reader of `quantityPicks`. */
export const quantityPicksOf = (config: Pick<TenantConfig, 'quantityPicks'>): number[] =>
  [...(config.quantityPicks ?? [])].sort((a, b) => a - b);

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

/** The settings a new client starts with: `settings` laid over the defaults. One home, so a caller
 * that asks whether a client still holds them cannot drift from what `createClient` writes. */
export function startingConfig(name: string, settings: Partial<TenantConfig> = {}): TenantConfig {
  return {
    name,
    colour: CREDO_COLOUR,
    whiteHeader: false,
    whiteMenu: false,
    menuIcons: true,
    languages: ['vi'],
    defaultLanguage: 'vi',
    formattedName: '',
    description: '',
    ...settings,
  };
}

/** The settings a company made from now on is written with besides the defaults: it keeps no inventory and reconciles no
 * driver's day until it turns each on. Scripts' makings (the demo, the data set, a copy) give none, so a company made so reads both on. */
export const STARTING_SETTINGS: Partial<TenantConfig> = { stock: false, reconcile: false };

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

const reasonsSchema = z
  .array(z.string().trim().min(1).max(MAX_REASON))
  .max(MAX_REASONS)
  .refine((reasons) => new Set(reasons.map(reasonKey)).size === reasons.length, 'each reason once');

const configShape = {
  name: z.string().trim().min(1),
  colour: z.string().refine(isHexColour, '#rrggbb'),
  whiteHeader: z.boolean().default(false),
  whiteMenu: z.boolean().default(false),
  menuIcons: z.boolean().default(true),
  languages: z.array(z.enum(LANGUAGES)),
  defaultLanguage: z.enum(LANGUAGES),
  formattedName: z.string().max(MAX_FORMATTED_NAME).default(''),
  description: z.string().trim().max(MAX_DESCRIPTION).default(''),
  markLetters: z
    .string()
    .refine((letters) => markLettersAreDrawn(letters), 'one or two letters the app draws')
    .optional(),
  prices: z.boolean().optional(),
  stock: z.boolean().optional(),
  reconcile: z.boolean().optional(),
  failReasons: reasonsSchema.optional(),
  cancelReasons: reasonsSchema.optional(),
  quantityPicks: quantityPicksSchema.optional(),
  photoYears: z.literal(PHOTO_YEARS).optional(),
  shopPlace: shopPlaceSchema.optional(),
  placeFromPhoto: z.boolean().optional(),
  speakToType: z.boolean().optional(),
  changeDriver: z.boolean().optional(),
  owedLate: z.boolean().optional(),
  repackOnCorrect: z.boolean().optional(),
  usualPlaces: z.boolean().optional(),
  orderMemos: z.boolean().optional(),
  deliverTomorrow: z.boolean().optional(),
  orderAgain: z.boolean().optional(),
  walkInNoName: z.boolean().optional(),
  orderByMessage: z.boolean().optional(),
  speakMessage: z.boolean().optional(),
  rowGoods: z.boolean().optional(),
  changedMark: z.boolean().optional(),
  deliverySlip: deliverySlipSchema.optional(),
  customerTracking: customerTrackingSchema.optional(),
};
const languagesRule = {
  path: ['languages'],
  error: 'at least one language, each once, the default among them',
};

/** The settings as a save sends them and a reply names them: no logo, which is a picture of its own. */
export const tenantConfigSchema = z
  .strictObject(configShape)
  .refine(languagesAreValid, languagesRule) satisfies z.ZodType<TenantConfig>;

/** The sections of the root's Settings, in the app's order: the ones credo's operator ticks for a company. */
export const SHOWN_GROUPS = [
  'branding',
  'languages',
  'staff',
  'customers',
  'orders',
  'deliveries',
  'reconcile',
  'products',
  'prices',
  'stock',
  'flow',
] as const;
export type ShownGroup = (typeof SHOWN_GROUPS)[number];

/** Which sections of its Settings a company's root may set. A section no tick names reads as closed
 * (`default`), so a section added later never opens by itself on a company that was given less. */
export const settingsShownSchema = z.strictObject({
  branding: z.boolean().default(false),
  languages: z.boolean().default(false),
  staff: z.boolean().default(false),
  customers: z.boolean().default(false),
  orders: z.boolean().default(false),
  deliveries: z.boolean().default(false),
  reconcile: z.boolean().default(false),
  products: z.boolean().default(false),
  prices: z.boolean().default(false),
  stock: z.boolean().default(false),
  flow: z.boolean().default(false),
});
export type SettingsShown = z.infer<typeof settingsShownSchema>;

/** Every section open: what a company credo has not touched is. */
export const ALL_SHOWN: SettingsShown = {
  branding: true,
  languages: true,
  staff: true,
  customers: true,
  orders: true,
  deliveries: true,
  reconcile: true,
  products: true,
  prices: true,
  stock: true,
  flow: true,
};

/** The sections a company made from now on starts with: Branding alone, the operator ticks the rest. */
export const STARTING_SHOWN: SettingsShown = {
  branding: true,
  languages: false,
  staff: false,
  customers: false,
  orders: false,
  deliveries: false,
  reconcile: false,
  products: false,
  prices: false,
  stock: false,
  flow: false,
};

/** The sections a company's root may set: those saved, or all where none were. */
export const settingsShownOf = (shown?: SettingsShown | null): SettingsShown => shown ?? ALL_SHOWN;

/** The settings' keys in the schema's order: the order a settings file writes them and lists
 * their problems in. */
export const SETTINGS = Object.keys(configShape) as readonly (keyof TenantConfig)[];

/** The group of the root's Settings that saves each setting, `null` for one no group shows. The one
 * table the compiler holds whole: a setting added to `TenantConfig` is a type error here until it
 * names its group, so it cannot escape the hidden groups. The staff, customers and products groups keep a
 * part of their own, so hold no setting. */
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
  markLetters: 'branding',
  prices: 'prices',
  stock: 'stock',
  reconcile: 'reconcile',
  failReasons: 'deliveries',
  cancelReasons: 'orders',
  quantityPicks: 'orders',
  photoYears: 'deliveries',
  shopPlace: 'deliveries',
  placeFromPhoto: 'deliveries',
  speakToType: 'deliveries',
  changeDriver: 'deliveries',
  owedLate: 'orders',
  repackOnCorrect: 'orders',
  usualPlaces: 'orders',
  orderMemos: 'orders',
  deliverTomorrow: 'orders',
  orderAgain: 'orders',
  walkInNoName: 'orders',
  orderByMessage: 'orders',
  speakMessage: 'orders',
  rowGoods: 'orders',
  changedMark: 'deliveries',
  deliverySlip: 'deliveries',
  customerTracking: 'orders',
};

const fieldsOf = (group: ShownGroup) => SETTINGS.filter((field) => SETTING_GROUP[field] === group);

/** The fields of the stored settings each group saves, read off `SETTING_GROUP`: the one home the
 * root's page and the BFF's refusal both read. */
export const GROUP_FIELDS: Record<ShownGroup, readonly (keyof TenantConfig)[]> = {
  branding: fieldsOf('branding'),
  languages: fieldsOf('languages'),
  staff: fieldsOf('staff'),
  customers: fieldsOf('customers'),
  orders: fieldsOf('orders'),
  deliveries: fieldsOf('deliveries'),
  reconcile: fieldsOf('reconcile'),
  products: fieldsOf('products'),
  prices: fieldsOf('prices'),
  stock: fieldsOf('stock'),
  flow: fieldsOf('flow'),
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
