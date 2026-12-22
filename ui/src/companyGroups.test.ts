import type { SignInMethods, StaffSwitches } from '@credo/shared';
import type { TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';
import {
  COMPANY_GROUPS,
  COMPANY_SECTIONS,
  companyAddress,
  methodsLine,
  shownLine,
  storageLine,
  switchesLine,
} from './companyGroups';

const t = ((key: string, options?: Record<string, string>) =>
  options ? `${key}:${JSON.stringify(options)}` : key) as unknown as TFunction;

const client = { code: 'binh-an', name: 'Bình An', madeAt: null, link: '/x' };
const NONE: StaffSwitches = {
  avatar: false,
  personalPhone: false,
  shortName: false,
  idCard: false,
  licence: false,
  birthDate: false,
  startDate: false,
  address: false,
};

describe('companyAddress', () => {
  it('names the company, or one group of it', () => {
    expect(companyAddress('binh-an')).toBe('/operator/clients/binh-an');
    expect(companyAddress('binh-an', 'move')).toBe('/operator/clients/binh-an/move');
  });
});

describe('the groups and the headings', () => {
  it('has seventeen groups, each under a heading, and the delete alone as the danger', () => {
    expect(COMPANY_GROUPS.map(({ id }) => id)).toEqual([
      'settings-shown',
      'branding',
      'languages',
      'settings-file',
      'flow',
      'order-setup',
      'delivery-setup',
      'sign-in-methods',
      'root-password',
      'staff-setup',
      'staff',
      'customer-setup',
      'product-setup',
      'prices',
      'stock',
      'move',
      'delete',
    ]);
    const headings = COMPANY_SECTIONS.map(({ section }) => section);
    expect(headings).toEqual(['brand', 'signIn', 'staff', 'lists', 'storage', 'danger']);
    expect(COMPANY_GROUPS.every(({ section }) => headings.includes(section))).toBe(true);
    expect(COMPANY_GROUPS.filter((group) => 'danger' in group).map(({ id }) => id)).toEqual([
      'delete',
    ]);
  });
});

describe('the cards lines', () => {
  it('names the methods that are on, each whole, in the order the page draws them', () => {
    const methods: SignInMethods = { code: true, email: false, qr: true, passkey: false };
    expect(methodsLine(methods, t)).toBe(
      'operator.methodCode, operator.methodQr'.replaceAll(' ', ' ').replace(', ', ', '),
    );
    expect(methodsLine(methods, ((key: string) => `Mã ${key}`) as unknown as TFunction)).toBe(
      'Mã operator.methodCode, Mã operator.methodQr',
    );
  });

  it('names the items that are on, or says none is', () => {
    expect(switchesLine(NONE, t)).toBe('operator.switchesNone');
    expect(switchesLine({ ...NONE, avatar: true, address: true }, t)).toBe(
      'setup.fieldPhoto, setup.fieldAddress',
    );
  });

  it('names the groups the company is shown, in the order the page draws them, or says none is', () => {
    const all = {
      branding: true,
      languages: true,
      staff: true,
      customers: true,
      orders: true,
      deliveries: true,
      products: true,
      prices: true,
      stock: true,
      flow: true,
    };
    expect(shownLine(all, t)).toBe(
      'settings.group.branding.name, settings.group.languages.name, settings.group.staff.name, settings.group.customers.name, settings.group.orders.name, settings.group.deliveries.name, settings.group.products.name, settings.group.prices.name, settings.group.stock.name, settings.group.flow.name',
    );
    expect(
      shownLine(
        {
          ...all,
          languages: false,
          staff: false,
          products: false,
          prices: false,
          stock: false,
          flow: false,
        },
        t,
      ),
    ).toBe(
      'settings.group.branding.name, settings.group.customers.name, settings.group.orders.name, settings.group.deliveries.name',
    );
    expect(
      shownLine(
        {
          branding: false,
          languages: false,
          staff: false,
          customers: false,
          orders: false,
          deliveries: false,
          products: false,
          prices: false,
          stock: false,
          flow: false,
        },
        t,
      ),
    ).toBe('operator.shownNone');
  });

  it('says the server, with the move under way', () => {
    expect(storageLine(client, t)).toBe('home');
    expect(storageLine({ ...client, box: 'b2' }, t)).toBe('b2');
    expect(storageLine({ ...client, move: { form: 'copying', box: 'b2' } }, t)).toBe(
      'operator.boxCopying:{"box":"home","to":"b2"}',
    );
    expect(storageLine({ ...client, box: 'b2', move: { form: 'sweeping', box: 'home' } }, t)).toBe(
      'operator.boxSweeping:{"box":"b2","from":"home"}',
    );
  });
});
