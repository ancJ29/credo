import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { staffConfig } from '@credo/shared';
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

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const at = (code: string) => `/staff/${person(code).id}`;
const toTab = async (name: string) => user.click(await screen.findByRole('tab', { name }));
/** A card of the page, by its title. */
const cardOf = async (title: string) =>
  (await screen.findByRole('heading', { level: 3, name: title })).closest('section') as HTMLElement;

describe('a person’s page, read first', () => {
  it('shows the avatar’s letters, the name, the status and one line of who they are, the short name first, and four tabs for the root', async () => {
    const hung = person('EMP-0002');
    openApp(at('EMP-0002'));

    const title = await screen.findByRole('heading', { level: 2, name: hung.name });
    // the heading, its tag and chip, the acts and the avatar's letters stand in one header
    const header =
      title.closest('div')!.parentElement!.parentElement!.parentElement!.parentElement!;
    expect(within(header).getByText('HT')).toBeTruthy();
    expect(within(header).getByText(words.staff.chipActive)).toBeTruthy();
    expect(
      within(header).getByText(
        [
          hung.shortName,
          hung.code,
          hung.department?.name,
          hung.position?.name,
          '0903 111 002',
        ].join(' · '),
      ),
    ).toBeTruthy();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      words.person.tab.profile,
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
    const card = await cardOf(words.fields.personalCard);
    expect(within(card).getByText('000 100 000 005')).toBeTruthy();
    expect(within(card).getByText('C1 · Class C')).toBeTruthy();
    expect(within(card).getByText('24 Dec 2026')).toBeTruthy();
    expect(
      within(card).getByText(words.person.licenceLeft.replace('{{count}}', '50')),
    ).toBeTruthy();
    soon.unmount();

    const ended = openApp(at('EMP-0005'), { override: ending('2026-10-01') });
    expect(
      await within(await cardOf(words.fields.personalCard)).findByText(words.person.licenceExpired),
    ).toBeTruthy();
    ended.unmount();

    openApp(at('EMP-0005'), { override: ending('2027-12-24') });
    const far = await cardOf(words.fields.personalCard);
    expect(within(far).queryByText(words.person.licenceExpired)).toBeNull();
    expect(within(far).queryByText(/days left$/)).toBeNull();
  });
});

describe('a person’s page, edited in place', () => {
  it('counts the changes in the bar, by their names, and the bar goes when they are undone by hand', async () => {
    const lan = person('EMP-0001');
    openApp(at('EMP-0001'));
    await startEditing();

    await user.type(await screen.findByLabelText(words.person.phone), '9');
    expect(screen.getByTestId('save-bar').textContent).toContain(
      `1 unsaved change in ${lan.name}: ${words.person.phone}`,
    );
    await user.type(screen.getByLabelText(words.person.note), '!');
    expect(screen.getByTestId('save-bar').textContent).toContain(
      `2 unsaved changes in ${lan.name}: ${words.person.phone}, ${words.person.note}`,
    );
    await user.type(screen.getByLabelText(words.person.phone), '{Backspace}');
    await user.type(screen.getByLabelText(words.person.note), '{Backspace}');
    expect(screen.queryByTestId('save-bar')).toBeNull();
  });

  it('names a changed personal item and a company’s own field by their labels', async () => {
    openApp(editing(at('EMP-0005')));
    await user.type(await screen.findByLabelText(words.fields.address), '!');
    await user.type(screen.getByLabelText('Vehicle plate'), '!');

    expect(screen.getByTestId('save-bar').textContent).toContain(
      `${words.fields.address}, Vehicle plate`,
    );
  });

  it('says under a personal item, a department and a position what someone else saved first, in the words the page reads them in', async () => {
    const tung = person('EMP-0005');
    const { api } = openApp(editing(at('EMP-0005')));
    await user.type(await screen.findByLabelText(words.person.note), '!');
    await api.saveEmployee(tung.id, {
      version: 'e1',
      name: tung.name,
      extra: tung.extra,
      personal: { ...tung.personal, address: '9 Trần Phú', birthDate: '1990-02-03' },
      departmentId: null,
      positionId: null,
    });

    await user.click(screen.getByRole('button', { name: words.person.save }));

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
      version: 'e1',
      name: tung.name,
      extra: { ...tung.extra, plate: '99A-000.00' },
    });

    await user.click(screen.getByRole('button', { name: words.person.save }));

    expect(
      await screen.findByText(words.person.latest.replace('{{value}}', '99A-000.00')),
    ).toBeTruthy();
  });
});

