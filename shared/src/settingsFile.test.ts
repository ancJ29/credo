import { describe, expect, it } from 'vitest';
import { SETTINGS, tenantConfigSchema, type SettingsShown, type TenantConfig } from './config';
import type { ConfigDoc } from './wire';
import {
  DEFAULT_NUMBERING,
  MAX_CUSTOM_FIELDS,
  PICKED_FIELDS_MAX,
  type CustomField,
  type StaffSwitches,
} from './fields';
import { DEMO_OWN_LINE } from './demo';
import { DEFAULT_LINE, type Line } from './line';
import type { FlowConfig } from './flow-config';
import { DEFAULT_FLOW } from './orders-flow';
import { PERMISSIONS, commonLayer, type PermissionLayer, resolvePermissions } from './permissions';
import { keptSetupParts, type StaffSetup } from './staff';
import type { SignInMethods } from './sign-in-methods';
import {
  type ClientConfiguration,
  type FileUnit,
  filePressesOf,
  mergeFields,
  mergePresses,
  pressesProblems,
  mergeStaff,
  pictureCopies,
  picturesAgainst,
  picturesOf,
  readSettingsFile,
  SETTINGS_FILE_FORMAT,
  SETTINGS_FILE_MAX_BYTES,
  SETTINGS_FILE_VERSION,
  settingsAfterFile,
  settingsFileName,
  settingsFileOf,
  staffPartsOf,
} from './settingsFile';
import { withKeptPeople } from './presses';

const config: TenantConfig = {
  name: 'Minh Phát',
  colour: '#2f7d6d',
  whiteHeader: true,
  whiteMenu: false,
  menuIcons: true,
  languages: ['vi', 'en'],
  defaultLanguage: 'vi',
  formattedName: '<b>Minh</b> Phát',
  description: 'Giao hàng',
};

const shown: SettingsShown = {
  branding: true,
  languages: false,
  staff: true,
  customers: true,
  orders: false,
  deliveries: true,
  reconcile: true,
  products: true,
  prices: false,
  stock: true,
  flow: true,
};
const methods: SignInMethods = { code: true, email: false, qr: true, passkey: false };
const switches: StaffSwitches = {
  avatar: true,
  personalPhone: false,
  shortName: true,
  idCard: false,
  licence: false,
  birthDate: false,
  startDate: true,
  address: false,
};
const KHO = { name: 'Kho', permissions: { 'orders.canView': true, 'staff.canView': true } };
const MANAGER = { name: 'Quản lý', permissions: { 'staff.canDelete': false } };
const plate: CustomField = {
  key: 'plate',
  label: { vi: 'Biển số', en: 'Plate' },
  kind: 'text',
  options: [],
  inList: true,
};
const whole: ClientConfiguration = {
  settings: config,
  shown,
  signInMethods: methods,
  staffSwitches: switches,
  departments: [KHO],
  positions: [MANAGER],
  customFields: [plate],
  numbering: { prefix: 'NV-', digits: 3 },
  customerFields: [plate],
  productFields: [{ ...plate, key: 'brand' }],
  orderFields: [{ ...plate, key: 'channel', inList: false, onNote: true }],
  deliveryFields: [{ ...plate, key: 'crates', inList: false }],
  line: DEMO_OWN_LINE,
  pictures: {
    logo: '/api/pictures/minh-phat/logo?v=01KJ7Z8Q3X5M2N4P6R8T0VW001',
    'logo-on-colour': null,
    'tab-icon': null,
    'app-icon': '/api/pictures/hoa-sen/app-icon?v=01KJ7Z8Q3X5M2N4P6R8T0VW002',
  },
};

type Parsed = { format: string; version: number; company: string; settings: TenantConfig };

