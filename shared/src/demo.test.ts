import { describe, expect, it } from 'vitest';
import { tenantConfigSchema } from './config';
import {
  DEMO_CUSTOM_FIELDS,
  DEMO_CUSTOMER_FIELDS,
  DEMO_CUSTOMERS,
  DEMO_PRODUCT_FIELDS,
  DEMO_PRODUCTS,
  DEMO_CLIENTS,
  DEMO_CODE,
  DEMO_CONFIG,
  DEMO_EMPLOYEES,
  DEMO_IMPORT_ROWS,
  DEMO_MORE_EMPLOYEES,
  DEMO_INVITED_NAME,
  DEMO_COLLEAGUE_ID,
  DEMO_JOIN_TOKEN,
  DEMO_LOGO,
  DEMO_OPERATOR_ID,
  DEMO_PASSKEYS,
  DEMO_PERSON_PASSKEYS,
  DEMO_SIGN_UPS,
  DEMO_PERSON_PASSKEYS_CODE,
  DEMO_TEAM,
  DEMO_PHOTOS,
  DEMO_SERVICES,
  DEMO_STAFF_SETUP,
  OPERATOR_NAME,
} from './demo';
import { customFieldsSchema, dayIsValid, fieldValueIsValid } from './fields';
import { photoIsValid } from './photo';
import { clientCodeSchema } from './records';
import { ownPasskeyListReplySchema } from './signins';
import { signUpListReplySchema } from './signups';
import { employeeSchema, savedColourSlots, staffConfig, staffSetupSchema } from './staff';
import {
  joinTokenSchema,
  operatorItemSchema,
  passkeyListReplySchema,
  servicesReplySchema,
} from './wire';

