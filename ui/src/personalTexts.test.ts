import type { StaffFields } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { personalToSend, refusedPersonal } from './personalTexts';
import { NO_PERSONAL } from './sees';

const ON: Required<StaffFields> = {
  personalPhone: true,
  avatar: true,
  email: true,
  qr: true,
  passkey: true,
  shortName: true,
  idCard: true,
  licence: true,
  birthDate: true,
  startDate: true,
  address: true,
};

const held = {
  ...NO_PERSONAL,
  idCard: '000100000005',
  licenceNumber: 'C1',
  licenceClass: 'C',
  licenceExpires: '2029-08-21',
  birthDate: '1985-01-30',
  startDate: '2023-08-21',
  address: ' 45 Lê Lợi ',
};

describe('what a save sends of the personal items', () => {
  it('sends every item typed, trimmed, and an item drawn with a value and emptied as null', () => {
    expect(personalToSend(ON, held, held)).toEqual({
      idCard: '000100000005',
      licence: { number: 'C1', class: 'C', expires: '2029-08-21' },
      birthDate: '1985-01-30',
      startDate: '2023-08-21',
      address: '45 Lê Lợi',
    });
    expect(personalToSend(ON, NO_PERSONAL, held)).toEqual({
      idCard: null,
      licence: null,
      birthDate: null,
      startDate: null,
      address: null,
    });
  });

  it('leaves out an item drawn empty and left empty, so the stored one stays', () => {
    expect(personalToSend(ON, NO_PERSONAL, NO_PERSONAL)).toEqual({});
    expect(personalToSend(ON, { ...NO_PERSONAL, address: 'Mới' })).toEqual({ address: 'Mới' });
  });

  it('sends nothing of an item the company does not keep', () => {
    const off = {
      ...ON,
      idCard: false,
      licence: false,
      birthDate: false,
      startDate: false,
      address: false,
    };
    expect(personalToSend(off, held, held)).toEqual({});
    expect(personalToSend(off, NO_PERSONAL, held)).toEqual({});
  });

  it('refuses an address over 500 characters, and not one the person already holds unchanged', () => {
    const long = { ...NO_PERSONAL, address: 'a'.repeat(501) };
    expect(refusedPersonal(ON, long)).toEqual(['address']);
    expect(refusedPersonal(ON, long, long)).toEqual([]);
  });
});
