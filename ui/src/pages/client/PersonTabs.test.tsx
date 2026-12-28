import { versionOf } from '../../../tests/staff';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PERMISSION_AREAS, staffConfig } from '@credo/shared';
import { DEMO_STAFF_SETUP } from '@credo/shared/demo';
import {
  changePeople,
  changeSetup,
  editing,
  openApp,
  person,
  startEditing,
} from '../../../tests/open';
import { DICTIONARIES } from '../../i18n';
import { atWidth } from '../../../tests/width';
import { choose } from '../../../tests/choose';
import { RIGHT_TICKS } from '../../../tests/rights';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const at = (code: string) => `/staff/${person(code).id}`;
const toTab = async (name: string) => user.click(await screen.findByRole('tab', { name }));
/** The one card of a person read from 768, waited for. */
const facts = () =>
  waitFor(() => {
    const card = document.querySelector<HTMLElement>('[data-part="record-facts"]');
    expect(card).not.toBeNull();
    return card!;
  });
/** An act standing in "⋯" from 768, pressed. */
const fromMenu = async (name: string) => {
  await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
  await user.click(await screen.findByRole('menuitem', { name }));
};

describe('the rights tab from 768', () => {
  it('keeps its place when “Edit” is pressed on it, and a save refused at the profile’s boxes goes to them', async () => {
    const { api } = openApp(at('EMP-0002'));
    await toTab(words.person.tab.permissions);
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    const rights = () => screen.getByRole('tab', { name: words.person.tab.permissions });
    expect(rights().getAttribute('aria-selected')).toBe('true');

    await toTab(words.person.tab.profile);
    await user.clear(screen.getByRole('textbox', { name: new RegExp(words.person.name) }));
    await toTab(words.person.tab.permissions);
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(
      screen.getByRole('tab', { name: words.person.tab.profile }).getAttribute('aria-selected'),
    ).toBe('true');
    expect(api.saveEmployee).not.toHaveBeenCalled();
  });
});

describe('a person’s page, read first', () => {
  it('shows the avatar’s letters, the name, the status and one line of who they are, the short name first, and under the card three tabs for the root, the sign-in open', async () => {
    const hung = person('EMP-0002');
    openApp(at('EMP-0002'));

    const title = await screen.findByRole('heading', { level: 2, name: hung.name });
    // the heading, its tag and chip, the acts and the avatar's letters stand in one header
    const header = screen.getByRole('button', { name: words.person.edit }).closest('[data-act]')!
      .parentElement!.parentElement!;
    expect(header.contains(title)).toBe(true);
    expect(within(header).getByText('H')).toBeTruthy();
    // a working person shows no status tag
    expect(within(header).queryByText(words.staff.chipActive)).toBeNull();
    // the short name and the code are words, the department and the position badges after them
    for (const [at, part] of [hung.shortName, hung.code].entries()) {
      // each part is a piece of its own, its " · " held to it
      expect(within(header).getByText(at < 1 ? `${part} ·` : part!)).toBeTruthy();
    }
    // the number is the card's, not the head line's
    expect(within(header).queryByText(/0903-111-002/)).toBeNull();
    expect(within(await facts()).getByText('0903-111-002')).toBeTruthy();
    expect(within(header).getByText(hung.department!.name)).toBeTruthy();
    expect(within(header).getByText(hung.position!.name)).toBeTruthy();
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe(words.person.tab.signIn);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      words.person.tab.signIn,
      words.person.tab.permissions,
      words.person.tab.history,
    ]);
  });

  it('reads the ID card in groups of three and a licence’s end with the days left under 90, or that it ended', async () => {
    const ending =
      (expires: string) =>
      (spied: Parameters<typeof changePeople>[0], original: Parameters<typeof changePeople>[1]) =>
        changePeople(spied, original, (employee) => ({
          ...employee,
          personal: { ...employee.personal, licence: { number: 'C1', class: 'C', expires } },
        }));
    const soon = openApp(at('EMP-0005'), { override: ending('2026-12-24') });
    const card = await facts();
    expect(within(card).getByText('000 100 000 005')).toBeTruthy();
    expect(within(card).getByText('C1 · Class C')).toBeTruthy();
    expect(within(card).getByText('24 Dec 2026')).toBeTruthy();
    expect(
      within(card).getByText(words.person.licenceLeft.replace('{{count}}', '50')),
    ).toBeTruthy();
    soon.unmount();

    const ended = openApp(at('EMP-0005'), { override: ending('2026-10-01') });
    expect(await within(await facts()).findByText(words.person.licenceExpired)).toBeTruthy();
    ended.unmount();

    openApp(at('EMP-0005'), { override: ending('2027-12-24') });
    const far = await facts();
    expect(within(far).queryByText(words.person.licenceExpired)).toBeNull();
    expect(within(far).queryByText(/days left$/)).toBeNull();
  });
});

