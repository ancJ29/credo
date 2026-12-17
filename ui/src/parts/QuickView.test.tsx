import { DEMO_EMPLOYEES, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { type Employee, type EmployeeDoc, NO_FIELDS, type UserView } from '@credo/shared';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { QuickView, type QuickAct } from './QuickView';

const en = DICTIONARIES.en;
const root: UserView = { name: 'root', root: true, permissions: {} };
const viewer: UserView = { name: 'Bảo', root: false, permissions: { 'staff.canView': true } };

const personOf = (code: string, over: Partial<Employee> = {}): Employee => ({
  ...DEMO_EMPLOYEES.find((one) => one.code === code)!,
  ...over,
});
const docOf = (employee: Employee, ready = true): EmployeeDoc => ({
  employee,
  version: 'v1',
  signIn: { name: employee.code, ready },
});

const show = (
  doc: EmployeeDoc,
  user: UserView = root,
  setup = DEMO_STAFF_SETUP,
  language: 'en' | 'vi' = 'en',
) => {
  const page = { user, today: () => '2026-11-29' } as unknown as PageProps;
  const events = { onClose: vi.fn(), onAct: vi.fn<(what: QuickAct) => void>() };
  draw(<QuickView page={page} doc={doc} setup={setup} {...events} />, language);
  return { ...events, sheet: within(screen.getByRole('dialog')) };
};

describe('QuickView', () => {
  it('leads the line under the name with a short name that says more than the given name, in normal case and not as a chip', () => {
    const { sheet } = show(docOf(personOf('EMP-0002')));

    expect(sheet.getByText(/^Hùng T\. · EMP-0002$/)).toBeDefined();
  });

  it('names the owner in the line under the name, before the code', () => {
    const { sheet } = show(docOf(personOf('EMP-0001', { owner: true })));

    expect(sheet.getByText(new RegExp(`^${en.staff.owner} · .*EMP-0001$`))).toBeDefined();
  });

  it('draws the avatar and the department’s words in the department’s colour, and a person with no department in a dashed ring', () => {
    const lan = personOf('EMP-0001');
    const office = DEMO_STAFF_SETUP.departments.find((unit) => unit.id === lan.department?.id)!;
    const { sheet } = show(docOf(lan));
    expect(sheet.getByText(office.name).getAttribute('style')).toContain(
      `color: var(--credo-dept-${office.colourSlot})`,
    );
    expect(document.querySelector('.mantine-Avatar-root')!.getAttribute('style')).toContain(
      `--avatar-bg: var(--credo-dept-${office.colourSlot})`,
    );
    cleanup();
    show(docOf(personOf('EMP-0001', { department: null })));
    expect(document.querySelector('.mantine-Avatar-root')!.getAttribute('style')).toContain(
      'dashed',
    );
  });

  it('names the person with their avatar letters, status and code line, and offers the root every act, then the sections from the copy: contact, personal information, own fields and sign-in', () => {
    const { sheet } = show(docOf(personOf('EMP-0005')));

    expect(screen.getByRole('dialog', { name: 'Võ Thanh Tùng' })).toBeDefined();
    expect(sheet.getByText('T')).toBeDefined();
    // the short name "Tùng" is the given name again, so it is not drawn
    expect(sheet.queryByText(/Tùng/, { selector: 'span' })).toBeNull();
    // a working person shows no status tag: only a locked one does
    expect(sheet.queryByText(en.staff.chipActive)).toBeNull();
    expect(sheet.getAllByText('EMP-0005').length).toBeGreaterThan(0);
    expect(sheet.getByText('Giao hàng')).toBeDefined();
    expect(sheet.getByText('Nhân viên')).toBeDefined();
    expect(
      sheet.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      en.staff.sectionContact,
      en.staff.sectionPersonal,
      en.person.ownFields,
      en.staff.sectionSignIn,
    ]);
    // the heads are bold sentence case, not small capitals
    for (const heading of sheet.getAllByRole('heading', { level: 3 })) {
      expect(heading.getAttribute('style') ?? '').not.toContain('text-transform: uppercase');
    }
    expect(sheet.getByText('0903-111-005')).toBeDefined();
    expect(sheet.getByText('C0054321 · Class C')).toBeDefined();
    expect(sheet.getByText('21 Aug 2029')).toBeDefined();
    expect(sheet.getAllByText('EMP-0005').length).toBeGreaterThan(0);
    expect(sheet.getByText(en.staff.passwordSet)).toBeDefined();
    expect(
      [en.person.edit, en.person.openPassword, en.person.openQr].map((name) =>
        sheet.getByRole('button', { name }),
      ),
    ).toHaveLength(3);
    // the password act draws the key, never the padlock that is locking's
    expect(
      sheet.getByRole('button', { name: en.person.openPassword }).querySelector('.tabler-icon-key'),
    ).not.toBeNull();
    // the quick view is drawn from 768 and a call is a phone's: it has none, though the number is shown
    expect(sheet.queryByRole('link', { name: en.staff.call })).toBeNull();
  });

  it('reads lean: a field with no value is not drawn, no dash stands for it, and a section left with none is dropped', () => {
    const { sheet } = show(docOf(personOf('EMP-0001')));

    expect(sheet.queryByText('—')).toBeNull();
    expect(
      sheet.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([en.staff.sectionContact, en.staff.sectionPersonal, en.staff.sectionSignIn]);
    expect(sheet.queryByText(en.person.personalPhone)).toBeNull();
    expect(sheet.queryByText(en.fields.licenceNumber)).toBeNull();
    expect(sheet.getByText(en.person.phone)).toBeDefined();
    // the close is the press's one size
    expect(sheet.getByRole('button', { name: en.parts.close }).getAttribute('style')).toContain(
      'var(--credo-press)',
    );
  });

  it('marks a licence that ends within 90 days with its days left and one that ended as expired, and shows a password not yet set', () => {
    const soon = show(
      docOf(
        personOf('EMP-0005', {
          personal: { licence: { number: 'C1', class: 'C', expires: '2026-12-20' } },
        }),
        false,
      ),
    );
    expect(soon.sheet.getByText(en.person.licenceLeft.replace('{{count}}', '21'))).toBeDefined();
    expect(soon.sheet.getByText(en.staff.passwordNone)).toBeDefined();
  });

  it('marks an ended licence as expired', () => {
    const { sheet } = show(
      docOf(
        personOf('EMP-0005', {
          personal: { licence: { number: 'C1', class: 'C', expires: '2026-11-01' } },
        }),
      ),
    );
    expect(sheet.getByText(en.person.licenceExpired)).toBeDefined();
  });

  it('presses an act to hand it to the list, which closes the view first: edit, password, QR code and the full page', () => {
    const { sheet, onAct } = show(docOf(personOf('EMP-0005')));

    fireEvent.click(sheet.getByRole('button', { name: en.person.edit }));
    fireEvent.click(sheet.getByRole('button', { name: en.person.openPassword }));
    fireEvent.click(sheet.getByRole('button', { name: en.person.openQr }));
    // the lock is the person's page's, never the foot's
    expect(sheet.queryByRole('button', { name: en.person.switchOff })).toBeNull();
    fireEvent.click(sheet.getByRole('button', { name: en.staff.openFull }));

    expect(onAct.mock.calls.map(([what]) => what)).toEqual(['edit', 'password', 'qr', 'open']);
  });

  it('keeps the lock and the unlock out of the foot, for a person working or locked', () => {
    const left = show(docOf(personOf('EMP-0005', { archived: true, extra: {} })));

    // the locked person is the one with a tag
    expect(left.sheet.getByText(en.staff.chipInactive)).toBeDefined();
    expect(left.sheet.queryByRole('button', { name: en.person.switchOn })).toBeNull();
    expect(left.sheet.queryByRole('button', { name: en.person.switchOff })).toBeNull();
    // a person who left takes no edit, password or QR code
    expect(left.sheet.queryByRole('button', { name: en.person.edit })).toBeNull();
    expect(left.sheet.queryByRole('button', { name: en.person.openPassword })).toBeNull();
    expect(left.sheet.queryByRole('button', { name: en.person.openQr })).toBeNull();
  });

  it('offers a person who may only view no act and no personal information, and leaves out what the company switched off', () => {
    const { sheet } = show(docOf(personOf('EMP-0004', { shortName: undefined })), viewer, {
      ...DEMO_STAFF_SETUP,
      fields: NO_FIELDS,
      customFields: [],
    });

    expect(sheet.queryByRole('button', { name: en.person.edit })).toBeNull();
    expect(sheet.queryByRole('button', { name: en.person.switchOff })).toBeNull();
    expect(
      sheet.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([en.staff.sectionContact, en.staff.sectionSignIn]);
    expect(sheet.queryByText(en.person.personalPhone)).toBeNull();
    expect(sheet.getByRole('button', { name: en.staff.openFull })).toBeDefined();
  });

  it('shows the second phone, a day written as the language writes it and the company’s date field, in Vietnamese', () => {
    const { sheet } = show(
      docOf(
        personOf('EMP-0003', {
          extra: { phone: '0903 111 003', personalPhone: '0912345678', started: '2024-03-04' },
        }),
      ),
      root,
      DEMO_STAFF_SETUP,
      'vi',
    );

    expect(sheet.getByText('0912-345-678')).toBeDefined();
    expect(sheet.getAllByText('04/03/2024').length).toBeGreaterThan(0);
  });

  it('shows only the personal items the company keeps: the address alone, or a licence with only its number', () => {
    const address = show(docOf(personOf('EMP-0005')), root, {
      ...DEMO_STAFF_SETUP,
      fields: { ...NO_FIELDS, address: true },
    });
    expect(address.sheet.getByText('45 Lê Lợi, Quận 3, TP. Hồ Chí Minh')).toBeDefined();
    expect(address.sheet.queryByText(en.fields.idCard)).toBeNull();
    expect(address.sheet.queryByText(en.fields.licenceNumber)).toBeNull();
  });

  it('shows the ID card alone when that is all the company keeps', () => {
    const { sheet } = show(docOf(personOf('EMP-0005')), root, {
      ...DEMO_STAFF_SETUP,
      fields: { ...NO_FIELDS, idCard: true },
    });
    expect(sheet.getByText('000 100 000 005')).toBeDefined();
    expect(sheet.queryByText(en.fields.address)).toBeNull();
  });

  it('shows a licence given only its number as the number alone', () => {
    const { sheet } = show(
      docOf(personOf('EMP-0005', { personal: { licence: { number: 'C77' } } })),
    );
    expect(sheet.getByText('C77')).toBeDefined();
  });

  it('on a phone opens as the same sheet', () => {
    atWidth('phone');
    show(docOf(personOf('EMP-0005')));

    expect(screen.getByRole('dialog', { name: 'Võ Thanh Tùng' })).toBeDefined();
  });
});
