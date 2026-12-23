import { EVERY_SIGN_IN_METHOD, readSettingsFile, staffPartsOf } from '@credo/shared';
import { DEMO_CONFIG, DEMO_STAFF_SETUP, DEMO_STAFF_SWITCHES } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { paletteOfColour } from './design-system/palettes';
import { DICTIONARIES } from './i18n';
import { DEMO_SETTINGS_COMPANY, demoImportFile, listFile, readListFile } from './importDemo';
import { readFirstSheet } from './importFile';

describe('a list file made from rows', () => {
  it('has the list’s headings in the language and the rows by column, and the page reads it: rows that hold, a code already there, a row refused', async () => {
    const file = await listFile(
      'products',
      'en',
      [
        { code: 'SP-101', name: 'Cement', unit: 'bag', price: '95.000' },
        {
          code: 'sp-102',
          name: 'Sand',
          unit: 'm³',
          price: '180000',
          stocked: DICTIONARIES.en.lists.no,
        },
        { code: 'SP-002', name: 'Held', unit: 'bag', price: '1000' },
        { code: 'SP-103', name: 'Rebar', unit: 'bar', price: 'negotiable' },
      ],
      'p.xlsx',
    );

    const table = await readFirstSheet(file);
    const checked = await readListFile('products', file, new Set(['SP-002']));

    expect(file.name).toBe('p.xlsx');
    expect(table[0]).toEqual(
      (['code', 'name', 'unit', 'price', 'stocked', 'note'] as const).map(
        (column) => DICTIONARIES.en.lists.columns[column],
      ),
    );
    expect(checked).toEqual({ holds: 2, taken: 1, refused: 1 });
  });

  it('leaves out the column it is told to, and a file that is refused as a whole is an error naming why', async () => {
    const file = await listFile('customers', 'en', [{ code: 'KH-1', name: 'A' }], 'c.xlsx', 'code');

    await expect(readListFile('customers', file, new Set())).rejects.toThrow(
      'refused as a whole: no-code',
    );
  });
});

describe('the camera’s file', () => {
  it('is the data set’s drawn picture as a PNG file, the one a walk chooses as the photo of a delivery', async () => {
    const file = await demoImportFile('en', 'photo');

    expect(file.name).toBe('photo.png');
    expect(file.type).toBe('image/png');
    expect([...new Uint8Array(await file.arrayBuffer()).slice(1, 4)]).toEqual([80, 78, 71]);
  });
});

describe('the demo’s two settings files', () => {
  it('the settings file comes from hoa-sen, holds every part and changes the demo company’s name, colour, description, passkey and Staff group alone, in either language', async () => {
    for (const language of ['vi', 'en'] as const) {
      const file = await demoImportFile(language, 'settings');
      const read = readSettingsFile(await file.text());

      expect(file.name).toBe('hoa-sen-settings.json');
      expect(file.type).toBe('application/json');
      if (read.kind !== 'read') throw new Error('expected a read');
      expect(read.company).toBe(DEMO_SETTINGS_COMPANY);
      expect(read.company).toBe('hoa-sen');
      const settings = read.parts.settings;
      if (!settings) throw new Error('expected the settings');
      expect(settings).toEqual({
        ...DEMO_CONFIG,
        name: 'Hoa Sen',
        colour: settings.colour,
        description: 'Vật liệu xây dựng, giao tận công trình',
      });
      expect(paletteOfColour(settings.colour)?.name).toBe('brick');
      expect(settings.colour).not.toBe(DEMO_CONFIG.colour);
      expect(paletteOfColour(DEMO_CONFIG.colour)?.name).toBe('steel');
      expect(read.parts.shown).toEqual({
        branding: true,
        languages: true,
        staff: false,
        customers: true,
        orders: true,
        deliveries: true,
        reconcile: true,
        products: true,
        prices: true,
        stock: true,
        flow: true,
      });
      expect(read.parts.signInMethods).toEqual(EVERY_SIGN_IN_METHOD);
      expect(read.parts.staffSwitches).toEqual(DEMO_STAFF_SWITCHES);
      const staff = staffPartsOf(DEMO_STAFF_SETUP);
      expect(read.parts.customFields).toEqual(staff.customFields);
      expect(read.parts.numbering).toEqual(staff.numbering);
      expect(read.parts.positions).toEqual([
        ...staff.positions,
        { name: 'Thủ kho', permissions: {} },
      ]);
      expect(read.parts.departments?.map((unit) => unit.name)).toEqual(
        staff.departments.map((unit) => unit.name),
      );
      expect(read.parts.departments?.[0]).toEqual({
        name: 'Kho',
        permissions: {
          'customers.canView': true,
          'staff.canView': true,
          'products.canView': true,
          'orders.canView': true,
          'deliveries.canView': true,
        },
      });
      expect(read.parts.departments?.slice(1)).toEqual(staff.departments.slice(1));
      expect(read.parts.pictures).toEqual({
        logo: null,
        'logo-on-colour': null,
        'tab-icon': null,
        'app-icon': null,
      });
    }
  });

  it('the wrong file holds six problems: the colour, the languages, a logo key, every sign-in method off, a department named twice and a logo that is an outside address', async () => {
    const file = await demoImportFile('en', 'settings-wrong');

    expect(file.name).toBe('settings-wrong.json');
    expect(readSettingsFile(await file.text())).toEqual({
      kind: 'refused',
      problems: [
        { kind: 'invalid', part: 'settings', setting: 'colour' },
        { kind: 'invalid', part: 'settings', setting: 'languages' },
        { kind: 'unknown', key: 'logo', part: 'settings' },
        { kind: 'methodsNone' },
        { kind: 'twice', part: 'departments', name: 'Kho' },
        { kind: 'picture', picture: 'logo' },
      ],
    });
  });
});