describe('the demo data set', () => {
  it('The demo company is a company’s settings the BFF would take, logo included', () => {
    expect(tenantConfigSchema.parse(DEMO_CONFIG)).toEqual(DEMO_CONFIG);
  });

  it('The demo logo’s tile is drawn in the demo company’s colour', () => {
    const svg = atob(DEMO_LOGO.split(',')[1]);
    expect(svg.match(/<rect[^>]* fill="([^"]+)"/)?.[1]).toBe(DEMO_CONFIG.colour);
  });

  it('The demo staff are the people and the setup the BFF would take, each person in a unit the setup holds', () => {
    expect(staffSetupSchema.safeParse(DEMO_STAFF_SETUP).data).toEqual(DEMO_STAFF_SETUP);
    expect(DEMO_STAFF_SETUP.departments.map((unit) => [unit.name, unit.colourSlot])).toEqual([
      ['Kho', 1],
      ['Văn phòng', 7],
      ['Giao hàng', 5],
    ]);
    expect(
      savedColourSlots(
        DEMO_STAFF_SETUP.departments.map(({ name }) => ({ name })),
        [],
      ).map((unit) => unit.colourSlot),
    ).toEqual(DEMO_STAFF_SETUP.departments.map((unit) => unit.colourSlot));
    const known = (units: { id: string }[], link: { id: string } | null) =>
      link === null || units.some((unit) => unit.id === link.id);
    for (const person of DEMO_EMPLOYEES) {
      expect(employeeSchema.safeParse(person).data, person.code).toEqual(person);
      expect(known(DEMO_STAFF_SETUP.departments, person.department), person.code).toBe(true);
      expect(known(DEMO_STAFF_SETUP.positions, person.position), person.code).toBe(true);
    }
    expect(new Set(DEMO_EMPLOYEES.map((person) => person.code)).size).toBe(DEMO_EMPLOYEES.length);
    expect(DEMO_EMPLOYEES.filter((person) => person.archived)).toHaveLength(1);
    expect(DEMO_EMPLOYEES.filter((person) => person.department === null)).toHaveLength(1);
    expect(
      DEMO_EMPLOYEES.filter((person) => Object.keys(person.permissions).length > 0),
    ).toHaveLength(2);
  });

  it('The demo environment’s thirty more people are people the BFF would take, in units the setup holds, with codes from EMP-0009 that no other person or import row uses, four locked, three in no department, and some with the company’s contract fields', () => {
    expect(DEMO_MORE_EMPLOYEES).toHaveLength(30);
    const known = (units: { id: string }[], link: { id: string } | null) =>
      link === null || units.some((unit) => unit.id === link.id);
    for (const person of DEMO_MORE_EMPLOYEES) {
      expect(employeeSchema.safeParse(person).data, person.code).toEqual(person);
      expect(known(DEMO_STAFF_SETUP.departments, person.department), person.code).toBe(true);
      expect(known(DEMO_STAFF_SETUP.positions, person.position), person.code).toBe(true);
      const stored = person.extra.started;
      if (stored !== undefined) expect(dayIsValid(`${stored as string}`), person.code).toBe(true);
    }
    const all = [...DEMO_EMPLOYEES, ...DEMO_MORE_EMPLOYEES];
    expect(new Set(all.map((person) => person.code)).size).toBe(38);
    expect(new Set(all.map((person) => person.id)).size).toBe(38);
    expect(DEMO_MORE_EMPLOYEES[0].code).toBe('EMP-0009');
    expect(DEMO_MORE_EMPLOYEES[29].code).toBe('EMP-0038');
    expect(DEMO_MORE_EMPLOYEES.filter((person) => person.archived)).toHaveLength(4);
    expect(DEMO_MORE_EMPLOYEES.filter((person) => person.department === null)).toHaveLength(3);
    expect(DEMO_MORE_EMPLOYEES.filter((person) => 'contract' in person.extra)).toHaveLength(10);
    const importCodes = DEMO_IMPORT_ROWS.flatMap((row) => (row.code ? [row.code] : []));
    expect(importCodes.filter((code) => all.some((person) => person.code === code))).toEqual([
      'EMP-0002',
    ]);
  });

  it('The demo’s products have two own fields, the brand a text shown in the list and the weight in kilograms a number, a setup the BFF would take, and every value a product holds is one its field takes', () => {
    expect(customFieldsSchema.safeParse(DEMO_PRODUCT_FIELDS).success).toBe(true);
    expect(
      DEMO_PRODUCT_FIELDS.map((field) => [field.key, field.kind, field.inList, field.label.vi]),
    ).toEqual([
      ['brand', 'text', true, 'Thương hiệu'],
      ['weight', 'number', false, 'Khối lượng (kg)'],
    ]);
    let held = 0;
    for (const product of DEMO_PRODUCTS) {
      for (const field of DEMO_PRODUCT_FIELDS) {
        const stored = product.extra[field.key];
        if (stored === undefined) continue;
        held += 1;
        expect(
          fieldValueIsValid(field, `${stored as string}`, 'en'),
          `${product.code} ${field.key}`,
        ).toBe(true);
      }
    }
    // some hold a brand, some a weight, some neither (a service, and a product whose name already says all)
    expect(DEMO_PRODUCTS.filter((one) => one.extra['brand'] !== undefined)).toHaveLength(3);
    expect(DEMO_PRODUCTS.filter((one) => one.extra['weight'] !== undefined)).toHaveLength(3);
    expect(DEMO_PRODUCTS.some((one) => Object.keys(one.extra).length === 0)).toBe(true);
    expect(held).toBe(6);
  });

  it('The demo’s customers have two own fields, the group a choice shown in the list and the tax number a text, a setup the BFF would take, and every value a customer holds is one its field takes', () => {
    expect(customFieldsSchema.safeParse(DEMO_CUSTOMER_FIELDS).success).toBe(true);
    expect(
      DEMO_CUSTOMER_FIELDS.map((field) => [field.key, field.kind, field.inList, field.label.vi]),
    ).toEqual([
      ['group', 'choice', true, 'Nhóm khách hàng'],
      ['taxId', 'text', false, 'Mã số thuế'],
    ]);
    expect(DEMO_CUSTOMER_FIELDS[0].options.map((option) => option.label.vi)).toEqual([
      'Đại lý',
      'Nhà thầu',
      'Khách lẻ',
    ]);
    let held = 0;
    for (const customer of DEMO_CUSTOMERS) {
      for (const field of DEMO_CUSTOMER_FIELDS) {
        const stored = customer.extra[field.key];
        if (stored === undefined) continue;
        held += 1;
        expect(
          fieldValueIsValid(field, `${stored as string}`, 'en'),
          `${customer.code} ${field.key}`,
        ).toBe(true);
      }
    }
    // every customer has a group, and some a tax number
    expect(DEMO_CUSTOMERS.every((customer) => customer.extra['group'] !== undefined)).toBe(true);
    expect(held).toBeGreaterThan(DEMO_CUSTOMERS.length);
    expect(held).toBeLessThan(DEMO_CUSTOMERS.length * 2);
  });

  it('The demo setup switches the second phone, the photo, the short name, the ID card, the licence, the start date, the birth date and the address on, holds one field of each kind and numbers codes as EMP- and 4 digits; every value a person holds is one its field takes, and the photos are ones the BFF would take', () => {
    const { fields, customFields, numbering } = staffConfig(DEMO_STAFF_SETUP);

    expect(fields).toEqual({
      personalPhone: true,
      avatar: true,
      email: true,
      // the data set's setup says nothing of it, so QR sign-in is on, as for every setup that never set it
      qr: true,
      passkey: true,
      shortName: true,
      idCard: true,
      licence: true,
      startDate: true,
      birthDate: true,
      address: true,
    });
    expect(customFields.map((field) => field.kind).sort()).toEqual([
      'choice',
      'date',
      'number',
      'text',
    ]);
    expect(numbering).toEqual({ prefix: 'EMP-', digits: 4 });
    for (const person of DEMO_EMPLOYEES) {
      for (const key of ['startDate', 'birthDate'] as const) {
        const day = person.personal?.[key];
        if (day !== undefined) expect(dayIsValid(day), `${person.code} ${key}`).toBe(true);
      }
      for (const field of customFields) {
        const stored = person.extra[field.key];
        if (stored === undefined) continue;
        expect(
          fieldValueIsValid(field, `${stored as string | number}`, 'en'),
          `${person.code} ${field.key}`,
        ).toBe(true);
      }
    }
    const photos = Object.entries(DEMO_PHOTOS);
    expect(photos).toHaveLength(1);
    for (const [owner, photo] of photos) {
      expect(DEMO_EMPLOYEES.some((person) => person.id === owner)).toBe(true);
      expect(photoIsValid(photo)).toBe(true);
    }
  });
});

