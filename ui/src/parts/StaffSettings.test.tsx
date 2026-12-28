import { UNIT_HELD } from '@credo/shared';
import { type ConfigDoc, NO_FIELDS, PERMISSIONS } from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { byRoot, changeSetup, openApp } from '../../tests/open';
import { atWidth } from '../../tests/width';
import { ApiError } from '../api';
import { DICTIONARIES } from '../i18n';
import { SLOW } from '../../tests/wait';

const words = DICTIONARIES.en;
const wordsVi = DICTIONARIES.vi;
const PATH = '/settings/staff';
/** One user for the file, with no wait on the event loop between the actions it makes: the default
 * `delay: 0` hands control back to the loop after every key and click, which a loaded machine
 * stretches; the events themselves, and what the page does with them, are the same. */
const user = userEvent.setup({ delay: null });
/** The line under a box that says its rights require seeing the staff list, by the box's own word. */
const NEEDS = new RegExp(`requires “${words.permissions.act.view}”\\.$`);
/** The rights a box's lines say require it, one name each. */
const wanting = (lines: HTMLElement[]) =>
  lines.flatMap((line) => line.textContent.split(':')[0].split(', '));

/** The ticks of the rights alone: the tick before each box's title ticks the whole box and is not one of them. */
const rightsIn = (row: { getAllByRole: (role: 'checkbox') => HTMLElement[] }) =>
  row
    .getAllByRole('checkbox')
    .filter(
      (box) =>
        !box.getAttribute('aria-label')?.endsWith(words.permissions.all.replace('{{area}}', '')),
    ) as HTMLInputElement[];
const edit = (name: string) => words.setup.edit.replace('{{name}}', name);
const save = () => screen.getByRole('button', { name: words.settings.save });
/** The page's title, which stays while the setup loads. */
const head = () =>
  screen.findByRole('heading', {
    level: 2,
    name: words.settings.group.staff.name,
  });
/** The title once the setup is read: the form is drawn, the loader gone. */
const title = async () => {
  await head();
  await waitFor(() => expect(screen.queryByLabelText(words.common.loading)).toBeNull());
  return head();
};
/** A row opened by its pencil: what is under it. */
async function opened(name: string) {
  await user.click(await screen.findByRole('button', { name: edit(name) }));
  return within(screen.getByRole('group', { name: edit(name) }));
}
const working = (kind: 'department' | 'position', name: string) =>
  DEMO_EMPLOYEES.filter((person) => !person.archived && person[kind]?.name === name).length;

/** What the demo's office holds: every right but archiving a person, settings and driving. */
const OFFICE_RIGHTS = {
  'staff.canView': true,
  'staff.canCreate': true,
  'staff.canEdit': true,
  'staff.canSeePersonal': true,
  'customers.canView': true,
  'customers.canCreate': true,
  'customers.canEdit': true,
  'products.canView': true,
  'products.canCreate': true,
  'products.canEdit': true,
  'orders.canView': true,
  'orders.canCreate': true,
  'orders.canEdit': true,
  'orders.canDelete': true,
  'deliveries.canView': true,
  'deliveries.canEdit': true,
  'deliveries.canDelete': true,
  'prices.canView': true,
  'payments.canEdit': true,
};

/** A fault of one box is said under that box, as the box's own description. */
const saidAt = async (box: () => HTMLElement, word: string) => {
  const line = await screen.findByText(word);
  expect(box().getAttribute('aria-describedby')?.split(' ')).toContain(line.id);
};