describe('the settings file', () => {
  it('a copy holds the format’s name, version 5, the company’s code and the settings in the schema’s order, with two-space indents and a final newline; it holds no version tag, id or time, so two copies of unchanged settings are the same bytes', () => {
    const text = settingsFileOf({ settings: config }, 'minh-phat');

    expect(SETTINGS_FILE_FORMAT).toBe('credo-settings');
    expect(SETTINGS_FILE_VERSION).toBe(5);
    expect(text.endsWith('}\n')).toBe(true);
    expect(text.startsWith('{\n  "format"')).toBe(true);
    const file = JSON.parse(text) as Parsed;
    expect(Object.keys(file)).toEqual(['format', 'version', 'company', 'settings']);
    expect(file.format).toBe('credo-settings');
    expect(file.version).toBe(5);
    expect(file.company).toBe('minh-phat');
    expect(Object.keys(file.settings)).toEqual([
      'name',
      'colour',
      'whiteHeader',
      'whiteMenu',
      'menuIcons',
      'languages',
      'defaultLanguage',
      'formattedName',
      'description',
    ]);
    expect(file.settings).toEqual(config);
    expect(settingsFileOf({ settings: { ...config } }, 'minh-phat')).toBe(text);
  });

  it('carries the price choice last where the company made one, and leaves the company’s own where a file names none', () => {
    const off = JSON.parse(
      settingsFileOf({ settings: { ...config, prices: false } }, 'minh-phat'),
    ) as Parsed;
    expect(Object.keys(off.settings).at(-1)).toBe('prices');
    expect(off.settings.prices).toBe(false);
    const read = readSettingsFile(
      settingsFileOf({ settings: { ...config, prices: false } }, 'minh-phat'),
    );
    expect(read).toMatchObject({ kind: 'read', parts: { settings: { prices: false } } });
    // a file naming no choice leaves the company's as it is; one that names a choice sets it
    expect(settingsAfterFile(config, { ...config, prices: false })).toEqual({
      ...config,
      prices: false,
    });
    expect(settingsAfterFile(config, config)).toBe(config);
    // the same for the mark letters: a file naming none leaves the company's, one that names some sets them
    expect(settingsAfterFile(config, { ...config, markLetters: 'TH' })).toEqual({
      ...config,
      markLetters: 'TH',
    });
    expect(
      settingsAfterFile({ ...config, markLetters: 'AB' }, { ...config, markLetters: 'TH' }),
    ).toEqual({ ...config, markLetters: 'AB' });
    expect(
      settingsAfterFile({ ...config, markLetters: 'AB' }, { ...config, markLetters: 'AB' }),
    ).toEqual({ ...config, markLetters: 'AB' });
    expect(
      settingsAfterFile({ ...config, prices: true }, { ...config, prices: false }).prices,
    ).toBe(true);
  });

  it('carries the stock choice where the company made one, and leaves the company’s own where a file names none', () => {
    const off = JSON.parse(
      settingsFileOf({ settings: { ...config, stock: false } }, 'minh-phat'),
    ) as Parsed;
    expect(off.settings.stock).toBe(false);
    expect(settingsAfterFile(config, { ...config, stock: false })).toEqual({
      ...config,
      stock: false,
    });
    expect(settingsAfterFile({ ...config, stock: true }, { ...config, stock: false }).stock).toBe(
      true,
    );
  });

  it('reconcile-toggle#4: carries the reconcile choice where the company made one, and leaves the company’s own where a file names none', () => {
    const off = JSON.parse(
      settingsFileOf({ settings: { ...config, reconcile: false } }, 'minh-phat'),
    ) as Parsed;
    expect(off.settings.reconcile).toBe(false);
    expect(settingsAfterFile(config, { ...config, reconcile: false })).toEqual({
      ...config,
      reconcile: false,
    });
    expect(
      settingsAfterFile({ ...config, reconcile: true }, { ...config, reconcile: false }).reconcile,
    ).toBe(true);
  });

  it('keeps every setting a file leaves undefined, whichever it is', () => {
    for (const key of SETTINGS) {
      const held = { ...config, [key]: 'held' };
      const file = { ...config, [key]: undefined };
      expect(settingsAfterFile(file, held)[key]).toBe('held');
    }
  });

  it.each(['failReasons', 'cancelReasons'] as const)(
    'leaves the company’s own %s where a file names none',
    (field) => {
      const held = { ...config, [field]: ['Sai hàng'] };
      expect(settingsAfterFile(config, held)).toEqual(held);
      expect(settingsAfterFile({ ...config, [field]: [] }, held)[field]).toEqual([]);
    },
  );

  it('leaves the company’s shop’s place where a file names none, and copies no key where it has none', () => {
    const shopPlace = { address: '12 Nguyễn Trãi', lat: 10.86, lng: 106.63 };
    const held = { ...config, shopPlace };
    expect(settingsAfterFile(config, held)).toEqual(held);
    const other = { ...config, shopPlace: { ...shopPlace, lat: 11 } };
    expect(settingsAfterFile(other, held)).toEqual(other);
    const written = (settings: TenantConfig) =>
      (JSON.parse(settingsFileOf({ settings }, 'minh-phat')) as Parsed).settings;
    expect(written(held)).toEqual(held);
    expect(Object.keys(written(config))).not.toContain('shopPlace');
  });

  it('leaves the company’s choice about speaking where a file names none, and copies no key where it has none', () => {
    const held = { ...config, speakToType: true };
    expect(settingsAfterFile(config, held)).toEqual(held);
    const off = { ...config, speakToType: false };
    expect(settingsAfterFile(off, held)).toEqual(off);
    const written = (settings: TenantConfig) =>
      (JSON.parse(settingsFileOf({ settings }, 'minh-phat')) as Parsed).settings;
    expect(written(held)).toEqual(held);
    expect(Object.keys(written(config))).not.toContain('speakToType');
  });

  it.each([
    'changeDriver',
    'owedLate',
    'repackOnCorrect',
    'usualPlaces',
    'orderMemos',
    'deliverTomorrow',
    'orderAgain',
    'orderByMessage',
    'speakMessage',
    'rowGoods',
    'changedMark',
    'placeFromPhoto',
  ] as const)(
    'leaves the company’s %s where a file names none, and copies no key where it has none',
    (field) => {
      const held = { ...config, [field]: true };
      expect(settingsAfterFile(config, held)).toEqual(held);
      const off = { ...config, [field]: false };
      expect(settingsAfterFile(off, held)).toEqual(off);
      const written = JSON.parse(settingsFileOf({ settings: config }, 'minh-phat')) as Parsed;
      expect(Object.keys(written.settings)).not.toContain(field);
    },
  );

  it('leaves the company’s paper slip where a file names none, and copies no key where it has none', () => {
    const held = { ...config, deliverySlip: { on: true, phone: '0907500001' } };
    expect(settingsAfterFile(config, held)).toEqual(held);
    const off = { ...config, deliverySlip: { on: false } };
    expect(settingsAfterFile(off, held)).toEqual(off);
    const written = JSON.parse(settingsFileOf({ settings: config }, 'minh-phat')) as Parsed;
    expect(Object.keys(written.settings)).not.toContain('deliverySlip');
  });

  it('leaves the company’s link for its customers where a file names none, and copies no key where it has none', () => {
    const held = { ...config, customerTracking: { on: true, phone: '0907500001' } };
    expect(settingsAfterFile(config, held)).toEqual(held);
    const written = JSON.parse(settingsFileOf({ settings: config }, 'minh-phat')) as Parsed;
    expect(Object.keys(written.settings)).not.toContain('customerTracking');
  });

  it('leaves the company’s ready numbers where a file names none, and copies no key where it has none', () => {
    const held = { ...config, quantityPicks: [10, 20] };
    expect(settingsAfterFile(config, held)).toEqual(held);
    expect(settingsAfterFile({ ...config, quantityPicks: [] }, held).quantityPicks).toEqual([]);
    const written = JSON.parse(settingsFileOf({ settings: config }, 'minh-phat')) as Parsed;
    expect(Object.keys(written.settings)).not.toContain('quantityPicks');
  });

  it('a copy holds the settings alone, whatever else the record given to it holds', () => {
    const held = { ...config, version: 'v7', id: 'tenant.x.config', at: 12345, logo: null };

    const file = JSON.parse(settingsFileOf({ settings: held }, 'minh-phat')) as Parsed;

    expect(file.settings).toEqual(config);
    expect(Object.keys(file)).toEqual(['format', 'version', 'company', 'settings']);
  });

  it('a copy’s name is the company’s code and -settings.json', () => {
    expect(settingsFileName('minh-phat')).toBe('minh-phat-settings.json');
  });
});

const good = {
  format: 'credo-settings',
  version: 3,
  company: 'minh-phat',
  settings: { ...config },
};
const text = (file: unknown) => JSON.stringify(file);
const withSettings = (settings: Record<string, unknown>, beside: Record<string, unknown> = {}) =>
  text({ ...good, ...beside, settings });
const without = (...keys: string[]) =>
  Object.fromEntries(Object.entries(config).filter(([key]) => !keys.includes(key)));
const refusedWith = (input: string) => {
  const read = readSettingsFile(input);
  if (read.kind !== 'refused') throw new Error('expected a refusal');
  return read.problems;
};