describe('the demo clients', () => {
  it('The operator’s list holds three invented clients, the demo company among them, each made at noon UTC so its day reads the same in every zone', () => {
    expect(DEMO_CLIENTS).toHaveLength(3);
    expect(new Set(DEMO_CLIENTS.map((client) => client.code)).size).toBe(3);
    expect(DEMO_CLIENTS.map((client) => client.code)).toContain(DEMO_CODE);
    for (const client of DEMO_CLIENTS) {
      expect(clientCodeSchema.safeParse(client.code).success, client.code).toBe(true);
      expect(new Date(client.madeAt).getUTCHours(), client.code).toBe(12);
      expect(new Date(client.madeAt).getUTCMinutes(), client.code).toBe(0);
    }
  });
});

describe('the data set’s company waiting for approval', () => {
  it('holds one waiting request, sent at noon UTC before the data set’s today, on a code no company holds', () => {
    expect(DEMO_SIGN_UPS).toHaveLength(1);
    expect(signUpListReplySchema.safeParse({ signUps: DEMO_SIGN_UPS }).success).toBe(true);
    for (const one of DEMO_SIGN_UPS) {
      expect(new Date(one.sentAt).getUTCHours(), one.code).toBe(12);
      expect(new Date(one.sentAt).getUTCMinutes(), one.code).toBe(0);
      expect(one.sentAt, one.code).toBeLessThan(Date.UTC(2026, 10, 4));
      expect(clientCodeSchema.safeParse(one.code).success, one.code).toBe(true);
      expect(
        DEMO_CLIENTS.map((client) => client.code),
        one.code,
      ).not.toContain(one.code);
    }
  });
});

describe('the data set’s person with passkeys', () => {
  it('Lan holds two, an iPhone’s used on 3 November and a PC’s never, each made at noon UTC before the data set’s today', () => {
    expect(DEMO_PERSON_PASSKEYS).toHaveLength(2);
    expect(DEMO_PERSON_PASSKEYS.map((one) => one.name)).toEqual([
      'iPhone · Safari',
      'Windows · Chrome',
    ]);
    expect(DEMO_PERSON_PASSKEYS.map((one) => one.lastUsedAt)).toEqual([
      Date.UTC(2026, 10, 3, 12),
      null,
    ]);
    expect(new Set(DEMO_PERSON_PASSKEYS.map((one) => one.id)).size).toBe(2);
    for (const one of DEMO_PERSON_PASSKEYS) {
      expect(new Date(one.addedAt).getUTCHours(), one.id).toBe(12);
      expect(one.addedAt, one.id).toBeLessThan(Date.UTC(2026, 10, 4));
    }
    expect(ownPasskeyListReplySchema.safeParse({ passkeys: DEMO_PERSON_PASSKEYS }).success).toBe(
      true,
    );
    expect(DEMO_EMPLOYEES[0].code).toBe(DEMO_PERSON_PASSKEYS_CODE);
  });
});