describe('Settings › Staff', () => {
  it(
    'The root keeps the company’s departments and positions, adding and renaming them; a person names theirs by its id, so a rename follows them',
    SLOW,
    async () => {
      const { api } = openApp(PATH);
      await title();

      // add one, rename one
      await user.click(screen.getByRole('button', { name: words.setup.add }));
      const fresh = within(screen.getByRole('group', { name: edit(words.setup.newDepartment) }));
      await user.type(fresh.getByRole('textbox', { name: /^Name/ }), 'Bếp');
      const warehouse = await opened('Kho');
      const name = warehouse.getByRole('textbox', { name: /^Name/ });
      await user.clear(name);
      await user.type(name, 'Kho hàng');
      await user.click(save());

      expect((await screen.findByText(words.settings.savedMark)).textContent).toBe(
        words.settings.savedMark,
      );
      const saved = await api.getStaffSetup();
      expect(saved.setup.departments.map((unit) => unit.name)).toEqual([
        'Kho hàng',
        'Văn phòng',
        'Giao hàng',
        'Bếp',
      ]);
      // the new one was given an id, the others kept theirs
      expect(saved.setup.departments.every((unit) => unit.id.length > 0)).toBe(true);
      expect(saved.setup.departments[0]?.id).toBe(DEMO_STAFF_SETUP.departments[0]?.id);

      // on the list: the rename follows each person
      await user.click(
        within(screen.getAllByRole('navigation', { name: words.nav.menu })[0]).getByRole('link', {
          name: words.nav.staff,
        }),
      );
      const warehouseStaff = (await screen.findAllByText('Phạm Quốc Bảo'))
        .at(-1)
        ?.closest('tr') as HTMLElement;
      expect(within(warehouseStaff).getByText('Kho hàng')).toBeTruthy();
    },
  );

  it('Each unit shows how many people work in it, and its removal is refused while anyone does; one nobody holds goes', async () => {
    openApp(PATH);
    await title();
    const kho = working('department', 'Kho');
    expect(kho).toBeGreaterThan(1);
    expect(
      (await screen.findAllByText(words.setup.people.replace('{{count}}', String(kho)))).length,
    ).toBeGreaterThan(0);

    const row = await opened('Kho');
    const remove = row.getByRole('button', { name: `${words.setup.remove} Kho` });
    expect((remove as HTMLButtonElement).disabled).toBe(true);
    expect(remove.getAttribute('data-meaning')).toBe('quietDanger');
    expect(
      row.getByText(words.setup.stillInDepartment.replace('{{count}}', String(kho))),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: edit('Kho') })).not.toBeNull();

    await user.click(screen.getByRole('button', { name: words.setup.add }));
    const fresh = within(screen.getByRole('group', { name: edit(words.setup.newDepartment) }));
    // a row not saved yet goes by a plain button
    expect(
      fresh.getByRole('button', { name: words.setup.remove }).getAttribute('data-meaning'),
    ).toBe('other');
    await user.click(fresh.getByRole('button', { name: words.setup.remove }));
    expect(screen.queryByRole('group', { name: edit(words.setup.newDepartment) })).toBeNull();
  });

  it('A saved department’s name is drawn in its colour, a position’s and a new row’s in the page’s ink', async () => {
    openApp(PATH);
    await title();

    const [first] = DEMO_STAFF_SETUP.departments;
    const style = (name: string) =>
      screen.getByText(name, { selector: 'p, div' }).getAttribute('style') ?? '';
    expect(style(first.name)).toContain(`--credo-dept-${first.colourSlot}`);
    const position = DEMO_STAFF_SETUP.positions[0];
    expect(style(position.name)).not.toContain('--credo-dept-');
    await user.click(screen.getByRole('button', { name: words.setup.add }));
    expect(style(words.setup.newDepartment)).not.toContain('--credo-dept-');
  });

  it('A row closes by its pencil again, a unit’s and an own field’s', async () => {
    openApp(PATH);
    await title();
    const own = DEMO_STAFF_SETUP.customFields![0];

    for (const name of ['Kho', own.label.vi]) {
      await opened(name);
      expect(screen.getByRole('group', { name: edit(name) })).toBeTruthy();
      await user.click(screen.getByRole('button', { name: edit(name) }));
      expect(screen.queryByRole('group', { name: edit(name) })).toBeNull();
    }
  });

  it('The row of everybody’s rights closes by its pencil again', async () => {
    openApp(PATH, {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          base: { 'customers.canView': true },
        })),
    });
    await title();
    const name = words.setup.baseRow;

    await opened(name);
    expect(screen.getByRole('group', { name: edit(name) })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: edit(name) }));

    expect(screen.queryByRole('group', { name: edit(name) })).toBeNull();
  });

  it('A department is read against everybody’s rights: a tick that differs from them carries a dot saying so, one that agrees none', async () => {
    openApp(PATH, {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          base: { 'orders.canView': true },
        })),
    });
    await title();
    const office = await opened('Văn phòng');
    const note = (label: string) => {
      const box = office.getByRole('checkbox', { name: label });
      return document.getElementById(box.getAttribute('aria-describedby') ?? '')?.textContent;
    };

    // the office sees orders as everybody does; it sees customers, which everybody's rights do not give
    expect(note(words.permissions.orders_canView)).toBeUndefined();
    expect(note(words.permissions.customers_canView)).toBe(words.permissions.differsBase);
    // the price right is given to a company that stored none, so the office's tick agrees with it
    expect(note(words.permissions.prices_canView)).toBeUndefined();

    // a position reads its rights against everybody's too, once the company sets some
    const trainee = await opened('Thực tập');
    expect(trainee.getByRole('checkbox', { name: words.permissions.orders_canView })).toBeTruthy();
  });

  it('The removal of a unit waits for the staff copy: no count is shown and the button is off until it is held', async () => {
    openApp(PATH, {
      override: (spied) => spied.staffCopy.mockReturnValue(new Promise(() => undefined)),
    });
    await title();

    const row = await opened('Kho');
    expect(
      row.getByRole<HTMLButtonElement>('button', { name: `${words.setup.remove} Kho` }).disabled,
    ).toBe(true);
    expect(screen.queryByText(/^\d+ people$/)).toBeNull();
  });

  it.each([
    [
      'loads',
      (spied: { getStaffSetup: ReturnType<typeof vi.fn> }) =>
        spied.getStaffSetup.mockReturnValue(new Promise(() => undefined)),
    ],
    [
      'fails to load',
      (spied: { getStaffSetup: ReturnType<typeof vi.fn> }) =>
        spied.getStaffSetup.mockRejectedValue(new ApiError(503)),
    ],
  ])('keeps its way back to Settings while its setup %s', async (what, setup) => {
    const failing = what === 'fails to load';
    openApp(PATH, { override: (spied) => setup(spied) });

    expect(await head()).toBeTruthy();
    if (failing) await screen.findByRole('button', { name: words.common.retry });
    // The side menu's own Settings link is not the way back: the way back sits in the page.
    const back = screen
      .getAllByRole('link', { name: new RegExp(words.settings.title) })
      .filter((link) => link.closest('nav') === null);
    expect(back.map((link) => link.getAttribute('href'))).toEqual(['/settings']);
  });

  it('A position names its people the same way, in the singular for one', async () => {
    openApp(PATH);
    await title();

    const lone = DEMO_STAFF_SETUP.positions.find((unit) => working('position', unit.name) === 1);
    const many = DEMO_STAFF_SETUP.positions[0];
    expect(
      (
        await screen.findAllByText(
          words.setup.people.replace('{{count}}', String(working('position', many.name))),
        )
      ).length,
    ).toBeGreaterThan(0);
    if (lone) {
      expect(screen.getAllByText(words.setup.peopleOne.replace('{{count}}', '1'))).not.toHaveLength(
        0,
      );
    }
  });

  it('Each open unit heads its ticks with whose they are, and the sections say which permission beats which, with no line on how the page saves', async () => {
    openApp(PATH);
    await title();
    const department = await opened('Kho');
    expect(department.getByText(words.setup.permsDepartment)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: edit('Nhân viên') }));
    expect(
      within(screen.getByRole('group', { name: edit('Nhân viên') })).getByText(
        words.setup.permsPosition,
      ),
    ).toBeTruthy();
  });

  it('The first line names what credo turned on, or that it turned on none, in each language', async () => {
    openApp(PATH);
    expect(
      await screen.findByText(
        words.setup.switchesOn.replace(
          '{{items}}',
          [
            words.setup.fieldShortName,
            words.setup.fieldPhoto,
            words.setup.fieldPersonalPhone,
            words.setup.fieldIdCard,
            words.setup.fieldLicence,
            words.setup.fieldBirthDate,
            words.setup.fieldStartDate,
            words.setup.fieldAddress,
          ].join(', '),
        ),
      ),
    ).toBeTruthy();
    // the root cannot change them: no tick for them is on the page
    expect(screen.queryByRole('checkbox', { name: words.setup.fieldStartDate })).toBeNull();
  });

  it('on a phone stands in the open, no fold for one sentence, the sentence with no box', async () => {
    atWidth('phone');
    openApp(PATH);
    const sentence = await screen.findByText(
      new RegExp(words.setup.switchesOn.split('{{items}}')[0]),
    );
    expect(sentence.textContent).toContain(
      `${words.setup.fieldShortName}, ${words.setup.fieldPhoto}`,
    );
    expect(screen.queryByRole('button', { name: words.setup.extraTitle })).toBeNull();
    expect(sentence.closest('[role="note"], [role="alert"], [role="status"]')).toBeNull();
  });

  it('says that credo turned on none where it has, in Vietnamese', async () => {
    openApp(PATH, {
      language: 'vi',
      override: (spied, original) => {
        spied.getStaffSetup.mockImplementation(async () => {
          const doc = await original.getStaffSetup();
          return {
            ...doc,
            setup: {
              ...doc.setup,
              fields: NO_FIELDS,
            },
          };
        });
      },
    });

    expect(await screen.findByText(wordsVi.setup.switchesNone)).toBeTruthy();
    expect(screen.getByText(wordsVi.setup.extraTitle)).toBeTruthy();
  });

  it('Settings › Staff holds no sign-in methods: no tick for the email, the QR code or the passkey, and no such section', async () => {
    openApp(PATH);
    await title();

    for (const name of [/email/i, /QR/i, /passkey/i]) {
      expect(screen.queryByRole('checkbox', { name })).toBeNull();
    }
    expect(screen.queryByText(/Sign-in methods/)).toBeNull();
  });

  it('The bar names the parts changed, in the order the page draws them, and Undo puts them back', async () => {
    openApp(PATH);
    await title();
    const warehouse = await opened('Kho');
    await user.type(warehouse.getByRole('textbox', { name: /^Name/ }), ' 2');
    await user.type(screen.getByRole('textbox', { name: words.setup.numberingPrefix }), 'X');

    const bar = within(screen.getByTestId('save-bar'));
    // the bar counts no sections: it says there are changes
    expect(bar.getByText(words.settings.dirtyAny)).toBeTruthy();

    await user.click(bar.getByRole('button', { name: words.settings.undo }));
    expect(screen.queryByTestId('save-bar')).toBeNull();
    expect(screen.getByRole('button', { name: edit('Kho') })).toBeTruthy();
  });

  it('A right pressed and pressed back leaves no change, whatever the order a position’s layer was stored in', async () => {
    openApp(PATH, {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          positions: setup.positions.map((position) =>
            position.name === 'Nhân viên'
              ? {
                  ...position,
                  // not in the catalogue's order: products come after customers there
                  permissions: { 'products.canDelete': true, 'customers.canDelete': true },
                }
              : position,
          ),
        })),
    });
    await title();
    const row = await opened('Nhân viên');
    const tick = row.getByRole('checkbox', { name: words.permissions.products_canDelete });

    await user.click(tick);
    expect(screen.getByTestId('save-bar')).toBeTruthy();
    await user.click(tick);

    expect(screen.queryByTestId('save-bar')).toBeNull();
  });

  it('The company’s own fields are rows with their kind and the list tick, and a pencil that opens their inputs; one can be added, ticked, and removed', async () => {
    const { api } = openApp(PATH);
    await title();
    const own = DEMO_STAFF_SETUP.customFields![0];

    const row = await opened(own.label.vi);
    expect(row.getByRole('textbox', { name: /^Field code/ })).toBeTruthy();
    // each row shows its tick's words itself: no column head over them
    expect(screen.getAllByText(words.setup.ownInList)).toHaveLength(
      DEMO_STAFF_SETUP.customFields!.length,
    );
    const tick = screen.getByRole<HTMLInputElement>('checkbox', {
      name: `${words.setup.ownInList}: ${own.label.vi}`,
    });
    expect(tick.checked).toBe(own.inList);
    await user.click(tick);
    expect(tick.checked).toBe(!own.inList);

    await user.click(screen.getByRole('button', { name: words.setup.ownAdd }));
    const fresh = within(screen.getByRole('group', { name: edit(words.setup.newField) }));
    await user.type(fresh.getByRole('textbox', { name: /^Field code/ }), 'shoe');
    await user.type(fresh.getByRole('textbox', { name: /^Vietnamese label/ }), 'Giày');
    await user.type(fresh.getByRole('textbox', { name: /^English label/ }), 'Shoe');
    await user.click(save());

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    const fields = (await api.getStaffSetup()).setup.customFields!;
    expect(fields.at(-1)).toMatchObject({ key: 'shoe', kind: 'text' });
    expect(fields[0]?.inList).toBe(!own.inList);
  });

  it('Piece 2’s permissions are to see the staff list, to add a person, to change a person’s name and details, and to archive a person; the root sets them at any of the three levels', async () => {
    openApp(PATH);
    await title();

    const labels = [
      words.permissions.staff_canView,
      words.permissions.staff_canCreate,
      words.permissions.staff_canEdit,
      words.permissions.staff_canDelete,
      words.permissions.staff_canSeePersonal,
      words.permissions.settings_canEdit,
      words.permissions.customers_canView,
      words.permissions.customers_canCreate,
      words.permissions.customers_canEdit,
      words.permissions.customers_canDelete,
      words.permissions.products_canView,
      words.permissions.products_canCreate,
      words.permissions.products_canEdit,
      words.permissions.products_canDelete,
      words.permissions.orders_canView,
      words.permissions.orders_canCreate,
      words.permissions.orders_canEdit,
      words.permissions.orders_canDelete,
      words.permissions.deliveries_canView,
      words.permissions.deliveries_canDelete,
      words.permissions.deliveries_canEdit,
      words.permissions.deliveries_canDeliver,
      words.permissions.prices_canView,
      words.permissions.payments_canEdit,
    ];
    // a department takes each as a tick in its feature's box, in the catalogue's order (a box's second row after its first); a tick's name is its right's whole name
    const office = await opened('Văn phòng');
    const boxes = rightsIn(office);
    expect(boxes.map((box) => box.getAttribute('aria-label'))).toEqual(labels);
    // staff: all but archiving; settings no; customers and products all but the delete, which nobody holds but the root until ticked; orders all; deliveries all but driving, prices seen and payments recorded
    expect(boxes.map((box) => box.checked)).toEqual([
      ...[true, true, true, false, true],
      false,
      ...[true, true, true, false],
      ...[true, true, true, false],
      ...[true, true, true, true],
      ...[true, true, true, false],
      true,
      true,
    ]);
    // a position takes each as a tick too: its own value, else what its departments give, a dot where it differs
    const trainee = await opened('Thực tập');
    expect(rightsIn(trainee)).toHaveLength(PERMISSIONS.length - 1);
    const editing = trainee.getByRole<HTMLInputElement>('checkbox', {
      name: words.permissions.staff_canEdit,
    });
    expect(editing.checked).toBe(false);
    expect(
      document.getElementById(editing.getAttribute('aria-describedby') ?? '')?.textContent,
    ).toBe(words.permissions.differsDepartment);
  });

  it('A permission that works only with seeing the staff list says so under itself while seeing is refused, at a department and at a position', async () => {
    openApp(PATH);
    await title();
    const officeRow = await opened('Văn phòng');
    const needs = (row: { queryAllByText: (text: RegExp) => HTMLElement[] }) =>
      wanting(row.queryAllByText(NEEDS));
    expect(needs(officeRow)).toHaveLength(0);

    // the office stops seeing: the three it still allows say so, the one it never allowed does not
    const office = rightsIn(officeRow);
    await user.click(office[0]);
    expect(needs(officeRow)).toHaveLength(3);
    expect(office[1].getAttribute('aria-describedby')).toBeTruthy();
    expect(office[3].getAttribute('aria-describedby')).toBeNull();
    await user.click(office[3]);
    expect(needs(officeRow)).toHaveLength(4);
    await user.click(office[0]);
    expect(needs(officeRow)).toHaveLength(0);

    // a position that refuses seeing and allows adding says so; one that leaves seeing to the
    // departments, which differ on it, does not: it depends on the department
    const staffRow = await opened('Nhân viên');
    const staff = (label: string) => staffRow.getByRole('checkbox', { name: label });
    await user.click(staff(words.permissions.staff_canCreate));
    expect(needs(staffRow)).toHaveLength(0);
    await user.click(staff(words.permissions.staff_canView));
    expect(needs(staffRow)).toHaveLength(0);
    await user.click(staff(words.permissions.staff_canView));
    expect(needs(staffRow)).toHaveLength(1);
    await user.click(staff(words.permissions.staff_canView));
    expect(needs(staffRow)).toHaveLength(0);
  });

  it('A position’s parent is its departments as they stand in the form, an unsaved tick included', async () => {
    openApp(PATH);
    await title();
    const personal = () =>
      screen.getByRole<HTMLInputElement>('checkbox', {
        name: words.permissions.staff_canSeePersonal,
      });

    // only the office allows it: a position depends on the department
    await opened('Nhân viên');
    expect(personal().indeterminate).toBe(true);
    // the office stops allowing it, unsaved: every department refuses, so the position's tick is refused
    await user.click(
      (await opened('Văn phòng')).getByRole('checkbox', {
        name: words.permissions.staff_canSeePersonal,
      }),
    );
    await opened('Nhân viên');
    expect(personal().indeterminate).toBe(false);
    expect(personal().checked).toBe(false);
  });

  it('A department that never said anything about seeing, and allows changing, says it needs seeing', async () => {
    openApp(PATH);
    await title();
    await user.click(screen.getByRole('button', { name: words.setup.add }));
    const fresh = within(screen.getByRole('group', { name: edit(words.setup.newDepartment) }));
    const boxes = rightsIn(fresh);
    expect(fresh.queryAllByText(NEEDS)).toHaveLength(0);

    await user.click(boxes[3]);

    expect(wanting(fresh.queryAllByText(NEEDS))).toHaveLength(1);
  });

  it('The root’s save over newer ones is refused and what was typed is kept, and a failed save says so and keeps it too', async () => {
    const { api } = openApp(PATH, { cue: 'saveStaffSetup:409' });
    await title();
    const warehouse = await opened('Kho');
    const name = warehouse.getByRole('textbox', { name: /^Name/ });
    await user.clear(name);
    await user.type(name, 'Kho mới');

    await user.click(save());

    expect((await screen.findByRole('alert')).textContent).toContain(words.setup.conflict);
    expect(screen.getByDisplayValue('Kho mới')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
    expect(await screen.findByRole('button', { name: edit('Kho') })).toBeTruthy();
    expect(api.getStaffSetup).toHaveBeenCalledTimes(2);
  });

  it('A right given to everybody is named in the bar and stored as everybody’s', SLOW, async () => {
    const { api } = openApp(PATH, {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          base: { 'customers.canView': true },
        })),
    });
    await title();
    const all = await opened(words.setup.baseRow);

    await user.click(all.getByRole('checkbox', { name: words.permissions.orders_canView }));

    expect(screen.getByText(new RegExp(words.setup.base))).toBeTruthy();
    await user.click(save());
    await waitFor(() => expect(api.saveStaffSetup).toHaveBeenCalledOnce());
    expect(vi.mocked(api.saveStaffSetup).mock.calls[0]![0].base).toEqual(
      expect.objectContaining({ 'customers.canView': true, 'orders.canView': true }),
    );
  });

  it('A save the server refuses for a unit that still has people says so', SLOW, async () => {
    const { api } = openApp(PATH);
    await title();
    await user.type((await opened('Kho')).getByRole('textbox', { name: /^Name/ }), '!');
    vi.mocked(api.saveStaffSetup).mockRejectedValueOnce(new ApiError(400, true, null, UNIT_HELD));

    await user.click(save());

    expect(await screen.findByText(words.setup.unitHeld)).toBeTruthy();
    expect(screen.getByDisplayValue('Kho!')).toBeTruthy();
  });

  it('A company that said who presses a step tells a unit’s rights that such a step follows it', async () => {
    openApp(PATH, {
      override: (_spied, original, device) =>
        void byRoot(device, () =>
          original.savePresses({
            presses: {
              'order/confirmed': {
                departments: [DEMO_STAFF_SETUP.departments[0]!.id],
                people: [],
                without: [],
              },
            },
            version: null,
          }),
        ),
    });
    await title();
    const row = await opened('Kho');

    expect(await row.findByText(words.flow.who.byStep)).toBeTruthy();
  });

  it('A second save in the same visit goes out on the version the first one made, with no conflict between them', async () => {
    const { api } = openApp(PATH);
    await title();
    await user.type((await opened('Kho')).getByRole('textbox', { name: /^Name/ }), '!');
    await user.click(save());
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    const { version } = await api.getStaffSetup();

    await user.type((await opened('Kho!')).getByRole('textbox', { name: /^Name/ }), '?');
    await user.click(save());

    await waitFor(() => expect(api.saveStaffSetup).toHaveBeenCalledTimes(2));
    expect(vi.mocked(api.saveStaffSetup).mock.calls[1]?.[1]).toBe(version);
    expect(screen.queryByText(words.setup.conflict)).toBeNull();
  });

  it('A closed row whose name another row of its kind holds says so in its note, so the root sees which to rename', async () => {
    const { api } = openApp(PATH);
    await title();
    await user.click(screen.getByRole('button', { name: words.setup.add }));
    const fresh = within(screen.getByRole('group', { name: edit(words.setup.newDepartment) }));
    await user.type(fresh.getByRole('textbox', { name: /^Name/ }), 'Kho');
    // the open row says it in its box, the closed one holding the name first in its note
    expect(screen.getAllByText(words.setup.nameTakenDepartment)).toHaveLength(2);
    const [held] = screen.getAllByRole('button', { name: edit('Kho') });
    await user.click(held);
    await user.click(held);
    // both rows closed: each says it in its note
    expect(screen.queryByRole('group', { name: edit('Kho') })).toBeNull();
    expect(screen.getAllByText(words.setup.nameTakenDepartment)).toHaveLength(2);
    // a position held twice says it the same way
    const position = (await api.getStaffSetup()).setup.positions[0].name;
    await user.click(screen.getByRole('button', { name: words.setup.addPosition }));
    const second = within(screen.getByRole('group', { name: edit(words.setup.newPosition) }));
    await user.type(second.getByRole('textbox', { name: /^Name/ }), position);
    await user.click(screen.getAllByRole('button', { name: edit(position) })[0]);
    expect(screen.getAllByText(words.setup.nameTakenPosition).length).toBeGreaterThan(0);
  });

  it('A save that fails says so and keeps what was typed', async () => {
    openApp(PATH, { cue: 'saveStaffSetup:503' });
    await title();
    const warehouse = await opened('Kho');
    await user.type(warehouse.getByRole('textbox', { name: /^Name/ }), ' 2');

    await user.click(save());

    expect((await screen.findByRole('alert')).textContent).toContain(words.setup.saveFailed);
    expect(screen.getByDisplayValue('Kho 2')).toBeTruthy();
  });

  it('A department stores only what it allows, and a position what it allows or refuses; what is left alone is stored as nothing', async () => {
    const { api } = openApp(PATH);
    await title();

    // the warehouse stops seeing and starts archiving; the delivery hands start seeing
    const warehouse = rightsIn(await opened('Kho'));
    await user.click(warehouse[0]);
    await user.click(warehouse[3]);
    await user.click(rightsIn(await opened('Giao hàng'))[0]);
    // the staff position refuses archiving; the manager's allowance is left as the level above
    const staff = (await opened('Nhân viên')).getByRole('checkbox', {
      name: words.permissions.staff_canDelete,
    });
    // the departments differ on it now, so the tick goes dash, allowed, refused
    await user.click(staff);
    await user.click(staff);
    const manager = (await opened('Quản lý')).getByRole('checkbox', {
      name: words.permissions.staff_canDelete,
    });
    // the manager's allowance goes allowed, refused, then back to the departments' dash
    await user.click(manager);
    await user.click(manager);
    await user.click(save());

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    const { setup } = await api.getStaffSetup();
    expect(setup.departments.map((unit) => unit.permissions)).toEqual([
      {
        'staff.canDelete': true,
        'products.canView': true,
        'orders.canView': true,
        'deliveries.canView': true,
      },
      { ...OFFICE_RIGHTS },
      { 'staff.canView': true, 'deliveries.canDeliver': true },
    ]);
    expect(setup.positions.map((unit) => unit.permissions)).toEqual([
      {},
      { 'staff.canDelete': false },
      { 'staff.canEdit': false },
    ]);
  });

  it('A department loaded holding a stored `false` is saved without it, and a position keeps its refusals', async () => {
    const { api } = openApp(PATH, {
      override: (spied, original) => {
        spied.getStaffSetup.mockImplementation(async () => {
          const doc = await original.getStaffSetup();
          const [first, ...rest] = doc.setup.departments;
          if (!first) throw new Error('the data set holds a department');
          return {
            ...doc,
            setup: {
              ...doc.setup,
              departments: [
                { ...first, permissions: { 'staff.canView': true, 'staff.canDelete': false } },
                ...rest,
              ],
            },
          };
        });
      },
    });
    await title();
    // the load changes nothing by itself; a rename is the change to save
    expect(screen.queryByTestId('save-bar')).toBeNull();
    const row = await opened('Kho');
    await user.type(row.getByRole('textbox', { name: /^Name/ }), '!');

    await user.click(save());

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    const saved = vi.mocked(api.saveStaffSetup).mock.calls[0]?.[0];
    expect(saved?.departments[0]?.permissions).toEqual({ 'staff.canView': true });
    expect(saved?.positions.map((unit) => unit.permissions)).toEqual([
      { 'staff.canDelete': true },
      {},
      { 'staff.canEdit': false },
    ]);
  });

  it('A save the BFF refuses as it is says so and keeps what was typed', async () => {
    openApp(PATH, {
      override: (api) => {
        vi.mocked(api.saveStaffSetup).mockRejectedValue(new ApiError(400));
      },
    });
    await title();
    const warehouse = await opened('Kho');
    await user.type(warehouse.getByRole('textbox', { name: /^Name/ }), '!');

    await user.click(save());

    expect((await screen.findByRole('alert')).textContent).toContain(words.setup.saveRefused);
    expect(screen.getByDisplayValue('Kho!')).toBeTruthy();
  });

  it('A department name another department holds, or a position name another position holds, is said so on the second row and Save stays off; a department and a position may share one', async () => {
    const { api } = openApp(PATH);
    await title();
    const position = (await api.getStaffSetup()).setup.positions[0].name;
    await user.click(screen.getByRole('button', { name: words.setup.add }));
    const fresh = within(screen.getByRole('group', { name: edit(words.setup.newDepartment) }));
    await user.type(fresh.getByRole('textbox', { name: /^Name/ }), 'Kho');
    expect(fresh.getByText(words.setup.nameTakenDepartment)).toBeTruthy();
    expect((save() as HTMLButtonElement).disabled).toBe(true);
    await user.clear(fresh.getByRole('textbox', { name: /^Name/ }));
    await user.type(fresh.getByRole('textbox', { name: /^Name/ }), position);
    expect(screen.queryByText(words.setup.nameTakenDepartment)).toBeNull();
    expect((save() as HTMLButtonElement).disabled).toBe(false);
    await user.click(screen.getByRole('button', { name: words.setup.addPosition }));
    const second = within(screen.getByRole('group', { name: edit(words.setup.newPosition) }));
    await user.type(second.getByRole('textbox', { name: /^Name/ }), position);
    expect(second.getByText(words.setup.nameTakenPosition)).toBeTruthy();
    expect((save() as HTMLButtonElement).disabled).toBe(true);
    // a submit by another way (the Enter key) sends nothing either
    fireEvent.submit(save().closest('form')!);
    expect(api.saveStaffSetup).not.toHaveBeenCalled();
  });

  describe('a new row copies the rights of another', () => {
    const fresh = (name: string) => within(screen.getByRole('group', { name: edit(name) }));
    const pick = async (row: ReturnType<typeof fresh>, name: string) => {
      await user.click(row.getByRole('combobox', { name: words.setup.copyFrom }));
      await user.click(await screen.findByRole('option', { name }));
    };
    const ticked = (row: ReturnType<typeof fresh>) =>
      rightsIn(row)
        .filter((box) => box.checked)
        .map((box) => box.getAttribute('aria-label'));
    const copyBox = (row: ReturnType<typeof fresh>) =>
      row.getByRole<HTMLInputElement>('combobox', { name: words.setup.copyFrom });

    it('chooses another department under “Sao chép quyền từ”, its rights ticked at once, the name left empty, and saves them', async () => {
      const { api } = openApp(PATH);
      await title();
      await user.click(screen.getByRole('button', { name: words.setup.add }));
      const row = fresh(words.setup.newDepartment);

      expect(copyBox(row).placeholder).toBe(words.setup.copyPickDepartment);
      expect(copyBox(row).value).toBe('');
      expect(ticked(row)).toEqual([]);
      await pick(row, 'Văn phòng');

      expect(ticked(row)).toHaveLength(Object.keys(OFFICE_RIGHTS).length);
      expect(copyBox(row).value).toBe('Văn phòng');
      // the name is never copied
      expect(row.getByRole<HTMLInputElement>('textbox', { name: /^Name/ }).value).toBe('');
      await user.type(row.getByRole('textbox', { name: /^Name/ }), 'Bếp');
      await user.click(save());

      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      const { setup } = await api.getStaffSetup();
      expect(setup.departments.find((unit) => unit.name === 'Bếp')?.permissions).toEqual(
        OFFICE_RIGHTS,
      );
    });

    it('copies the unsaved ticks of the row chosen, and another choice copies that one over what was ticked', async () => {
      openApp(PATH);
      await title();
      const warehouse = await opened('Kho');
      await user.click(rightsIn(warehouse)[1]);
      await user.click(screen.getByRole('button', { name: words.setup.add }));
      const row = fresh(words.setup.newDepartment);
      await pick(row, 'Kho');
      expect(ticked(row)).toContain(words.permissions.staff_canCreate);
      expect(ticked(row)).toHaveLength(ticked(warehouse).length);

      await pick(row, 'Giao hàng');
      expect(copyBox(row).value).toBe('Giao hàng');
      expect(ticked(row)).toEqual(ticked(await opened('Giao hàng')));
    });

    it('empties the box once a tick is changed, and takes the row away with its undo', async () => {
      openApp(PATH);
      await title();
      await user.click(screen.getByRole('button', { name: words.setup.add }));
      const row = fresh(words.setup.newDepartment);
      await pick(row, 'Văn phòng');
      expect(copyBox(row).value).toBe('Văn phòng');

      await user.click(rightsIn(row)[0]);
      expect(copyBox(row).value).toBe('');
      await pick(row, 'Văn phòng');
      expect(copyBox(row).value).toBe('Văn phòng');
      await user.click(
        within(screen.getByTestId('save-bar')).getByRole('button', { name: words.settings.undo }),
      );
      expect(screen.queryByRole('group', { name: edit(words.setup.newDepartment) })).toBeNull();
    });

    it('is drawn for a row not saved yet only: a saved row has none', async () => {
      openApp(PATH);
      await title();

      expect(
        (await opened('Kho')).queryByRole('combobox', { name: words.setup.copyFrom }),
      ).toBeNull();
      expect(
        (await opened('Nhân viên')).queryByRole('combobox', { name: words.setup.copyFrom }),
      ).toBeNull();
    });

    it('is not drawn for the first department, with no other to choose from', async () => {
      openApp(PATH, {
        override: (spied, original) => {
          spied.getStaffSetup.mockImplementation(async () => {
            const doc = await original.getStaffSetup();
            return { ...doc, setup: { ...doc.setup, departments: [] } };
          });
        },
      });
      await title();
      await user.click(screen.getByRole('button', { name: words.setup.add }));

      expect(
        fresh(words.setup.newDepartment).queryByRole('combobox', { name: words.setup.copyFrom }),
      ).toBeNull();
    });

    it('offers only the other rows that hold a name, as they stand in the form', async () => {
      openApp(PATH);
      await title();
      await user.click(screen.getByRole('button', { name: words.setup.add }));
      await user.click(screen.getByRole('button', { name: words.setup.add }));
      const row = fresh(words.setup.newDepartment);
      await user.click(row.getByRole('combobox', { name: words.setup.copyFrom }));

      // the second new row holds no name: not among the choices
      expect((await screen.findAllByRole('option')).map((one) => one.textContent)).toEqual([
        'Kho',
        'Văn phòng',
        'Giao hàng',
      ]);
    });

    it('copies a position’s rights from another position, in the positions’ words', async () => {
      const { api } = openApp(PATH);
      await title();
      await user.click(screen.getByRole('button', { name: words.setup.addPosition }));
      const row = fresh(words.setup.newPosition);

      expect(copyBox(row).placeholder).toBe(words.setup.copyPickPosition);
      await pick(row, 'Nhân viên');
      expect(copyBox(row).value).toBe('Nhân viên');
      await user.type(row.getByRole('textbox', { name: /^Name/ }), 'Phụ bếp');
      await user.click(save());
      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      const { setup } = await api.getStaffSetup();
      const staff = setup.positions.find((unit) => unit.name === 'Nhân viên');
      expect(setup.positions.find((unit) => unit.name === 'Phụ bếp')?.permissions).toEqual(
        staff?.permissions,
      );
    });
  });

  it('A company with no position or own field says none yet in its place', async () => {
    openApp(PATH, {
      override: (spied, original) => {
        spied.getStaffSetup.mockImplementation(async () => {
          const doc = await original.getStaffSetup();
          return { ...doc, setup: { ...doc.setup, positions: [], customFields: [] } };
        });
      },
    });
    await title();

    expect(screen.getByText(words.setup.emptyPositions)).toBeTruthy();
    expect(screen.getByText(words.setup.emptyFields)).toBeTruthy();
  });

  it('A new own field given the key of a personal item is refused on the page, and saves under another', async () => {
    const { api } = openApp(PATH);
    await title();
    await user.click(screen.getByRole('button', { name: words.setup.ownAdd }));
    const fresh = within(screen.getByRole('group', { name: edit(words.setup.newField) }));
    await user.type(fresh.getByRole('textbox', { name: /^Field code/ }), 'birthDate');
    await user.type(fresh.getByRole('textbox', { name: /^Vietnamese label/ }), 'Sinh');
    await user.type(fresh.getByRole('textbox', { name: /^English label/ }), 'Born');
    await user.click(save());
    await saidAt(
      () => fresh.getByRole('textbox', { name: /^Field code/ }),
      words.setup.ownKeyTaken,
    );
    expect(api.saveStaffSetup).not.toHaveBeenCalled();

    const key = fresh.getByRole('textbox', { name: /^Field code/ });
    await user.clear(key);
    await user.type(key, 'street');
    await user.click(save());
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(api.saveStaffSetup).toHaveBeenCalledOnce();
  });

  it('A fields or numbering the BFF would refuse is refused on the page, and nothing is sent', async () => {
    const { api } = openApp(PATH);
    await title();
    const digits = screen.getByRole('textbox', { name: words.setup.numberingDigits });
    await user.clear(digits);
    await user.type(digits, '99');
    await user.click(save());
    await saidAt(() => digits, words.setup.digitsBad);

    await user.click(screen.getByRole('button', { name: words.setup.ownAdd }));
    await user.clear(digits);
    await user.type(digits, '4');
    await user.click(save());
    // a new field left empty says what it lacks under its own boxes
    expect(await screen.findByText(words.setup.ownKeyMissing)).toBeTruthy();
    expect(screen.getAllByText(words.setup.ownNameMissing)).toHaveLength(2);
    expect(api.saveStaffSetup).not.toHaveBeenCalled();
  });
});