describe('a settings file read', () => {
  it('a copy read back is the settings it was made from, with the company’s code', () => {
    const read = readSettingsFile(settingsFileOf({ settings: config }, 'minh-phat'));

    expect(read).toEqual({ kind: 'read', company: 'minh-phat', parts: { settings: config } });
    expect(SETTINGS_FILE_MAX_BYTES).toBe(262144);
  });

  it('a text that is not JSON is refused alone', () => {
    expect(refusedWith('{ "format"')).toEqual([{ kind: 'not-json' }]);
    expect(refusedWith('')).toEqual([{ kind: 'not-json' }]);
  });

  it('JSON that is not a credo settings file is refused as one, alone', () => {
    const others = [
      '[]',
      'null',
      '5',
      text({ ...good, format: undefined }),
      text({ ...good, format: 'other' }),
      text({ ...good, company: undefined }),
      text({ ...good, company: 'Minh Phát' }),
      text({ ...good, company: 'a' }),
    ];
    for (const other of others) {
      expect(refusedWith(other), other).toEqual([{ kind: 'not-settings' }]);
    }
  });

  it('a file of version 3, from before the statuses and rules, and ones of 4 and 5 are read; another is refused, naming what it holds', () => {
    for (const version of [3, 4, 5]) {
      expect(readSettingsFile(text({ ...good, version })).kind).toBe('read');
    }
    expect(refusedWith(text({ ...good, version: 6 }))).toEqual([{ kind: 'version', version: '6' }]);
    expect(refusedWith(text({ ...good, version: '1' }))).toEqual([
      { kind: 'version', version: '"1"' },
    ]);
  });

  it('a file with no version at all is not a settings file, never told as a format named undefined', () => {
    expect(refusedWith(text({ ...good, version: undefined }))).toEqual([{ kind: 'not-settings' }]);
  });

  it('a required setting left out is missing, each named, all at once, in the schema’s order', () => {
    expect(
      refusedWith(withSettings(without('name', 'colour', 'languages', 'defaultLanguage'))),
    ).toEqual([
      { kind: 'missing', part: 'settings', setting: 'name' },
      { kind: 'missing', part: 'settings', setting: 'colour' },
      { kind: 'missing', part: 'settings', setting: 'languages' },
      { kind: 'missing', part: 'settings', setting: 'defaultLanguage' },
    ]);
    expect(refusedWith(withSettings({}))).toHaveLength(4);
  });

  it('a value its rule refuses is invalid, naming the setting, all at once', () => {
    const settings = {
      ...config,
      name: '   ',
      colour: '#2f7d6',
      whiteHeader: 'yes',
      whiteMenu: 1,
      menuIcons: null,
      languages: ['vi', 'fr'],
      defaultLanguage: 'fr',
      formattedName: 'x'.repeat(1001),
      description: 'y'.repeat(201),
    };

    expect(refusedWith(withSettings(settings))).toEqual(
      [
        'name',
        'colour',
        'whiteHeader',
        'whiteMenu',
        'menuIcons',
        'languages',
        'defaultLanguage',
        'formattedName',
        'description',
      ].map((setting) => ({ kind: 'invalid', part: 'settings', setting })),
    );
  });

  it('a name, formatted name or description that is no text at all says so, apart from one that is only too long or empty', () => {
    expect(
      refusedWith(withSettings({ ...config, name: 5, formattedName: null, description: 7 })),
    ).toEqual(
      ['name', 'formattedName', 'description'].map((setting) => ({
        kind: 'invalid',
        part: 'settings',
        setting,
        notText: true,
      })),
    );
    expect(refusedWith(withSettings({ ...config, name: '' }))).toEqual([
      { kind: 'invalid', part: 'settings', setting: 'name' },
    ]);
  });

  it('mark letters that are no text say so, and letters the app cannot draw are refused as the save refuses them', () => {
    expect(refusedWith(withSettings({ ...config, markLetters: 5 }))).toEqual([
      { kind: 'invalid', part: 'settings', setting: 'markLetters', notText: true },
    ]);
    expect(refusedWith(withSettings({ ...config, markLetters: 'abc' }))).toEqual([
      { kind: 'invalid', part: 'settings', setting: 'markLetters' },
    ]);
  });

  it('the languages are checked as a whole whenever each parses alone: none, one twice, a default not among them', () => {
    for (const bad of [
      { languages: [], defaultLanguage: 'vi' },
      { languages: ['vi', 'vi'], defaultLanguage: 'vi' },
      { languages: ['en'], defaultLanguage: 'vi' },
    ]) {
      expect(refusedWith(withSettings({ ...config, ...bad }))).toEqual([
        { kind: 'invalid', part: 'settings', setting: 'languages' },
      ]);
    }
    // another setting failing too: the problems are listed together, the languages' among them
    expect(
      refusedWith(
        withSettings({ ...config, colour: 'red', languages: ['en'], defaultLanguage: 'vi' }),
      ),
    ).toEqual([
      { kind: 'invalid', part: 'settings', setting: 'colour' },
      { kind: 'invalid', part: 'settings', setting: 'languages' },
    ]);
    // a language list that is not a list says nothing twice
    expect(refusedWith(withSettings({ ...config, languages: 'vi' }))).toEqual([
      { kind: 'invalid', part: 'settings', setting: 'languages' },
    ]);
  });

  it('a key that is no setting, among the settings or beside them, is refused naming the key, after the settings’ own problems', () => {
    expect(
      refusedWith(withSettings({ ...config, logo: 'x', colour: 'red', extra: 1 }, { note: 'hi' })),
    ).toEqual([
      { kind: 'invalid', part: 'settings', setting: 'colour' },
      { kind: 'unknown', key: 'logo', part: 'settings' },
      { kind: 'unknown', key: 'extra', part: 'settings' },
      { kind: 'unknown', key: 'note' },
    ]);
    expect(refusedWith(withSettings({ ...config }, { tag: 'v1' }))).toEqual([
      { kind: 'unknown', key: 'tag' },
    ]);
  });

  it('a switch, the formatted name or the description left out reads as its default, as a stored record without it does; the name is trimmed as the save trims it', () => {
    const read = readSettingsFile(
      withSettings({
        ...without('whiteHeader', 'whiteMenu', 'menuIcons', 'formattedName', 'description'),
        name: ' Minh Phát ',
      }),
    );

    expect(read).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: {
        settings: {
          ...config,
          whiteHeader: false,
          whiteMenu: false,
          menuIcons: true,
          formattedName: '',
          description: '',
        },
      },
    });
  });

  it('what the file’s check refuses, the save’s schema refuses, and what it reads, the schema takes', () => {
    const settings = { ...config, languages: ['en', 'vi'], defaultLanguage: 'en' };
    const read = readSettingsFile(withSettings(settings));

    if (read.kind !== 'read') throw new Error('expected a read');
    expect(tenantConfigSchema.safeParse(read.parts.settings).success).toBe(true);
    expect(tenantConfigSchema.safeParse({ ...settings, colour: 'red' }).success).toBe(false);
    expect(readSettingsFile(withSettings({ ...settings, colour: 'red' })).kind).toBe('refused');
  });
});