describe('the demo operator', () => {
  it('The operator holds two passkeys, one used and one not yet, each made at noon UTC; the invited one has a join link in the token’s form', () => {
    expect(passkeyListReplySchema.safeParse({ passkeys: DEMO_PASSKEYS }).success).toBe(true);
    expect(DEMO_PASSKEYS).toHaveLength(2);
    expect(DEMO_PASSKEYS.filter((passkey) => passkey.lastUsedAt === null)).toHaveLength(1);
    expect(DEMO_PASSKEYS.map((passkey) => passkey.name)).toEqual(['Mac · Chrome', null]);
    for (const passkey of DEMO_PASSKEYS) {
      expect(new Date(passkey.addedAt).getUTCHours(), passkey.id).toBe(12);
    }
    expect(joinTokenSchema.safeParse(DEMO_JOIN_TOKEN).success).toBe(true);
    expect(DEMO_OPERATOR_ID).not.toBe('');
    expect(DEMO_INVITED_NAME).not.toBe(OPERATOR_NAME);
  });

  it('B1: The roster holds the operator, a colleague whose adder is deleted and the invited one, each a line the roster’s schema parses, at noon UTC', () => {
    expect(DEMO_TEAM.map((one) => [one.name, one.state, one.passkeys])).toEqual([
      [OPERATOR_NAME, 'active', DEMO_PASSKEYS.length],
      ['Minh Quân', 'active', 1],
      [DEMO_INVITED_NAME, 'invited', 0],
    ]);
    expect(DEMO_TEAM[0]?.id).toBe(DEMO_OPERATOR_ID);
    expect(DEMO_TEAM[1]?.id).toBe(DEMO_COLLEAGUE_ID);
    // the command line's, a deleted operator's (no adder, not the terminal's), an operator's
    expect(DEMO_TEAM.map((one) => [one.addedBy, one.addedByTerminal])).toEqual([
      [null, true],
      [null, false],
      [OPERATOR_NAME, false],
    ]);
    expect(DEMO_TEAM.find((one) => one.state === 'invited')?.signedInAt).toBeNull();
    for (const one of DEMO_TEAM) {
      expect(operatorItemSchema.safeParse({ ...one, you: false }).success, one.name).toBe(true);
      expect(new Date(one.addedAt).getUTCHours(), one.name).toBe(12);
    }
  });
});

describe('the demo services', () => {
  it('C: The services hold one build and a drifted one that differ, as the BFF would answer them, checked at noon UTC so the time reads the same in every whole-hour zone', () => {
    const reply = (build: string) => ({
      build: DEMO_SERVICES.build,
      storage: { build, ms: DEMO_SERVICES.storageMs },
    });
    expect(servicesReplySchema.safeParse(reply(DEMO_SERVICES.build)).success).toBe(true);
    expect(servicesReplySchema.safeParse(reply(DEMO_SERVICES.driftBuild)).success).toBe(true);
    expect(DEMO_SERVICES.driftBuild).not.toBe(DEMO_SERVICES.build);
    expect(DEMO_SERVICES.bffMs).toBeGreaterThan(DEMO_SERVICES.storageMs);
    expect(new Date(DEMO_SERVICES.checkedAt).getUTCHours()).toBe(12);
    expect(new Date(DEMO_SERVICES.checkedAt).getUTCMinutes()).toBe(0);
    expect(new Date(DEMO_SERVICES.checkedAt).getUTCSeconds()).toBe(0);
  });
});

describe('the demo staff’s short names and personal information', () => {
  it('Five people have a short name as the mock draws them, every ID card is invented and begins 000, the licence is the built-in one with no own field of it, and the office alone sees personal information', () => {
    const named = Object.fromEntries(DEMO_EMPLOYEES.map((p) => [p.code, p.shortName]));
    expect(Object.values(named).filter(Boolean)).toEqual(['Lan', 'Hùng T.', 'Châu', 'Tùng', 'Nam']);
    for (const person of DEMO_EMPLOYEES) {
      const card = person.personal?.idCard;
      if (card !== undefined) expect(card.startsWith('000'), person.code).toBe(true);
      expect(person.extra, person.code).not.toHaveProperty('licence');
      for (const key of ['startDate', 'birthDate', 'address']) {
        expect(person.extra, `${person.code} ${key}`).not.toHaveProperty(key);
      }
    }
    const tung = DEMO_EMPLOYEES.find((p) => p.code === 'EMP-0005');
    expect(tung?.personal?.licence).toEqual({
      number: 'C0054321',
      class: 'C',
      expires: '2029-08-21',
    });
    expect(DEMO_CUSTOM_FIELDS.map((field) => field.key)).not.toContain('licence');
    const holders = DEMO_STAFF_SETUP.departments.filter(
      (unit) => unit.permissions['staff.canSeePersonal'],
    );
    expect(holders.map((unit) => unit.name)).toEqual(['Văn phòng']);
  });
});