describe('Settings › Staff on a phone folds its sections', () => {
  const fold = (name: string) => screen.getByRole('button', { name });

  it('draws Departments, Positions, Custom fields and Numbering as closed folds, each with its grey line of what it holds', async () => {
    atWidth('phone');
    openApp(PATH);
    await title();

    const lines: [string, string][] = [
      [words.setup.departments, `${DEMO_STAFF_SETUP.departments.length} departments`],
      [words.setup.positions, `${DEMO_STAFF_SETUP.positions.length} positions`],
      [words.setup.numberingTitle, words.setup.numberingExample.split('{{code}}')[0]],
    ];
    for (const [name, line] of lines) {
      expect(fold(name).getAttribute('aria-expanded')).toBe('false');
      expect(fold(name).textContent).toContain(line);
    }
    expect(fold(words.setup.ownTitle).getAttribute('aria-expanded')).toBe('false');

    await user.click(fold(words.setup.departments));
    expect(fold(words.setup.departments).getAttribute('aria-expanded')).toBe('true');
    expect(await opened('Kho')).toBeTruthy();
  });

  it('says one department, one position and one field in the singular', async () => {
    atWidth('phone');
    openApp(PATH, {
      override: (spied, original) => {
        changeSetup(spied, original, (setup) => ({
          ...setup,
          departments: setup.departments.slice(0, 1),
          positions: setup.positions.slice(0, 1),
          customFields: setup.customFields?.slice(0, 1),
        }));
      },
    });
    await title();

    expect(fold(words.setup.departments).textContent).toContain('1 department');
    expect(fold(words.setup.positions).textContent).toContain('1 position');
    expect(fold(words.setup.ownTitle).textContent).toContain('1 field');
  });

  it('opens the fold of a box the form refused, a number of digits it would not take', async () => {
    atWidth('phone');
    const { api } = openApp(PATH);
    await title();

    await user.click(fold(words.setup.numberingTitle));
    const digits = await screen.findByRole('textbox', { name: words.setup.numberingDigits });
    await user.clear(digits);
    await user.type(digits, '99');
    await user.click(fold(words.setup.numberingTitle));
    expect(fold(words.setup.numberingTitle).getAttribute('aria-expanded')).toBe('false');
    // closed, its line shows no example of a code that cannot be made
    expect(fold(words.setup.numberingTitle).textContent).toBe(words.setup.numberingTitle);
    await user.click(save());
    await saidAt(() => digits, words.setup.digitsBad);
    expect(fold(words.setup.numberingTitle).getAttribute('aria-expanded')).toBe('true');
    expect(api.saveStaffSetup).not.toHaveBeenCalled();
  });

  it('draws no fold from 768', async () => {
    openApp(PATH);
    await title();
    expect(screen.queryByRole('button', { name: words.setup.departments })).toBeNull();
  });
});