describe('the client’s whole file, version 5', () => {
  const v2 = (parts: Record<string, unknown>, beside: Record<string, unknown> = {}) =>
    text({ format: 'credo-settings', version: 3, company: 'minh-phat', ...parts, ...beside });

  it('a file’s units are read as written, the rights of one it does not name left out, and the same bytes go out as came in', () => {
    const departments = [
      { name: 'Kho', permissions: { 'orders.canEdit': false, 'orders.canView': true } },
    ];
    const read = readSettingsFile(v2({ departments }));

    expect(read).toEqual({ kind: 'read', company: 'minh-phat', parts: { departments } });
    if (read.kind !== 'read') return;
    const out = settingsFileOf(read.parts, read.company);
    expect(readSettingsFile(out)).toEqual(read);
  });

  it('writes each part held in order, each part’s keys in its schema’s order, the same bytes for the same parts, with no version tag, id or time', () => {
    const noisy = {
      ...whole,
      shown: {
        flow: true,
        stock: true,
        prices: false,
        products: true,
        reconcile: true,
        deliveries: true,
        orders: false,
        customers: true,
        staff: true,
        languages: false,
        branding: true,
        version: 'v1',
      } as SettingsShown,
      signInMethods: { passkey: false, qr: true, email: false, code: true, id: 'x' },
      staffSwitches: { ...switches, version: 'v3', id: 'tenant.x' } as StaffSwitches,
    };
    const written = settingsFileOf(noisy, 'minh-phat');
    const file = JSON.parse(written) as Record<string, Record<string, unknown>>;

    expect(Object.keys(file)).toEqual([
      'format',
      'version',
      'company',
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
      'pictures',
    ]);
    expect(Object.keys(file.shown)).toEqual([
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
    ]);
    expect(Object.keys(file.signInMethods)).toEqual(['code', 'email', 'qr', 'passkey']);
    expect(Object.keys(file.staffSwitches)).toEqual(Object.keys(switches));
    expect(file.signInMethods).toEqual(methods);
    expect(settingsFileOf(whole, 'minh-phat')).toBe(written);
  });

  it('writes a unit by name with its permissions’ keys sorted, none unset, and no id, extra or person; the own fields and the numbering in their schemas’ order', () => {
    const unit = {
      id: 'x',
      extra: {},
      name: 'Kho',
      permissions: {
        'staff.canView': true,
        'orders.canEdit': undefined,
        'deliveries.canDeliver': false,
      },
    };
    const file = JSON.parse(
      settingsFileOf(
        {
          departments: [unit],
          customFields: [
            {
              inList: true,
              kind: 'text',
              label: { en: 'Plate', vi: 'Biển số' },
              key: 'plate',
              options: [],
            },
          ],
          numbering: { digits: 3, prefix: 'NV-' },
        },
        'minh-phat',
      ),
    ) as {
      departments: { permissions: object }[];
      customFields: { label: object }[];
      numbering: object;
    };

    expect(file.departments).toEqual([
      { name: 'Kho', permissions: { 'deliveries.canDeliver': false, 'staff.canView': true } },
    ]);
    expect(Object.keys(file.departments[0].permissions)).toEqual([
      'deliveries.canDeliver',
      'staff.canView',
    ]);
    expect(Object.keys(file.customFields[0])).toEqual([
      'key',
      'label',
      'kind',
      'options',
      'inList',
    ]);
    expect(Object.keys(file.customFields[0].label)).toEqual(['vi', 'en']);
    expect(Object.keys(file.numbering)).toEqual(['prefix', 'digits']);
  });

  it('writes only the parts it is given, still in order', () => {
    const file = JSON.parse(
      settingsFileOf({ staffSwitches: switches, shown }, 'minh-phat'),
    ) as Record<string, unknown>;

    expect(Object.keys(file)).toEqual(['format', 'version', 'company', 'shown', 'staffSwitches']);
  });

  it('a copy read back is the parts it was made from, and writes again as the same bytes', () => {
    const written = settingsFileOf(whole, 'minh-phat');
    const read = readSettingsFile(written);

    expect(read).toEqual({ kind: 'read', company: 'minh-phat', parts: whole });
    if (read.kind !== 'read') throw new Error('expected a read');
    expect(settingsFileOf(read.parts, read.company)).toBe(written);
  });

  it('any part left out of a file is not held', () => {
    expect(readSettingsFile(text(good))).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: { settings: config },
    });
    expect(readSettingsFile(v2({ shown }))).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: { shown },
    });
    expect(readSettingsFile(v2({}))).toEqual({ kind: 'read', company: 'minh-phat', parts: {} });
  });

  it('a staff record’s item left out is told as missing, and a section left out of the ticks is none', () => {
    expect(readSettingsFile(v2({ shown: { staff: false } }))).toMatchObject({
      kind: 'read',
      parts: { shown: { staff: false } },
    });
    const { address: _, ...rest } = switches;
    expect(refusedWith(v2({ staffSwitches: rest }))).toEqual([
      { kind: 'missing', part: 'staffSwitches', setting: 'address' },
    ]);
  });

  it('an own field whose key the app keeps for itself is told by its key', () => {
    const plain = { label: { vi: 'Biển', en: 'Plate' }, kind: 'text', inList: false };
    expect(
      refusedWith(
        v2({
          customFields: [
            { ...plain, key: 'plate' },
            { ...plain, key: 'startDate' },
            { ...plain, key: '1a' },
            null,
          ],
        }),
      ),
    ).toEqual([
      { kind: 'fieldKey', key: 'startDate' },
      { kind: 'item', part: 'customFields', at: 3 },
      { kind: 'item', part: 'customFields', at: 4 },
    ]);
  });

  it('each part’s problems are named by part, all at once, in the file’s order, the keys that are none after the part’s items, a key that is no part last', () => {
    const problems = refusedWith(
      v2(
        {
          settings: { ...config, colour: 'red', logo: 'x' },
          shown: { branding: 'yes', staff: true, extra: 1 },
          signInMethods: { code: true, email: 3, qr: false },
          staffSwitches: { ...switches, avatar: 'on', note: 1 },
        },
        { tag: 'v1' },
      ),
    );

    expect(problems).toEqual([
      { kind: 'invalid', part: 'settings', setting: 'colour' },
      { kind: 'unknown', key: 'logo', part: 'settings' },
      { kind: 'invalid', part: 'shown', setting: 'branding' },
      { kind: 'unknown', key: 'extra', part: 'shown' },
      { kind: 'invalid', part: 'signInMethods', setting: 'email' },
      { kind: 'missing', part: 'signInMethods', setting: 'passkey' },
      { kind: 'invalid', part: 'staffSwitches', setting: 'avatar' },
      { kind: 'unknown', key: 'note', part: 'staffSwitches' },
      { kind: 'unknown', key: 'tag' },
    ]);
  });

  it('a part that is no object is invalid as a whole', () => {
    expect(refusedWith(v2({ settings: 'x', shown: [], staffSwitches: null }))).toEqual([
      { kind: 'invalid', part: 'settings' },
      { kind: 'invalid', part: 'shown' },
      { kind: 'invalid', part: 'staffSwitches' },
    ]);
  });

  it('every sign-in method off is a problem of its own, as the save refuses it', () => {
    const off = { code: false, email: false, qr: false, passkey: false };

    expect(refusedWith(v2({ signInMethods: off }))).toEqual([{ kind: 'methodsNone' }]);
    expect(readSettingsFile(v2({ signInMethods: { ...off, qr: true } })).kind).toBe('read');
  });

  it('a unit read keeps its name trimmed and its permissions, and the staff parts read back as written', () => {
    const read = readSettingsFile(
      v2({ departments: [{ name: ' Kho ', permissions: { 'staff.canView': true } }] }),
    );

    expect(read).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: { departments: [{ name: 'Kho', permissions: { 'staff.canView': true } }] },
    });
  });

  it('a list part that is no list, an entry its schema refuses and a seventh-one-past-thirty own fields are told, each entry counted from 1', () => {
    const many = Array.from({ length: 31 }, (_, at) => ({ ...plate, key: `k${at}` }));

    expect(
      refusedWith(
        v2({
          departments: 'x',
          positions: [
            KHO,
            { name: '', permissions: {} },
            { name: 'A', permissions: { nope: true } },
            7,
          ],
          customFields: many,
          numbering: [],
        }),
      ),
    ).toEqual([
      { kind: 'invalid', part: 'departments' },
      { kind: 'item', part: 'positions', at: 2 },
      { kind: 'item', part: 'positions', at: 3 },
      { kind: 'item', part: 'positions', at: 4 },
      { kind: 'item', part: 'customFields', at: 31 },
      { kind: 'invalid', part: 'numbering' },
    ]);
  });

  it('a name twice in one list is told once, a key twice in the own fields too; the same name in the two lists is no problem', () => {
    expect(
      refusedWith(
        v2({
          departments: [KHO, { ...KHO }, { ...KHO }, MANAGER],
          positions: [KHO, MANAGER],
          customFields: [plate, { ...plate }],
        }),
      ),
    ).toEqual([
      { kind: 'twice', part: 'departments', name: 'Kho' },
      { kind: 'twice', part: 'customFields', name: 'plate' },
    ]);
    expect(readSettingsFile(v2({ departments: [KHO], positions: [KHO] })).kind).toBe('read');
  });

  it('the customers’ and the products’ own fields are two optional parts: a file without them reads as before, one with them is read as staff’s and written back to the same bytes', () => {
    const brand = { ...plate, key: 'brand' };
    expect(readSettingsFile(v2({ departments: [KHO] }))).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: { departments: [KHO].map((u) => ({ ...u })) },
    });
    const read = readSettingsFile(v2({ customerFields: [plate], productFields: [brand] }));
    expect(read).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: { customerFields: [plate], productFields: [brand] },
    });
    const text2 = settingsFileOf({ customerFields: [plate], productFields: [brand] }, 'minh-phat');
    expect(Object.keys(JSON.parse(text2) as object)).toEqual([
      'format',
      'version',
      'company',
      'customerFields',
      'productFields',
    ]);
  });

  it('a file that itself picks more fields on orders than a save takes is refused by that part; as many as it takes is read', () => {
    const picked = (count: number) =>
      Array.from({ length: count }, (_, at) => ({
        key: `p${at}`,
        label: { vi: 'Cỡ', en: 'Size' },
        kind: 'words',
        inList: false,
        pickedOnOrder: true,
      }));
    const over = PICKED_FIELDS_MAX + 1;
    expect(refusedWith(v2({ customFields: picked(over), productFields: picked(over) }))).toEqual([
      { kind: 'picksMost', part: 'customFields', count: over, most: PICKED_FIELDS_MAX },
      { kind: 'picksMost', part: 'productFields', count: over, most: PICKED_FIELDS_MAX },
    ]);
    expect(readSettingsFile(v2({ productFields: picked(PICKED_FIELDS_MAX) })).kind).toBe('read');
  });

  it('a refused key, too many, a part that is no list and a key twice in a list part name that part', () => {
    const many = Array.from({ length: 31 }, (_, at) => ({ ...plate, key: `k${at}` }));
    expect(
      refusedWith(
        v2({
          customerFields: [{ ...plate, key: 'phone' }],
          productFields: many,
        }),
      ),
    ).toEqual([
      { kind: 'fieldKey', key: 'phone', part: 'customerFields' },
      { kind: 'item', part: 'productFields', at: 31 },
    ]);
    expect(refusedWith(v2({ customerFields: [plate, { ...plate }] }))).toEqual([
      { kind: 'twice', part: 'customerFields', name: 'plate' },
    ]);
    expect(refusedWith(v2({ productFields: 'x' }))).toEqual([
      { kind: 'invalid', part: 'productFields' },
    ]);
  });

  it('mergeFields replaces by key, adds the new last and removes none', () => {
    const replaced = { ...plate, inList: false };
    const other = { ...plate, key: 'other' };
    expect(mergeFields([plate], [other, replaced])).toEqual([replaced, other]);
    expect(mergeFields([plate], [])).toEqual([plate]);
  });

  it('a file naming three of the nine sections reads as naming three: the others are not its answer', () => {
    const old = { branding: true, languages: false, staff: true };
    expect(readSettingsFile(v2({ shown: old }))).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: { shown: old },
    });
    expect(readSettingsFile(v2({ shown: { ...old, customers: false } }))).toMatchObject({
      parts: { shown: { ...old, customers: false } },
    });
  });

  it('a numbering the save would refuse is told as a whole', () => {
    expect(refusedWith(v2({ numbering: { prefix: 'ab', digits: 3 } }))).toEqual([
      { kind: 'numbering' },
    ]);
    expect(refusedWith(v2({ numbering: { prefix: '', digits: 1 } }))).toEqual([
      { kind: 'numbering' },
    ]);
    expect(refusedWith(v2({ numbering: { prefix: 'A', digits: 3, more: 1 } }))).toEqual([
      { kind: 'numbering' },
    ]);
  });
});