describe('a person’s page, edited in place', () => {
  it('counts the changes in the bar, by their names, and the bar goes when they are undone by hand', async () => {
    openApp(at('EMP-0001'));
    await startEditing();

    await user.type(await screen.findByLabelText(words.person.phone), '9');
    expect(screen.getByTestId('save-bar').textContent).toContain(
      words.settings.dirty.replace('{{count}}', '1'),
    );
    await user.type(screen.getByLabelText(words.person.note), '!');
    expect(screen.getByTestId('save-bar').textContent).toContain(
      words.settings.dirtyMany.replace('{{count}}', '2'),
    );
    await user.type(screen.getByLabelText(words.person.phone), '{Backspace}');
    await user.type(screen.getByLabelText(words.person.note), '{Backspace}');
    expect(screen.queryByTestId('save-bar')).toBeNull();
  });

  it('counts a changed personal item and a company’s own field', async () => {
    openApp(editing(at('EMP-0005')));
    await user.type(await screen.findByLabelText(words.fields.address), '!');
    await user.type(screen.getByLabelText('Vehicle plate'), '!');

    expect(screen.getByTestId('save-bar').textContent).toContain(
      words.settings.dirtyMany.replace('{{count}}', '2'),
    );
  });

  it('says under a personal item, a department and a position what someone else saved first, in the words the page reads them in', async () => {
    const tung = person('EMP-0005');
    const { api } = openApp(editing(at('EMP-0005')));
    await user.type(await screen.findByLabelText(words.person.note), '!');
    await api.saveEmployee(tung.id, {
      version: await versionOf(api, tung.id),
      name: tung.name,
      extra: tung.extra,
      personal: { ...tung.personal, address: '9 Trần Phú', birthDate: '1990-02-03' },
      departmentId: null,
      positionId: null,
    });

    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(
      await screen.findByText(words.person.latest.replace('{{value}}', '9 Trần Phú')),
    ).toBeTruthy();
    expect(screen.getByText(words.person.latest.replace('{{value}}', '3 Feb 1990'))).toBeTruthy();
    expect(screen.getAllByText(words.person.latest.replace('{{value}}', '—'))).toHaveLength(2);
  });

  it('says under a company’s own field what someone else saved first', async () => {
    const tung = person('EMP-0005');
    const { api } = openApp(editing(at('EMP-0005')));
    await user.type(await screen.findByLabelText(words.person.note), '!');
    await api.saveEmployee(tung.id, {
      version: await versionOf(api, tung.id),
      name: tung.name,
      extra: { ...tung.extra, plate: '99A-000.00' },
    });

    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(
      await screen.findByText(words.person.latest.replace('{{value}}', '99A-000.00')),
    ).toBeTruthy();
  });
});

describe('a person’s permissions tab', () => {
  it('groups each permission under its area, and its bar counts the change, undoes it and saves it', async () => {
    const { api } = openApp(at('EMP-0004'));
    await toTab(words.person.tab.permissions);

    // every right is a tick in its feature's box, in the catalogue's order
    expect(
      screen.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent),
    ).toEqual(PERMISSION_AREAS.map((area) => words.permissions.area[area]));
    expect(screen.getAllByRole('checkbox')).toHaveLength(RIGHT_TICKS - 1);
    expect(screen.queryByRole('table')).toBeNull();
    const tick = () =>
      screen.getByRole<HTMLInputElement>('checkbox', { name: words.permissions.staff_canDelete });
    expect(tick().checked).toBe(false);
    await user.click(tick());
    expect(tick().checked).toBe(true);
    // the rights are one set: the bar gives no number
    expect(screen.getByTestId('save-bar').textContent).toContain(words.settings.dirtyAny);

    await user.click(screen.getByRole('button', { name: words.settings.undo }));
    expect(screen.queryByTestId('save-bar')).toBeNull();
    expect(tick().checked).toBe(false);

    await user.click(tick());
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);
    expect(api.saveEmployee).toHaveBeenCalledWith(
      person('EMP-0004').id,
      expect.objectContaining({
        name: person('EMP-0004').name,
        permissions: { 'staff.canDelete': true },
      }),
    );
  });

  it('a save that moved no right, department or position leaves the rights out, so the server keeps the stored layer', async () => {
    const { api } = openApp(editing(at('EMP-0004')));
    await user.type(await screen.findByLabelText(words.person.note), '!');

    await user.click(screen.getByRole('button', { name: words.settings.save }));

    await screen.findByText(words.person.saved);
    expect(api.saveEmployee).toHaveBeenCalledTimes(1);
    expect(api.saveEmployee.mock.calls[0][1]).not.toHaveProperty('permissions');
  });
});

