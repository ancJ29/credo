import { describe, expect, it } from 'vitest';
import type { TenantConfig } from './config';
import {
  SETTINGS_FILE_FORMAT,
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