describe('the staff parts of a stored setup, and a file merged into it', () => {
  const stored: StaffSetup = {
    departments: [
      {
        id: 'd1',
        name: 'Kho',
        colourSlot: 1,
        permissions: { 'staff.canView': true },
        extra: { a: 1 },
      },
      { id: 'd2', name: 'Văn phòng', colourSlot: 2, permissions: {}, extra: {} },
    ],
    positions: [{ id: 'p1', name: 'Quản lý', permissions: {}, extra: {} }],
    customFields: [plate],
    numbering: { prefix: 'NV-', digits: 3 },
    extra: { z: 1 },
  };
  const other: CustomField = { ...plate, key: 'size', label: { vi: 'Cỡ', en: 'Size' } };

  it('a setup’s parts are its units by name, its fields and numbering, the defaults where it says nothing', () => {
    expect(staffPartsOf(stored)).toEqual({
      departments: [
        { name: 'Kho', permissions: { 'staff.canView': true } },
        { name: 'Văn phòng', permissions: {} },
      ],
      positions: [{ name: 'Quản lý', permissions: {} }],
      customFields: [plate],
      numbering: { prefix: 'NV-', digits: 3 },
    });
    expect(staffPartsOf({ departments: [], positions: [] })).toEqual({
      departments: [],
      positions: [],
      customFields: [],
      numbering: DEFAULT_NUMBERING,
    });
  });

  it('a match by name keeps its id and extra and takes the file’s permissions, a new name is added last with no id, a unit the file lacks stays', () => {
    const { setup } = mergeStaff(
      {
        departments: [
          { name: 'Kho', permissions: { 'orders.canView': true } },
          { name: 'Xe', permissions: {} },
        ],
        positions: [{ name: 'Thủ kho', permissions: { 'staff.canEdit': true } }],
      },
      stored,
    );

    expect(setup.departments).toEqual([
      {
        id: 'd1',
        name: 'Kho',
        colourSlot: 1,
        permissions: { 'orders.canView': true },
        extra: { a: 1 },
      },
      { id: 'd2', name: 'Văn phòng', colourSlot: 2, permissions: {}, extra: {} },
      { name: 'Xe', permissions: {}, extra: {} },
    ]);
    expect(setup.positions).toEqual([
      { id: 'p1', name: 'Quản lý', permissions: {}, extra: {} },
      { name: 'Thủ kho', permissions: { 'staff.canEdit': true }, extra: {} },
    ]);
  });

  it('own fields go by key (the file’s replace, new ones come last, none is removed), the numbering is the file’s, extra stays as stored', () => {
    const replaced = { ...plate, inList: false };
    const { setup } = mergeStaff(
      { customFields: [other, replaced], numbering: { prefix: 'X', digits: 5 } },
      stored,
    );

    expect(setup.customFields).toEqual([replaced, other]);
    expect(setup.numbering).toEqual({ prefix: 'X', digits: 5 });
    expect(setup.extra).toEqual({ z: 1 });
    expect(setup.departments).toEqual(stored.departments);
  });

  it('a part the file does not hold stays as stored, and a setup without own fields or numbering sends none', () => {
    expect(mergeStaff({}, stored).setup).toEqual(stored);
    const bare = mergeStaff({}, { departments: [], positions: [], extra: {} });

    expect(bare.setup).toEqual({ departments: [], positions: [], extra: {} });
    expect(
      mergeStaff(
        { customFields: [], numbering: DEFAULT_NUMBERING },
        { departments: [], positions: [], extra: {} },
      ).setup,
    ).toMatchObject({ customFields: [], numbering: DEFAULT_NUMBERING });
  });

  it('a file’s unit that matches a name the client holds twice is named, so no file unit gives its permissions to two stored units', () => {
    const twice = {
      ...stored,
      departments: [
        { id: 'd1', name: 'Kho', colourSlot: 1, permissions: {}, extra: {} },
        { id: 'd9', name: 'Kho', colourSlot: 2, permissions: {}, extra: {} },
        { id: 'd2', name: 'Xe', colourSlot: 3, permissions: {}, extra: {} },
      ],
      positions: [
        { id: 'p1', name: 'Lái', permissions: {}, extra: {} },
        { id: 'p2', name: 'Lái', permissions: {}, extra: {} },
      ],
    };
    const unit = (name: string) => ({ name, permissions: {} });

    expect(
      mergeStaff({ departments: [unit('Kho'), unit('Xe')], positions: [unit('Lái')] }, twice)
        .heldTwice,
    ).toEqual([
      { part: 'departments', name: 'Kho', inFile: true },
      { part: 'positions', name: 'Lái', inFile: true },
    ]);
    // A stored duplicate the file does not name is named too (the save's schema refuses it), marked as not in the file.
    expect(mergeStaff({ departments: [unit('Xe')] }, twice).heldTwice).toEqual([
      { part: 'departments', name: 'Kho', inFile: false },
    ]);
    // A part the file does not hold is not saved, so not read.
    expect(mergeStaff({}, twice).heldTwice).toEqual([]);
  });

  it('the merged own fields are counted: the file’s new ones beside the stored, the stored kept', () => {
    const many = (count: number, from = 0) =>
      Array.from({ length: count }, (_, at) => ({ ...plate, key: `f${from + at}` }));
    const holds = { ...stored, customFields: many(20) };

    expect(mergeStaff({ customFields: many(15, 10) }, holds).fieldCount).toBe(25);
    expect(mergeStaff({ customFields: many(15, 100) }, holds).fieldCount).toBe(35);
    expect(mergeStaff({}, holds).fieldCount).toBe(20);
    expect(mergeStaff({}, { departments: [], positions: [], extra: {} }).fieldCount).toBe(0);
    expect(MAX_CUSTOM_FIELDS).toBe(30);
  });
});

