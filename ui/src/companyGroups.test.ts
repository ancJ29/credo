import type { SignInMethods, StaffSwitches } from '@credo/shared';
import type { TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';
import { companyAddress, methodsLine, storageLine, switchesLine } from './companyGroups';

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
