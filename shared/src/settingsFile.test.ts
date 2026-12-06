import { describe, expect, it } from 'vitest';
import { tenantConfigSchema, type TenantConfig } from './config';
import {
  readSettingsFile,
  SETTINGS_FILE_FORMAT,
  SETTINGS_FILE_MAX_BYTES,
  SETTINGS_FILE_VERSION,
  settingsFileName,
  settingsFileOf,
} from './settingsFile';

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

type Parsed = { format: string; version: number; company: string; settings: TenantConfig };

describe('the settings file', () => {
  it('a copy holds the format’s name, version 1, the company’s code and the nine settings in the schema’s order, with two-space indents and a final newline; it holds no version tag, id or time, so two copies of unchanged settings are the same bytes', () => {
    const text = settingsFileOf(config, 'minh-phat');

    expect(SETTINGS_FILE_FORMAT).toBe('credo-settings');
    expect(SETTINGS_FILE_VERSION).toBe(1);
    expect(text.endsWith('}\n')).toBe(true);
    expect(text.startsWith('{\n  "format"')).toBe(true);
    const file = JSON.parse(text) as Parsed;
    expect(Object.keys(file)).toEqual(['format', 'version', 'company', 'settings']);
    expect(file.format).toBe('credo-settings');
    expect(file.version).toBe(1);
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
    expect(settingsFileOf({ ...config }, 'minh-phat')).toBe(text);
  });

  it('a copy holds the settings alone, whatever else the record given to it holds', () => {
    const held = { ...config, version: 'v7', id: 'tenant.x.config', at: 12345, logo: null };

    const file = JSON.parse(settingsFileOf(held, 'minh-phat')) as Parsed;

    expect(file.settings).toEqual(config);
    expect(Object.keys(file)).toEqual(['format', 'version', 'company', 'settings']);
  });

  it('a copy’s name is the company’s code and -settings.json', () => {
    expect(settingsFileName('minh-phat')).toBe('minh-phat-settings.json');
  });
});

const good = {
  format: 'credo-settings',
  version: 1,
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
    const read = readSettingsFile(settingsFileOf(config, 'minh-phat'));

    expect(read).toEqual({ kind: 'read', company: 'minh-phat', settings: config });
    expect(SETTINGS_FILE_MAX_BYTES).toBe(65536);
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
      text({ ...good, settings: undefined }),
      text({ ...good, settings: [] }),
      text({ ...good, version: 2, settings: 'x' }),
    ];
    for (const other of others) {
      expect(refusedWith(other), other).toEqual([{ kind: 'not-settings' }]);
    }
  });

  it('a file of another version is refused, naming what it holds', () => {
    expect(refusedWith(text({ ...good, version: 2 }))).toEqual([{ kind: 'version', version: '2' }]);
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
      { kind: 'missing', setting: 'name' },
      { kind: 'missing', setting: 'colour' },
      { kind: 'missing', setting: 'languages' },
      { kind: 'missing', setting: 'defaultLanguage' },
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
      ].map((setting) => ({ kind: 'invalid', setting })),
    );
  });

  it('a name, formatted name or description that is no text at all says so, apart from one that is only too long or empty', () => {
    expect(
      refusedWith(withSettings({ ...config, name: 5, formattedName: null, description: 7 })),
    ).toEqual(
      ['name', 'formattedName', 'description'].map((setting) => ({
        kind: 'invalid',
        setting,
        notText: true,
      })),
    );
    expect(refusedWith(withSettings({ ...config, name: '' }))).toEqual([
      { kind: 'invalid', setting: 'name' },
    ]);
  });

  it('the languages are checked as a whole whenever each parses alone: none, one twice, a default not among them', () => {
    for (const bad of [
      { languages: [], defaultLanguage: 'vi' },
      { languages: ['vi', 'vi'], defaultLanguage: 'vi' },
      { languages: ['en'], defaultLanguage: 'vi' },
    ]) {
      expect(refusedWith(withSettings({ ...config, ...bad }))).toEqual([
        { kind: 'invalid', setting: 'languages' },
      ]);
    }
    // another setting failing too: the problems are listed together, the languages' among them
    expect(
      refusedWith(
        withSettings({ ...config, colour: 'red', languages: ['en'], defaultLanguage: 'vi' }),
      ),
    ).toEqual([
      { kind: 'invalid', setting: 'colour' },
      { kind: 'invalid', setting: 'languages' },
    ]);
    // a language list that is not a list says nothing twice
    expect(refusedWith(withSettings({ ...config, languages: 'vi' }))).toEqual([
      { kind: 'invalid', setting: 'languages' },
    ]);
  });

  it('a key that is no setting, among the settings or beside them, is refused naming the key, after the settings’ own problems', () => {
    expect(
      refusedWith(withSettings({ ...config, logo: 'x', colour: 'red', extra: 1 }, { note: 'hi' })),
    ).toEqual([
      { kind: 'invalid', setting: 'colour' },
      { kind: 'unknown', key: 'logo' },
      { kind: 'unknown', key: 'extra' },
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
      settings: {
        ...config,
        whiteHeader: false,
        whiteMenu: false,
        menuIcons: false,
        formattedName: '',
        description: '',
      },
    });
  });

  it('what the file’s check refuses, the save’s schema refuses, and what it reads, the schema takes', () => {
    const settings = { ...config, languages: ['en', 'vi'], defaultLanguage: 'en' };
    const read = readSettingsFile(withSettings(settings));

    if (read.kind !== 'read') throw new Error('expected a read');
    expect(tenantConfigSchema.safeParse(read.settings).success).toBe(true);
    expect(tenantConfigSchema.safeParse({ ...settings, colour: 'red' }).success).toBe(false);
    expect(readSettingsFile(withSettings({ ...settings, colour: 'red' })).kind).toBe('refused');
  });
});