const view = (company: string, kind: string, version: string) => ({
  address: `/api/pictures/${company}/${kind}?v=${version}`,
  version,
});
const doc = (pictures: Partial<ConfigDoc['pictures']>): ConfigDoc => ({
  config,
  version: 'c1',
  pictures: {
    logo: null,
    'logo-on-colour': null,
    'tab-icon': null,
    'app-icon': null,
    ...pictures,
  },
});

describe('the line of steps', () => {
  const of = (version: number, more: object) =>
    text({ format: 'credo-settings', version, company: 'minh-phat', ...more });

  it('own-statuses#17: carries the company’s line out and in, whole, and a company with none writes credo’s default', () => {
    for (const line of [DEMO_OWN_LINE, DEFAULT_LINE]) {
      const written = settingsFileOf({ line }, 'minh-phat');
      const file = JSON.parse(written) as { version: number; line: object };
      expect(file.version).toBe(5);
      expect(file.line).toEqual(line);
      expect(readSettingsFile(written)).toEqual({
        kind: 'read',
        company: 'minh-phat',
        parts: { line },
      });
    }
  });

  it('writes one line the same, whatever order its keys are held in, and again as read back', () => {
    const turned = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(turned);
      if (value === null || typeof value !== 'object') return value;
      return Object.fromEntries(
        Object.entries(value)
          .reverse()
          .map(([key, held]) => [key, turned(held)]),
      );
    };
    const written = settingsFileOf({ line: DEMO_OWN_LINE }, 'minh-phat');
    expect(settingsFileOf({ line: turned(DEMO_OWN_LINE) as Line }, 'minh-phat')).toBe(written);
    const read = readSettingsFile(written) as { parts: Partial<ClientConfiguration> };
    expect(settingsFileOf(read.parts, 'minh-phat')).toBe(written);
    // a held line the schema would now refuse (a word over its limit) is still written
    const long = { steps: [], confirmed: { word: { vi: 'x'.repeat(500), en: 'x' } } };
    expect(settingsFileOf({ line: long }, 'minh-phat')).toContain('x'.repeat(500));
  });

  it('own-statuses#17: a line the check refuses names the reason and where', () => {
    const steps = [{ key: 'left', word: { vi: 'x', en: 'x' } }];
    for (const [line, problem, at] of [
      ['x', 'shape', ''],
      [
        { steps: [], confirmed: { word: { vi: 'a', en: 'a' }, colour: '#ff0000' } },
        'shape',
        'confirmed.colour',
      ],
      [{ steps }, 'key', 'left'],
      [{ steps: [], stock: { hold: 'packed', out: 'delivered' } }, 'hold', 'packed'],
      [{ steps: [], stock: { hold: null, out: 'left' } }, 'out', 'left'],
    ] as const) {
      expect(refusedWith(of(5, { line }))).toEqual([{ kind: 'line', problem, at }]);
    }
  });

  it('refuses a file of any version that holds the old statuses, by their name, converting nothing', () => {
    for (const version of [3, 4, 5]) {
      expect(refusedWith(of(version, { flow: DEFAULT_FLOW }))).toEqual([
        { kind: 'unknown', key: 'flow' },
      ]);
    }
  });

  it('own-statuses#17: a file of an older version without the old statuses is read, and leaves the company’s line as it is', () => {
    for (const version of [3, 4, 5]) {
      expect(readSettingsFile(of(version, { settings: config }))).toEqual({
        kind: 'read',
        company: 'minh-phat',
        parts: { settings: config },
      });
    }
  });
});

