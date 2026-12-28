import { ALL_SHOWN, UNIT_HELD } from '@credo/shared';
import { DEMO_CODE, DEMO_EMPLOYEES } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { openApp } from '../../../tests/open';
import { wayBack } from '../../../tests/wayBack';
import { atWidth } from '../../../tests/width';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const NAME = 'Minh Phát';
const PATH = `/operator/clients/${DEMO_CODE}/staff-setup`;
const open = (path = PATH, options: Parameters<typeof openApp>[1] = {}) =>
  openApp(path, { operator: true, ...options });
const user = userEvent.setup({ delay: null });
const edit = (name: string) => words.setup.edit.replace('{{name}}', name);
const save = () => screen.getByRole('button', { name: words.settings.save });
const working = (name: string) =>
  DEMO_EMPLOYEES.filter((person) => !person.archived && person.department?.name === name).length;
/** The page once the setup is read. */
const loaded = async () => await screen.findByRole('button', { name: edit('Kho') });
async function opened(name: string) {
  await user.click(await screen.findByRole('button', { name: edit(name) }));
  return within(screen.getByRole('group', { name: edit(name) }));
}

/** A fault of one box is said under that box, as the box's own description. */
const saidAt = async (box: () => HTMLElement, word: string) => {
  const line = await screen.findByText(word);
  expect(box().getAttribute('aria-describedby')?.split(' ')).toContain(line.id);
};

