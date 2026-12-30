import { describe, expect, it } from 'vitest';
import { readCompanyFile } from './company-file';
import { DEMO_OWN_LINE } from './demo';
import { STARTING_SWITCHES } from './fields';
import { DEFAULT_LINE } from './line';
import { SETTINGS_FILE_MAX_BYTES, settingsFileOf } from './settingsFile';

const config = {
  name: 'Mẫu',
  colour: '#2f7d6d',
  whiteHeader: true,
  whiteMenu: false,
  menuIcons: true,
  languages: ['vi' as const],
  defaultLanguage: 'vi' as const,
  formattedName: '<b>Mẫu</b>',
  description: 'Của công ty mẫu',
  markLetters: 'M',
  stock: true,
};

describe('a settings file read for a company yet to be made', () => {
  it('takes the settings but the name, the texts, the mark’s letters, the shop’s place and the printed and called phones, and no picture', () => {
    const read = readCompanyFile(
      settingsFileOf(
        {
          settings: {
            ...config,
            shopPlace: { address: '12 Lê Lợi', lat: 10.77, lng: 106.7 },
            deliverySlip: { on: true, phone: '0907500001' },
            customerTracking: { on: true, phone: '0907500001' },
          },
          pictures: { logo: null },
        },
        'mau',
      ),
    );

    expect(read).toEqual({
      kind: 'read',
      company: {
        settings: {
          colour: '#2f7d6d',
          whiteHeader: true,
          whiteMenu: false,
          menuIcons: true,
          languages: ['vi'],
          defaultLanguage: 'vi',
          stock: true,
          deliverySlip: { on: true },
          customerTracking: { on: true },
        },
        shown: {},
        staff: { departments: [], positions: [], extra: {} },
      },
    });
  });

  it('takes every part it holds, and leaves credo’s default statuses as the default', () => {
    const parts = {
      shown: { flow: true },
      signInMethods: { code: true, email: false, qr: false, passkey: false },
      staffSwitches: { ...STARTING_SWITCHES, idCard: true },
      departments: [{ name: 'Kho', permissions: { 'orders.canView': true } }],
      positions: [],
      customerFields: [],
      productFields: [],
      orderFields: [
        {
          key: 'channel',
          label: { vi: 'Kênh', en: 'Channel' },
          kind: 'text' as const,
          options: [],
          inList: false,
          onNote: true as const,
        },
      ],
      deliveryFields: [
        {
          key: 'crates',
          label: { vi: 'Số thùng', en: 'Crates' },
          kind: 'number' as const,
          options: [],
          inList: false,
        },
      ],
      line: DEMO_OWN_LINE,
      presses: { 'order/cancelled': ['Kho'] },
    };

    const read = readCompanyFile(settingsFileOf(parts, 'mau'));

    expect(read).toMatchObject({
      kind: 'read',
      company: {
        signInMethods: parts.signInMethods,
        customerFields: [],
        productFields: [],
        orderFields: parts.orderFields,
        deliveryFields: parts.deliveryFields,
        line: DEMO_OWN_LINE,
        presses: parts.presses,
      },
    });
    expect(read.kind === 'read' && read.company.staff.departments.map((one) => one.name)).toEqual([
      'Kho',
    ]);
    const plain = readCompanyFile(settingsFileOf({ line: DEFAULT_LINE }, 'mau'));
    expect(plain.kind === 'read' && 'line' in plain.company).toBe(false);
  });

  it('refuses what the file’s own read refuses, a file over the bound, and a list the company could not hold', () => {
    expect(readCompanyFile('{')).toEqual({ kind: 'refused', problems: [{ kind: 'not-json' }] });
    // counted in bytes, as the file is read, not in characters
    expect(readCompanyFile('ệ'.repeat(SETTINGS_FILE_MAX_BYTES / 2))).toEqual({
      kind: 'refused',
      problems: [{ kind: 'tooBig' }],
    });
    expect(
      readCompanyFile(settingsFileOf({ presses: { 'order/cancelled': ['Kho'] } }, 'mau')),
    ).toEqual({
      kind: 'refused',
      problems: [{ kind: 'pressDepartment', step: 'order/cancelled', name: 'Kho' }],
    });
  });
});