describe('the pictures part, each by its address', () => {
  const v2 = (pictures: unknown) =>
    text({ format: 'credo-settings', version: 3, company: 'minh-phat', pictures });
  const problemsOf = (pictures: unknown) => {
    const read = readSettingsFile(v2(pictures));
    if (read.kind !== 'refused') throw new Error('expected a refusal');
    return read.problems;
  };

  it('is written last, the kinds in their order, each its address or null, a kind not given left out', () => {
    const file = JSON.parse(
      settingsFileOf(
        {
          pictures: {
            'app-icon': null,
            logo: '/api/pictures/minh-phat/logo?v=01KJ7Z8Q3X5M2N4P6R8T0VW001',
          },
        },
        'minh-phat',
      ),
    ) as { pictures: Record<string, unknown> };

    expect(Object.entries(file.pictures)).toEqual([
      ['logo', '/api/pictures/minh-phat/logo?v=01KJ7Z8Q3X5M2N4P6R8T0VW001'],
      ['app-icon', null],
    ]);
    expect(settingsFileOf(whole, 'minh-phat')).toBe(settingsFileOf(whole, 'minh-phat'));
    expect(settingsFileOf(whole, 'minh-phat')).toContain('"pictures": {');
  });

  it('a settings doc’s pictures are their addresses with their versions, none for a kind with nothing stored and for a drawn icon', () => {
    expect(
      picturesOf(
        doc({
          logo: view('minh-phat', 'logo', '01KJ7Z8Q3X5M2N4P6R8T0VW001'),
          'tab-icon': { address: 'x', version: '' },
        }),
        'minh-phat',
      ),
    ).toEqual({
      logo: '/api/pictures/minh-phat/logo?v=01KJ7Z8Q3X5M2N4P6R8T0VW001',
      'logo-on-colour': null,
      'tab-icon': null,
      'app-icon': null,
    });
  });

  it('reads each kind as null or as credo’s address for that very kind; a kind left out is not held', () => {
    expect(
      readSettingsFile(
        v2({ logo: '/api/pictures/hoa-sen/logo?v=01KJ7Z8Q3X5M2N4P6R8T0VW003', 'app-icon': null }),
      ),
    ).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: {
        pictures: {
          logo: '/api/pictures/hoa-sen/logo?v=01KJ7Z8Q3X5M2N4P6R8T0VW003',
          'app-icon': null,
        },
      },
    });
    expect(readSettingsFile(v2({}))).toMatchObject({ parts: { pictures: {} } });
  });

  it('refuses a line that is no credo picture address of its own kind, naming the picture, and a key that is no kind', () => {
    expect(
      problemsOf({
        logo: 'https://example.com/logo.png',
        'logo-on-colour': '/api/pictures/hoa-sen/logo?v=01KJ7Z8Q3X5M2N4P6R8T0VW004',
        'tab-icon': 'https://x.test/api/pictures/hoa-sen/tab-icon?v=01KJ7Z8Q3X5M2N4P6R8T0VW004',
        'app-icon': 3,
        banner: null,
      }),
    ).toEqual([
      { kind: 'picture', picture: 'logo' },
      { kind: 'picture', picture: 'logo-on-colour' },
      { kind: 'picture', picture: 'tab-icon' },
      { kind: 'picture', picture: 'app-icon' },
      { kind: 'unknown', key: 'banner', part: 'pictures' },
    ]);
  });

  it('a part that is no object is invalid as a whole', () => {
    expect(problemsOf([])).toEqual([{ kind: 'invalid', part: 'pictures' }]);
  });

  it('a file written from the parts reads back as them', () => {
    const read = readSettingsFile(settingsFileOf(whole, 'minh-phat'));
    expect(read).toEqual({ kind: 'read', company: 'minh-phat', parts: whole });
  });

  it('the copies are the pictures named at a version other than the one held, in the kinds’ order; null, a kind left out, an address that reads as none and the same version name none', () => {
    const now = picturesOf(
      doc({
        logo: view('minh-phat', 'logo', '01KJ7Z8Q3X5M2N4P6R8T0VW001'),
        'app-icon': view('minh-phat', 'app-icon', '01KJ7Z8Q3X5M2N4P6R8T0VW002'),
      }),
      'minh-phat',
    );

    expect(
      pictureCopies(
        {
          logo: '/api/pictures/hoa-sen/logo?v=01KJ7Z8Q3X5M2N4P6R8T0VW001',
          'logo-on-colour': '/api/pictures/hoa-sen/logo-on-colour?v=01KJ7Z8Q3X5M2N4P6R8T0VW005',
          'tab-icon': null,
          'app-icon': 'not an address',
        },
        now,
      ),
    ).toEqual([
      {
        picture: 'logo-on-colour',
        from: { code: 'hoa-sen', version: '01KJ7Z8Q3X5M2N4P6R8T0VW005' },
      },
    ]);
    expect(
      pictureCopies(
        {
          logo: '/api/pictures/hoa-sen/logo?v=01KJ7Z8Q3X5M2N4P6R8T0VW006',
          'app-icon': '/api/pictures/hoa-sen/app-icon?v=01KJ7Z8Q3X5M2N4P6R8T0VW007',
        },
        now,
      ),
    ).toHaveLength(2);
    expect(pictureCopies(undefined, now)).toEqual([]);
  });

  it('against the clients now: the version held is no row, one a named client holds is a row, one gone, changed, drawn since, moving or deleted is a problem naming the picture and the client, the client’s own address read against its own doc', () => {
    const now = doc({ logo: view('minh-phat', 'logo', '01KJ7Z8Q3X5M2N4P6R8T0VW011') });
    const file = {
      logo: '/api/pictures/hoa-sen/logo?v=01KJ7Z8Q3X5M2N4P6R8T0VW006',
      'logo-on-colour': '/api/pictures/hoa-sen/logo-on-colour?v=01KJ7Z8Q3X5M2N4P6R8T0VW008',
      'tab-icon': '/api/pictures/binh-an/tab-icon?v=01KJ7Z8Q3X5M2N4P6R8T0VW009',
      'app-icon': '/api/pictures/minh-phat/app-icon?v=01KJ7Z8Q3X5M2N4P6R8T0VW010',
    };
    const sources = {
      'hoa-sen': doc({
        logo: view('hoa-sen', 'logo', '01KJ7Z8Q3X5M2N4P6R8T0VW006'),
        'logo-on-colour': view('hoa-sen', 'logo-on-colour', '01KJ7Z8Q3X5M2N4P6R8T0VW012'),
      }),
      'binh-an': null,
    };

    const { rows, problems } = picturesAgainst(file, 'minh-phat', now, sources);

    expect(rows).toEqual([
      {
        picture: 'logo',
        now: now.pictures.logo,
        file: sources['hoa-sen'].pictures.logo,
        from: 'hoa-sen',
      },
    ]);
    expect(problems).toEqual([
      { kind: 'pictureGone', picture: 'logo-on-colour', company: 'hoa-sen' },
      { kind: 'pictureGone', picture: 'tab-icon', company: 'binh-an' },
      { kind: 'pictureGone', picture: 'app-icon', company: 'minh-phat' },
    ]);
    expect(
      picturesAgainst(
        { 'app-icon': '/api/pictures/minh-phat/app-icon?v=01KJ7Z8Q3X5M2N4P6R8T0VW010' },
        'minh-phat',
        doc({ 'app-icon': view('minh-phat', 'app-icon', '01KJ7Z8Q3X5M2N4P6R8T0VW007') }),
        {},
      ).problems,
    ).toHaveLength(1);
    expect(picturesAgainst(file, 'minh-phat', now, {}).rows).toEqual([]);
  });
});

describe('a file between companies with and without the layer everybody has', () => {
  const ALL = Object.fromEntries(PERMISSIONS.map((id) => [id, true]));
  const unit = (name: string, permissions: PermissionLayer, at: number) => ({
    id: `d${at}`,
    name,
    colourSlot: at,
    permissions,
    extra: {},
  });
  /** A company holding the layer: everything but orders ticked, a department that gives orders back and refuses customers. */
  const withLayer: StaffSetup = {
    departments: [
      unit('Sales', { 'orders.canView': true }, 1),
      unit('Kho', { 'customers.canView': false }, 2),
      unit('Plain', {}, 3),
    ],
    positions: [],
    base: { ...ALL, 'orders.canView': false },
    extra: {},
  };
  /** A company that holds none: a department holds what it allows. */
  const withoutLayer: StaffSetup = {
    departments: [
      unit('Sales', { 'orders.canView': true, 'staff.canView': true }, 1),
      unit('Kho', {}, 2),
      unit('Plain', { 'products.canView': true }, 3),
    ],
    positions: [],
    extra: {},
  };
  /** A company holding another layer, with the same names. */
  const otherLayer: StaffSetup = {
    departments: [unit('Sales', {}, 1), unit('Kho', {}, 2), unit('Plain', {}, 3)],
    positions: [],
    base: { 'staff.canView': true },
    extra: {},
  };
  const comesTo = (setup: StaffSetup, name: string) =>
    resolvePermissions([
      commonLayer(setup.base) ?? {},
      setup.departments.find((one) => one.name === name)?.permissions ?? {},
    ]);
  /** The file a company writes, read back, merged into another company's setup. */
  const imported = (from: StaffSetup, into: StaffSetup) => {
    const text = settingsFileOf(staffPartsOf(from), 'from');
    const read = readSettingsFile(text);
    if (read.kind !== 'read') throw new Error('the file was refused');
    const { setup } = mergeStaff(read.parts, into);
    return {
      text,
      setup,
      after: { ...into, departments: setup.departments as StaffSetup['departments'] },
    };
  };
  const pairs: [string, StaffSetup, StaffSetup][] = [
    ['with the layer into one with another layer', withLayer, otherLayer],
    ['with the layer into one without', withLayer, withoutLayer],
    ['without into one with the layer', withoutLayer, withLayer],
    [
      'without into one without',
      withoutLayer,
      { ...withoutLayer, departments: [unit('Plain', {}, 3)] },
    ],
  ];

  it.each(pairs)(
    'each department’s people come to the same rights, from a company %s',
    (_name, from, into) => {
      const { after } = imported(from, into);
      for (const name of ['Sales', 'Kho', 'Plain']) {
        expect(comesTo(after, name)).toEqual(comesTo(from, name));
      }
    },
  );

  it.each(pairs)(
    'the layer is neither given nor removed, from a company %s',
    (_name, from, into) => {
      const { setup } = imported(from, into);
      expect(setup).not.toHaveProperty('base');
      const saved = keptSetupParts(setup, into);
      expect(saved.base).toEqual(into.base);
      expect('base' in saved).toBe(into.base !== undefined);
    },
  );

  it('keeps a department that arrives as a refusal against the layer, and none where it comes to the layer’s own', () => {
    const kept = (setup: StaffSetup, name: string) =>
      setup.departments.find((one) => one.name === name)?.permissions;
    // a department that allows nothing, in a company whose layer allows all but orders: every right the layer allows is refused
    const narrow = imported(withoutLayer, withLayer).setup;
    expect(kept(narrow as StaffSetup, 'Kho')).toEqual(
      Object.fromEntries(
        PERMISSIONS.filter((id) => id !== 'orders.canView').map((id) => [id, false]),
      ),
    );
    // one that comes to the layer's own holds no value at all
    const same = imported({ ...withLayer, departments: [unit('Plain', {}, 3)] }, withLayer).setup;
    expect(kept(same as StaffSetup, 'Plain')).toEqual({});
    // a layer that allows only staff: the other department comes to its gaps
    const gaps = imported(withLayer, otherLayer).setup;
    expect(kept(gaps as StaffSetup, 'Sales')).toHaveProperty('orders.canView', true);
  });

  it('writes the layer nowhere: a company with it writes the departments as they come to, one without writes the same bytes as before', () => {
    const text = settingsFileOf(staffPartsOf(withLayer), 'from');
    expect(text).not.toContain('"base"');
    const written = JSON.parse(text) as { departments: FileUnit[] };
    const sales = written.departments[0];
    expect(sales.permissions['orders.canView']).toBe(true);
    expect(Object.keys(written.departments[1]?.permissions ?? {})).not.toContain(
      'customers.canView',
    );
    const old = settingsFileOf(staffPartsOf(withoutLayer), 'from');
    expect((JSON.parse(old) as { departments: FileUnit[] }).departments).toEqual([
      { name: 'Sales', permissions: { 'orders.canView': true, 'staff.canView': true } },
      { name: 'Kho', permissions: {} },
      { name: 'Plain', permissions: { 'products.canView': true } },
    ]);
    expect(old).not.toContain('"base"');
  });

  it('a file read for a company without the layer merges as it always did', () => {
    const file = {
      departments: [
        { name: 'Sales', permissions: { 'orders.canView': false, 'staff.canEdit': true } },
      ],
    };
    const { setup } = mergeStaff(file, withoutLayer);
    expect(setup.departments[0]?.permissions).toEqual({
      'orders.canView': false,
      'staff.canEdit': true,
    });
    expect(setup).not.toHaveProperty('base');
  });
});