describe('a client’s departments and positions, set by the operator in its root’s place', () => {
  it('is titled Staff with the Root tag beside it, leads back to the client, draws the departments with their people, and no line of what credo turned on', async () => {
    open(PATH, {
      override: (spied) =>
        spied.getSettingsShown.mockResolvedValue({
          shown: { ...ALL_SHOWN, flow: false },
          version: null,
        }),
    });

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.settings.group.staff.name,
      }),
    ).toBeTruthy();
    await loaded();
    expect(await screen.findByText(words.settings.rootTag)).toBeTruthy();
    expect(screen.queryByText(/in place of the root/)).toBeNull();
    expect(
      screen
        .getAllByRole('link', { name: NAME })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toEqual([`/operator/clients/${DEMO_CODE}`]);
    expect(
      screen.getAllByText(words.setup.people.replace('{{count}}', String(working('Kho')))).length,
    ).toBeGreaterThan(0);
    // its first section is the one row that opens the staff record's items, saying which are on
    expect(screen.getByText(words.setup.extraTitle)).toBeTruthy();
    const items = (
      await screen.findByText(words.operator.staffSwitches, { selector: 'span' })
    ).closest('a');
    expect(items?.getAttribute('href')).toBe(`${PATH.replace('staff-setup', 'staff')}`);
    expect(items?.textContent).toContain(words.setup.fieldPhoto.replaceAll(' ', '\u00a0'));
    expect(screen.queryByText(/Enabled by Credo/)).toBeNull();
  });

  it('on a phone folds its departments, positions, fields and numbering, each closed with its line, and leaves the first section, a link, as it is', async () => {
    atWidth('phone');
    open();

    const departments = await screen.findByRole('button', { name: words.setup.departments });
    expect(departments.getAttribute('aria-expanded')).toBe('false');
    expect(departments.textContent).toMatch(/\d+ departments/);
    for (const name of [words.setup.positions, words.setup.ownTitle, words.setup.numberingTitle]) {
      expect(screen.getByRole('button', { name }).getAttribute('aria-expanded')).toBe('false');
    }
    expect(screen.queryByRole('button', { name: words.setup.extraTitle })).toBeNull();
    await user.click(departments);
    const row = await opened('Kho');
    expect(row).toBeTruthy();
    // a department opens as a full-screen step titled by its name: its rights are closed folds, and "Done" shuts it
    const step = within(screen.getByRole('dialog', { name: 'Kho' }));
    expect(
      step
        .getByRole('button', { name: new RegExp(`^${words.permissions.area.orders}`) })
        .getAttribute('aria-expanded'),
    ).toBe('false');
    await user.click(step.getByRole('button', { name: words.parts.done }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('on a phone a field added opens as a step at its add, its Done leaving the field in the list', async () => {
    atWidth('phone');
    open();
    await user.click(await screen.findByRole('button', { name: words.setup.ownTitle }));
    await user.click(await screen.findByRole('button', { name: words.setup.ownAdd }));

    const step = within(await screen.findByRole('dialog', { name: words.setup.newField }));
    expect(step.getByRole('textbox', { name: new RegExp(`^${words.setup.ownKey}`) })).toBeTruthy();
    await user.click(step.getByRole('button', { name: words.parts.done }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: edit(words.setup.newField) })).toBeTruthy();
  });

  it('draws no Root tag where the root may not set staff, and its row says nothing of the items where their read fails', async () => {
    open(PATH, {
      override: (api) => {
        api.getSettingsShown.mockResolvedValue({
          shown: { ...ALL_SHOWN, staff: false },
          version: null,
        });
        api.getStaffSwitches.mockRejectedValue(new ApiError(503));
      },
    });
    await loaded();

    expect(screen.queryByText(words.settings.rootTag)).toBeNull();
    const items = screen.getByText(words.operator.staffSwitches, { selector: 'span' }).closest('a');
    expect(items?.textContent).toBe(words.operator.staffSwitches);
  });

  it('refuses a department with people and says why; a new department added, Save sends the setup over the version read and “Saved” shows', async () => {
    const { api } = open();
    await loaded();
    const kho = working('Kho');
    const row = await opened('Kho');
    const remove = row.getByRole('button', { name: `${words.setup.remove} Kho` });
    expect((remove as HTMLButtonElement).disabled).toBe(true);
    expect(
      row.getByText(words.setup.stillInDepartment.replace('{{count}}', String(kho))),
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: words.setup.add }));
    const fresh = within(screen.getByRole('group', { name: edit(words.setup.newDepartment) }));
    await user.type(fresh.getByRole('textbox', { name: /^Name/ }), 'Bếp');
    await user.click(save());

    await waitFor(() => expect(api.setClientStaffSetup).toHaveBeenCalledOnce());
    const read = (await api.getClientStaffSetup.mock.results[0]?.value) as { version: string };
    const [code, sent, version] = api.setClientStaffSetup.mock.calls[0];
    expect(code).toBe(DEMO_CODE);
    expect(sent.departments.at(-1)).toMatchObject({ name: 'Bếp' });
    expect(version).toBe(read.version);
    expect((await screen.findByText(words.settings.savedMark)).textContent).toBe(
      words.settings.savedMark,
    );
    expect((await api.getClientStaffSetup(DEMO_CODE)).setup.departments.at(-1)?.name).toBe('Bếp');
  });

  it('brings its custom fields into view once, when the address ends `#own` and the setup is drawn, and not again at a save', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    try {
      open(`${PATH}#own`, { language: 'vi' });
      const vi_ = DICTIONARIES.vi;
      await screen.findByRole('button', { name: vi_.setup.edit.replace('{{name}}', 'Kho') });

      expect(scroll).toHaveBeenCalledOnce();
      expect(scroll.mock.contexts[0]).toBe(
        screen.getByRole('heading', { name: vi_.setup.ownTitle }).closest('section'),
      );
      expect((scroll.mock.contexts[0] as Element).id).toBe('own');
      await user.click(
        screen.getByRole('button', { name: vi_.setup.edit.replace('{{name}}', 'Kho') }),
      );
      const kho = within(
        screen.getByRole('group', { name: vi_.setup.edit.replace('{{name}}', 'Kho') }),
      );
      await user.type(kho.getByRole('textbox', { name: /^Tên/ }), ' 2');
      await user.click(screen.getByRole('button', { name: vi_.settings.save }));
      await screen.findByText(vi_.settings.savedMark);
      expect(scroll).toHaveBeenCalledOnce();
    } finally {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });

  it('scrolls nowhere without the hash, nor where the browser has no scrollIntoView', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    try {
      open();
      await loaded();
      expect(scroll).not.toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
    open(`${PATH}#own`);
    expect(await loaded()).toBeTruthy();
  });

  it('A department name another department holds, or a position name another position holds, is said so on the second row and Save stays off; a department and a position may share one', async () => {
    const { api } = open();
    await loaded();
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
  });

  it('says a save over a newer setup is refused and its reload shows the newer; while the reload fails the conflict stands', async () => {
    const { api } = open(PATH, { cue: 'setClientStaffSetup:409' });
    await loaded();
    await user.type((await opened('Kho')).getByRole('textbox', { name: /^Name/ }), ' 2');

    await user.click(save());

    expect((await screen.findByRole('alert')).textContent).toContain(words.setup.conflict);
    expect(screen.getByDisplayValue('Kho 2')).toBeTruthy();
    api.getClientStaffSetup.mockRejectedValueOnce(new ApiError(503));
    await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
    await waitFor(() => expect(api.getClientStaffSetup).toHaveBeenCalledTimes(2));
    expect(screen.getByText(words.setup.conflict)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
    await waitFor(() => expect(screen.queryByText(words.setup.conflict)).toBeNull());
    expect(api.getClientStaffSetup).toHaveBeenCalledTimes(3);
  });

  it('opens the sign-in prompt where the reload after a conflict finds the session ended', async () => {
    const { api } = open(PATH, { cue: 'setClientStaffSetup:409' });
    await loaded();
    await user.type((await opened('Kho')).getByRole('textbox', { name: /^Name/ }), ' 2');
    await user.click(save());
    await screen.findByText(words.setup.conflict);
    api.getClientStaffSetup.mockRejectedValueOnce(new ApiError(401));

    await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
  });

  it('says a failure and a refusal and keeps what was typed, and a 401 opens the prompt', async () => {
    const { api } = open();
    await loaded();
    await user.type((await opened('Kho')).getByRole('textbox', { name: /^Name/ }), '!');

    api.setClientStaffSetup.mockRejectedValueOnce(new ApiError(503));
    await user.click(save());
    expect((await screen.findByRole('alert')).textContent).toContain(words.setup.saveFailed);
    expect(screen.getByDisplayValue('Kho!')).toBeTruthy();

    api.setClientStaffSetup.mockRejectedValueOnce(new ApiError(400));
    await user.click(save());
    expect(await screen.findByText(words.setup.saveRefused)).toBeTruthy();

    api.setClientStaffSetup.mockRejectedValueOnce(new ApiError(401));
    await user.click(save());
    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
  });

  it('sends nothing for a numbering it would not take, and says so', async () => {
    const { api } = open();
    await loaded();
    const digits = screen.getByRole('textbox', { name: words.setup.numberingDigits });
    await user.clear(digits);
    await user.type(digits, 'x');

    await user.click(save());

    await saidAt(() => digits, words.setup.digitsBad);
    expect(api.setClientStaffSetup).not.toHaveBeenCalled();
  });

  it('is said so, with the way back, for a code that is no client', async () => {
    open('/operator/clients/nobody/staff-setup');

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
    expect(wayBack(words.operator.back).getAttribute('href')).toBe('/operator/clients');
  });

  it('says why a save is refused for a unit that still has people, and keeps what was typed', async () => {
    const { api } = open();
    await loaded();
    await user.type((await opened('Kho')).getByRole('textbox', { name: /^Name/ }), '!');
    api.setClientStaffSetup.mockRejectedValueOnce(new ApiError(400, true, null, UNIT_HELD));

    await user.click(save());

    expect(await screen.findByText(words.setup.unitHeld)).toBeTruthy();
    expect(screen.getByDisplayValue('Kho!')).toBeTruthy();
  });
});
