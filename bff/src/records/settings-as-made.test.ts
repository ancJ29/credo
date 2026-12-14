import { NO_SWITCHES } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { newSettings } from './settings';
import { settingsAsMade, startingConfig } from './clients';

const METHODS = { code: true, email: false, qr: true, passkey: false };
const made = () =>
  newSettings({
    config: startingConfig('Acme'),
    'signin-methods': METHODS,
    'staff-switches': NO_SWITCHES,
  });

describe('A settings record as a company is made', () => {
  it('is the settings under the index’s name, whole, the methods as they are and the switches all off', () => {
    expect(settingsAsMade(made(), 'Acme')).toBe(true);
    expect(settingsAsMade(newSettings({ config: startingConfig('Acme') }), 'Acme')).toBe(true);
    expect(settingsAsMade({}, 'Acme')).toBe(true);
  });

  it('is not once the name, a switch or the settings have been changed, or the record is no record', () => {
    expect(settingsAsMade(made(), 'Another name')).toBe(false);
    expect(
      settingsAsMade(
        newSettings({
          config: startingConfig('Acme'),
          'staff-switches': { ...NO_SWITCHES, avatar: true },
        }),
        'Acme',
      ),
    ).toBe(false);
    expect(
      settingsAsMade(
        newSettings({ config: { ...startingConfig('Acme'), colour: 'green' } }),
        'Acme',
      ),
    ).toBe(false);
    for (const data of [null, 'text', 7, []]) expect(settingsAsMade(data, 'Acme')).toBe(false);
  });

  it('is not where a part the company owns is there, a staff setup, the groups shown or one this version does not know', () => {
    const own = [
      { 'staff-setup': { departments: [], positions: [], extra: {} } },
      { 'settings-shown': { branding: false, languages: true, staff: true } },
      { 'a-part-of-a-later-release': { anything: true } },
    ];
    for (const part of own) {
      const [[name, record]] = Object.entries(part) as [string, unknown][];
      expect(settingsAsMade({ ...made(), ...{ [name]: { v: 'V1', record } } }, 'Acme'), name).toBe(
        false,
      );
    }
    expect(settingsAsMade({ ...made(), config: 'not a part' }, 'Acme')).toBe(false);
    expect(settingsAsMade({ ...made(), 'signin-methods': 5 }, 'Acme')).toBe(true);
  });
});