describe('who presses each step, in the file', () => {
  // the same department names, ids of each company's own
  const here = [
    { id: 'aaaaaaaaaaaaaaaaaaaaaaaaaa', name: 'Kho' },
    { id: 'bbbbbbbbbbbbbbbbbbbbbbbbbb', name: 'Sales' },
  ];
  const there = [
    { id: 'cccccccccccccccccccccccccc', name: 'Sales' },
    { id: 'dddddddddddddddddddddddddd', name: 'Kho' },
  ];
  const person = 'pppppppppppppppppppppppppp';
  const left = 'llllllllllllllllllllllllll';
  const list = (departments: string[], people: string[] = [], without: string[] = []) => ({
    departments,
    people,
    without,
  });
  const lists = {
    'order/cancelled': list(
      [here[0].id, here[0].id, 'eeeeeeeeeeeeeeeeeeeeeeeeee'],
      [person],
      [left],
    ),
    'order/confirmed': list([], [person]),
    'order/nowhere': list([here[1].id]),
  };
  const written = { 'order/confirmed': [], 'order/cancelled': ['Kho'] };
  const read = (presses: unknown) =>
    readSettingsFile(
      JSON.stringify({ format: SETTINGS_FILE_FORMAT, version: 4, company: 'acme', presses }),
    );

  it('writes departments by name, the company’s own steps alone, and no person’s id', () => {
    const presses = filePressesOf(lists, here, DEFAULT_FLOW);
    expect(presses).toEqual(written);
    const text = settingsFileOf({ presses }, 'acme');
    expect(text).not.toContain(person);
    expect(text).not.toContain(left);
    expect(text).not.toContain(here[0].id);
    expect(readSettingsFile(text)).toEqual({ kind: 'read', company: 'acme', parts: { presses } });
  });

  it('writes the steps in one order, whatever order they are held in, and again as read back', () => {
    const text = settingsFileOf({ presses: written }, 'acme');
    const turned = Object.fromEntries(Object.entries(written).reverse());
    expect(settingsFileOf({ presses: turned }, 'acme')).toBe(text);
    const read = readSettingsFile(text) as { parts: Partial<ClientConfiguration> };
    expect(settingsFileOf(read.parts, 'acme')).toBe(text);
  });

  it('writes nothing for a company that limits no step: the same bytes as before', () => {
    expect(filePressesOf({}, here, DEFAULT_FLOW)).toBeUndefined();
    const before = settingsFileOf({ line: DEFAULT_LINE }, 'acme');
    expect(settingsFileOf({ line: DEFAULT_LINE, presses: {} }, 'acme')).toBe(before);
    expect(settingsFileOf({ line: DEFAULT_LINE, presses: undefined }, 'acme')).toBe(before);
  });

  it('limits the same departments in a company whose ids differ, keeping its own people', () => {
    const stored = {
      'order/cancelled': list([there[0].id], [person], [left]),
      'order/draft': list([], [person]),
    };
    expect(withKeptPeople(mergePresses(written, stored, there), stored)).toEqual({
      'order/cancelled': list([there[1].id], [person], [left]),
      'order/draft': list([], [person]),
      'order/confirmed': list([]),
    });
  });

  it('reads a step’s department once, and refuses what is no list of names', () => {
    expect(read({ 'order/cancelled': ['Kho', 'Kho'] })).toMatchObject({
      parts: { presses: { 'order/cancelled': ['Kho'] } },
    });
    for (const bad of [
      [],
      { prepared: ['Kho'] },
      { 'order/cancelled': 'Kho' },
      { 'order/cancelled': [''] },
      Object.fromEntries(Array.from({ length: 61 }, (_, at) => [`order/s${at}`, []])),
    ]) {
      expect(read(bad)).toEqual({
        kind: 'refused',
        problems: [{ kind: 'invalid', part: 'presses' }],
      });
    }
  });

  it('refuses the list of the step a give lands on, and writes none of it into a file', () => {
    const flow: FlowConfig = {
      kinds: {
        order: {
          statuses: [{ key: 'sent', stage: 'confirmed', word: { vi: 'Gửi', en: 'Sent' } }],
          moves: [],
          given: 'sent',
        },
      },
      rules: [],
    };

    expect(
      pressesProblems({ 'order/sent': ['Kho'] }, { stored: {}, departments: here, flow }),
    ).toEqual([{ kind: 'pressGiven', step: 'order/sent' }]);
    expect(filePressesOf({ 'order/sent': list([]), 'order/draft': list([]) }, here, flow)).toEqual({
      'order/draft': [],
    });
  });

  it('tells a step the statuses lack and a department nobody holds', () => {
    const of = { stored: {}, departments: here, flow: DEFAULT_FLOW };
    expect(pressesProblems(undefined, of)).toEqual([]);
    expect(
      pressesProblems({ 'order/confirmed': ['Kho', 'Kế toán'], 'order/packed': ['Kho'] }, of),
    ).toEqual([
      { kind: 'pressDepartment', step: 'order/confirmed', name: 'Kế toán' },
      { kind: 'pressStep', step: 'order/packed' },
    ]);
    const stored = Object.fromEntries(
      Array.from({ length: 60 }, (_, at) => [`order/s${at}`, list([])]),
    );
    expect(pressesProblems({ 'order/confirmed': [] }, { ...of, stored })).toEqual([
      { kind: 'invalid', part: 'presses' },
    ]);
  });
});

describe('the settings file and the orders’ own fields', () => {
  it('writes no part for a company with no field, so its file is the one it always wrote', () => {
    const { orderFields: _none, ...without } = whole;
    expect(settingsFileOf({ ...whole, orderFields: [] }, 'minh-phat')).toBe(
      settingsFileOf(without, 'minh-phat'),
    );
    expect(settingsFileOf(whole, 'minh-phat')).toContain('"onNote": true');
  });
});