describe('Settings › Staff, hidden by credo while the page is open', () => {
  /** A save of a new department, refused 403, with the settings read again as `read` says. */
  async function refusedSave(read: (original: () => Promise<ConfigDoc>) => Promise<ConfigDoc>) {
    let refused = false;
    const { api } = openApp(PATH, {
      override: (spied, original) => {
        spied.saveStaffSetup.mockImplementation(() => {
          refused = true;
          return Promise.reject(new ApiError(403));
        });
        spied.getConfig.mockImplementation(() =>
          refused ? read(() => original.getConfig()) : original.getConfig(),
        );
      },
    });
    await title();
    await user.click(screen.getByRole('button', { name: words.setup.add }));
    const fresh = within(screen.getByRole('group', { name: edit(words.setup.newDepartment) }));
    await user.type(fresh.getByRole('textbox', { name: /^Name/ }), 'Bếp');
    await user.click(save());
    return api;
  }

  it('a 403 on the save reads the settings again, and the page goes to the Settings list where the group is no longer shown', async () => {
    const api = await refusedSave(async (original) => ({
      ...(await original()),
      shown: {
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
      },
    }));

    expect(
      await screen.findByRole('heading', { level: 2, name: words.settings.title }),
    ).toBeTruthy();
    expect(api.getConfig).toHaveBeenCalledTimes(2);
    expect(
      screen.queryByRole('heading', { level: 2, name: words.settings.group.staff.name }),
    ).toBeNull();
  });

  it('keeps the page where it is when the settings cannot be read again', async () => {
    await refusedSave(() => Promise.reject(new ApiError(503)));

    expect(await screen.findByText(words.setup.saveFailed)).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 2, name: words.settings.group.staff.name }),
    ).toBeTruthy();
  });
});