describe('a person’s permissions tab', () => {
  it('groups each permission under its area, and its bar counts the change, undoes it and saves it', async () => {
    const { api } = openApp(at('EMP-0004'));
    await toTab(words.person.tab.permissions);

    expect(
      screen.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent),
    ).toEqual([
      words.permissions.area.staff,
      words.permissions.area.settings,
      words.permissions.area.orders,
      words.permissions.area.deliveries,
    ]);
    const group = () =>
      screen.getByRole('radiogroup', {
        name: `${words.person.permissions}: ${words.permissions.staff_canDelete}`,
      });
    await user.click(within(group()).getByText(words.permissions.allow));
    expect(screen.getByTestId('save-bar').textContent).toContain(
      `1 unsaved change in ${person('EMP-0004').name}: ${words.person.permissions}`,
    );

    await user.click(screen.getByRole('button', { name: words.settings.undo }));
    expect(screen.queryByTestId('save-bar')).toBeNull();
    expect(screen.queryByText(words.permissions.custom)).toBeNull();

    await user.click(within(group()).getByText(words.permissions.allow));
    await user.click(screen.getByRole('button', { name: words.person.save }));
    await screen.findByText(words.person.saved);
    expect(api.saveEmployee).toHaveBeenCalledWith(
      person('EMP-0004').id,
      expect.objectContaining({
        version: 'e1',
        name: person('EMP-0004').name,
        permissions: { 'staff.canDelete': true },
      }),
    );
  });
});

describe('a person’s passkeys', () => {
  it('Escape leaves the confirm as it was, with the passkeys still held', async () => {
    const { api } = openApp(at('EMP-0001'));
    await toTab(words.person.tab.signIn);
    await user.click(await screen.findByRole('button', { name: words.person.passkeysRemoveAll }));
    expect(screen.getByRole('dialog')).toBeTruthy();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      screen.getByText(
        words.person.passkeysHeld
          .replace('{{name}}', person('EMP-0001').name)
          .replace('{{count}}', '2'),
      ),
    ).toBeTruthy();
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
    await user.click(screen.getByRole('button', { name: words.person.save }));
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
    await user.click(
      within(
        screen.getByRole('radiogroup', {
          name: `${words.person.permissions}: ${words.permissions.staff_canDelete}`,
        }),
      ).getByText(words.permissions.allow),
    );

    await user.click(screen.getByRole('button', { name: words.person.save }));

    await screen.findByText(words.person.saved);
    expect(api.saveEmployee).toHaveBeenCalledWith(
      person('EMP-0007').id,
      expect.objectContaining({ departmentId: null, positionId: null }),
    );
  });

  it('falls back to the profile when the tab open goes: a person switched off has no permissions tab', async () => {
    openApp(at('EMP-0006'));
    await toTab(words.person.tab.permissions);
    await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
    await user.click(screen.getByRole('menuitem', { name: words.person.switchOff }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: words.person.switchOffConfirm,
      }),
    );

    await screen.findByText(words.person.archived);
    expect(screen.queryByRole('tab', { name: words.person.tab.permissions })).toBeNull();
    expect(
      screen.getByRole('tab', { name: words.person.tab.profile }).getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('on a phone the header keeps the main acts in one row and the password act is the first of the “…” menu', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await screen.findByRole('heading', { level: 2, name: person('EMP-0002').name });

    expect(screen.queryByRole('button', { name: words.person.openPassword })).toBeNull();
    expect(screen.getByRole('button', { name: words.person.openQr })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.person.moreActs }));
    const items = (await screen.findAllByRole('menuitem')).map((item) => item.textContent);
    expect(items[0]).toBe(words.person.openPassword);
    await user.click(screen.getByRole('menuitem', { name: words.person.openPassword }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });
});