describe('a person’s permissions tab, the department or position changed', () => {
  const tickOf = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });
  const unit = (kind: 'departments' | 'positions', name: string) =>
    DEMO_STAFF_SETUP[kind].find((each) => each.name === name)!.name;

  it('draws the new department’s rights, sends the right pressed to refuse as refused, and the undo brings the old department’s back', async () => {
    const { api } = openApp(editing(at('EMP-0004')));
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.person.department }),
      unit('departments', 'Văn phòng'),
    );
    await toTab(words.person.tab.permissions);

    // Kho gives no "add staff"; the office does, and the tab says so before the save does
    expect(tickOf(words.permissions.staff_canCreate).checked).toBe(true);
    await user.click(tickOf(words.permissions.staff_canCreate));
    expect(tickOf(words.permissions.staff_canCreate).checked).toBe(false);

    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);
    expect(api.saveEmployee).toHaveBeenCalledWith(
      person('EMP-0004').id,
      expect.objectContaining({
        departmentId: DEMO_STAFF_SETUP.departments[1].id,
        permissions: { 'staff.canCreate': false },
      }),
    );
  });

  it('draws what the save grants for a changed department, and undoing it draws the old department’s', async () => {
    const { api } = openApp(editing(at('EMP-0004')));
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.person.department }),
      unit('departments', 'Giao hàng'),
    );
    await toTab(words.person.tab.permissions);
    // Giao hàng takes the view of staff away and gives deliveries
    expect(tickOf(words.permissions.staff_canView).checked).toBe(false);
    expect(tickOf(words.permissions.deliveries_canDeliver).checked).toBe(true);

    await user.click(screen.getByRole('button', { name: words.settings.undo }));
    expect(tickOf(words.permissions.staff_canView).checked).toBe(true);
    expect(tickOf(words.permissions.deliveries_canDeliver).checked).toBe(false);
    expect(api.saveEmployee).not.toHaveBeenCalled();
  });

  it('draws the new position’s rights', async () => {
    openApp(editing(at('EMP-0004')));
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.person.position }),
      unit('positions', 'Quản lý'),
    );
    await toTab(words.person.tab.permissions);

    expect(tickOf(words.permissions.staff_canDelete).checked).toBe(true);
  });
});

describe('a person’s permissions pressed and pressed back', () => {
  it('leaves no bar where the stored rights were not in the catalogue’s order', async () => {
    openApp(at('EMP-0004'), {
      override: (spied, original) =>
        changePeople(spied, original, (employee) => ({
          ...employee,
          // products come after customers in the catalogue
          permissions: { 'products.canDelete': true, 'customers.canDelete': true },
        })),
    });
    await toTab(words.person.tab.permissions);
    const tick = () =>
      screen.getByRole<HTMLInputElement>('checkbox', {
        name: words.permissions.products_canDelete,
      });

    await user.click(tick());
    expect(screen.getByTestId('save-bar')).toBeTruthy();
    await user.click(tick());

    expect(screen.queryByTestId('save-bar')).toBeNull();
  });
});

describe('a person’s passkeys', () => {
  it('Escape leaves the confirm as it was, with the passkeys still held', async () => {
    const { api } = openApp(at('EMP-0001'));
    await fromMenu(words.person.passkeysRemoveAll);
    expect(screen.getByRole('dialog')).toBeTruthy();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).toBeNull();
    await toTab(words.person.tab.signIn);
    expect(screen.getByText(words.person.passkeysCount).parentElement?.textContent).toContain('2');
    expect(api.removePersonPasskeys).not.toHaveBeenCalled();
  });
});

describe('a person’s page where the company or the person lacks something', () => {
  it('sends no short name when the company keeps none, and a non-root reads a person with no department as empty boxes', async () => {
    const off = openApp(editing(at('EMP-0002')), {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          fields: { ...staffConfig(setup).fields, shortName: false },
        })),
    });
    await user.type(await screen.findByLabelText(words.person.note), '!');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);
    expect(off.api.saveEmployee.mock.calls[0]?.[1]).not.toHaveProperty('shortName');
    off.unmount();

    openApp(editing(at('EMP-0007')), { as: 'EMP-0001' });
    expect((await screen.findByLabelText<HTMLInputElement>(words.person.department)).value).toBe(
      '',
    );
    expect(screen.getByLabelText<HTMLInputElement>(words.person.position).value).toBe('');
  });

  it('saves the permissions of a person in no department and no position with neither', async () => {
    const { api } = openApp(at('EMP-0007'));
    await toTab(words.person.tab.permissions);
    await user.click(screen.getByRole('checkbox', { name: words.permissions.staff_canDelete }));

    await user.click(screen.getByRole('button', { name: words.settings.save }));

    await screen.findByText(words.person.saved);
    expect(api.saveEmployee).toHaveBeenCalledWith(
      person('EMP-0007').id,
      expect.objectContaining({ departmentId: null, positionId: null }),
    );
  });

  it('falls back to the sign-in tab when the tab open goes: a person switched off has no permissions tab', async () => {
    openApp(at('EMP-0006'));
    await toTab(words.person.tab.permissions);
    await fromMenu(words.person.switchOff);
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: words.person.switchOffConfirm,
      }),
    );

    await screen.findAllByText(words.staff.chipInactive);
    expect(screen.queryByRole('tab', { name: words.person.tab.permissions })).toBeNull();
    expect(
      screen.getByRole('tab', { name: words.person.tab.signIn }).getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('on a phone the header holds no acts and no “…” menu: they stand in a block under it, the password among them', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await screen.findByRole('heading', { level: 2, name: person('EMP-0002').name });

    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.person.openPassword }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });
});
