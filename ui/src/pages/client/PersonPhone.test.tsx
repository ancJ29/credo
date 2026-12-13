import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { staffConfig } from '@credo/shared';
import { changeCopy, changePeople, changeSetup, openApp, person } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const at = (code: string) => `/staff/${person(code).id}`;
const heading = (code: string) =>
  screen.findByRole('heading', { level: 2, name: person(code).name });
/** The words of the acts row under the header, as drawn, in the order they stand (the password's the short one); none where the row is not drawn. */
const acts = async (code: string) => {
  await heading(code);
  const row = screen.queryByRole('group', { name: words.person.acts });
  return row ? [...row.querySelectorAll('button, a')].map((act) => act.textContent) : [];
};
/** A section's title row on a phone: a press named by its title, then what the section holds in grey. */
const section = (title: string) =>
  screen.findByRole('heading', { level: 3, name: new RegExp(`^${title}`) });
/** The sections are folded when the page opens: this opens one and says so. */
const unfold = async (title: string) => {
  const press = within(await section(title)).getByRole('button');
  expect(press.getAttribute('aria-expanded')).toBe('false');
  await user.click(press);
  return press;
};
const basic = () => screen.queryByRole('heading', { level: 3, name: words.person.basic });

// These screens draw both forms of an act (words and icon); the stylesheet hides one, so the test does as well.
beforeEach(hideByWidthNow);

describe('a person’s page on a phone', () => {
  it('the root, QR sign-in on, number on file: the sign-in acts first, then the call, in one row, and the edit as the title row’s pencil; no “…” menu', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'), { signIns: true });

    expect(await acts('EMP-0002')).toEqual([
      words.invite.act,
      words.person.openQr,
      words.staff.password,
      words.staff.call,
    ]);
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
    expect(screen.getByRole('link', { name: words.staff.call }).getAttribute('href')).toBe(
      'tel:0903111002',
    );
    // The row draws the short word under the key, and the act is still found by its whole name.
    expect(screen.getByRole('button', { name: words.person.openPassword }).textContent).toBe(
      words.staff.password,
    );

    await user.click(screen.getByRole('button', { name: words.person.openQr }));
    expect(
      await screen.findByRole('dialog', { name: new RegExp(words.person.qrTitle) }),
    ).toBeTruthy();
  });

  it('the invitation act opens its window for the person, with the message to send', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'), { signIns: true });

    await user.click(await screen.findByRole('button', { name: words.invite.act }));

    expect(
      await screen.findByRole('dialog', { name: new RegExp(words.invite.title.slice(0, 4)) }),
    ).toBeTruthy();
    expect(await screen.findByRole('textbox', { name: words.invite.message })).toBeTruthy();
  });

  it('the header line keeps the code, the department and the position, not the number the call act carries', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    const title = await heading('EMP-0002');

    const line = title.parentElement!.parentElement!.textContent ?? '';
    expect(line).toContain(person('EMP-0002').code);
    expect(line).not.toContain('0903 111 002');
  });

  it('the contacts card reads the number as 0903-111-002 with a call button beside it, a tel link named by the number', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');

    await unfold(words.person.contacts);
    const contacts = within((await section(words.person.contacts)).closest('section')!);
    // the row holds the one number its line said: open, the line is left out and the number stands once
    expect(contacts.getAllByText('0903-111-002')).toHaveLength(1);
    expect(contacts.getByText(words.person.phone)).toBeTruthy();
    expect(
      contacts
        .getByRole('link', { name: words.phone.call.replace('{{phone}}', '0903-111-002') })
        .getAttribute('href'),
    ).toBe('tel:0903111002');
  });

  it('a person with two numbers keeps the grey line over both while the row is open', async () => {
    atWidth('phone');
    openApp(at('EMP-0004'));
    await heading('EMP-0004');

    const press = await unfold(words.person.contacts);
    expect(press.getAttribute('aria-describedby')).toBeTruthy();
    const contacts = within((await section(words.person.contacts)).closest('section')!);
    expect(contacts.getAllByText('0903-111-004')).toHaveLength(2);
    expect(contacts.getByText('0903-222-004')).toBeTruthy();
  });

  it('a row that holds nothing says so once while it is open', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'), {
      override: (api, original) =>
        changePeople(api, original, (employee) => ({
          ...employee,
          extra: { ...employee.extra, phone: undefined },
        })),
    });
    await heading('EMP-0002');

    const press = await unfold(words.person.contacts);
    expect(press.getAttribute('aria-describedby')).toBeNull();
    const contacts = within((await section(words.person.contacts)).closest('section')!);
    expect(contacts.getAllByText(words.person.nothingYet)).toHaveLength(1);
  });

  it('with QR sign-in off the QR act is not drawn', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'), {
      override: (api, original) =>
        changeSetup(api, original, (setup) => ({
          ...setup,
          fields: { ...staffConfig(setup).fields, qr: false },
        })),
    });

    expect(await acts('EMP-0002')).toEqual([words.staff.password, words.staff.call]);
    expect(screen.queryByRole('button', { name: words.invite.act })).toBeNull();
  });

  it('with no number on file there is no call act', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'), {
      override: (api, original) =>
        changePeople(api, original, (employee) => ({
          ...employee,
          extra: { ...employee.extra, phone: undefined },
        })),
    });

    expect(await acts('EMP-0002')).toEqual([
      words.invite.act,
      words.person.openQr,
      words.staff.password,
    ]);
    expect(screen.queryByRole('link', { name: words.staff.call })).toBeNull();
  });

  it('someone with the right to edit staff, not the root, has the call and the edit', async () => {
    atWidth('phone');
    openApp(at('EMP-0006'), { as: 'EMP-0001' });

    expect(await acts('EMP-0006')).toEqual([words.staff.call]);
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
  });

  it('someone who may only view staff has the call alone', async () => {
    atWidth('phone');
    openApp(at('EMP-0006'), { as: 'EMP-0004' });

    expect(await acts('EMP-0006')).toEqual([words.staff.call]);
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
  });

  it('a locked person, seen by whoever may unlock, has the unlock and the call, and no edit', async () => {
    atWidth('phone');
    openApp(at('EMP-0008'));

    expect(await acts('EMP-0008')).toEqual([words.person.switchOn, words.staff.call]);
    const unlock = screen.getByRole('button', { name: words.person.switchOn });
    expect(screen.getByText(words.staff.chipInactive)).toBeTruthy();

    await user.click(unlock);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(new RegExp(words.person.switchOnTitle))).toBeTruthy();
  });

  it('while reading, the basic card is not drawn; while editing, the title row ends in the cancel, no acts row is drawn and the basic section comes first as boxes', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');
    expect(await section(words.person.contacts)).toBeTruthy();
    expect(basic()).toBeNull();

    await user.click(screen.getByRole('button', { name: words.person.edit }));

    expect(await acts('EMP-0002')).toEqual([]);
    expect(screen.getByRole('button', { name: words.person.stopEdit })).toBeTruthy();
    const cards = screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent);
    expect(cards[0]).toBe(words.person.basic);
    expect(screen.queryByRole('group', { name: words.person.acts })).toBeNull();
    expect(screen.getByLabelText(new RegExp(words.person.name))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.person.stopEdit }));
    expect(basic()).toBeNull();
  });

  it('while editing, the code’s change sits at the end of the code’s row as reading draws it', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');
    await user.click(screen.getByRole('button', { name: words.person.edit }));

    const act = await screen.findByRole('button', { name: words.person.openCode });
    expect(act.getAttribute('data-meaning')).toBe('quiet');
    expect(act.closest('.mantine-Group-root')?.textContent).toContain(words.person.code);
    await user.click(screen.getByRole('button', { name: words.person.stopEdit }));
  });

  it('while editing, someone who is not the root has no change of the code beside it', async () => {
    atWidth('phone');
    openApp(at('EMP-0006'), { as: 'EMP-0001' });
    await heading('EMP-0006');
    await user.click(screen.getByRole('button', { name: words.person.edit }));

    await screen.findByLabelText(new RegExp(words.person.name));
    expect(screen.queryByRole('button', { name: words.person.openCode })).toBeNull();
  });

  it('after a save, the section it changed stays open and the others stay folded; a cancel folds all as before', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');
    const open = (name: string) =>
      screen.getByRole('button', { name: new RegExp(`^${name}`) }).getAttribute('aria-expanded');

    await user.click(screen.getByRole('button', { name: words.person.edit }));
    const box = await screen.findByLabelText(words.person.phone);
    await user.clear(box);
    await user.type(box, '0903111999');
    await user.click(screen.getByRole('button', { name: words.person.save }));
    await screen.findByText(words.person.saved);

    expect(open(words.person.contacts)).toBe('true');
    expect(open(words.person.note)).toBe('false');

    await user.click(screen.getByRole('button', { name: words.person.edit }));
    await user.click(screen.getByRole('button', { name: words.person.stopEdit }));
    expect(open(words.person.contacts)).toBe('false');
  });

  it('the section a save changed is open only right after that save: leaving the profile tab and coming back finds it folded', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');
    const open = (name: string) =>
      screen.getByRole('button', { name: new RegExp(`^${name}`) }).getAttribute('aria-expanded');

    await user.click(screen.getByRole('button', { name: words.person.edit }));
    const box = await screen.findByLabelText(words.person.phone);
    await user.clear(box);
    await user.type(box, '0903111999');
    await user.click(screen.getByRole('button', { name: words.person.save }));
    await screen.findByText(words.person.saved);
    expect(open(words.person.contacts)).toBe('true');

    await user.click(await screen.findByRole('tab', { name: words.person.tab.signIn }));
    await user.click(await screen.findByRole('tab', { name: words.person.tab.profile }));

    expect(open(words.person.contacts)).toBe('false');
  });

  it('the code’s change is under the sign-in name, in the sign-in tab, for the root', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');
    await user.click(screen.getByRole('tab', { name: words.person.tab.signIn }));

    await user.click(await screen.findByRole('button', { name: words.person.openCode }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('the code’s change sits at the end of the code’s row, a 44 px press with its words', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');
    await user.click(screen.getByRole('tab', { name: words.person.tab.signIn }));

    const act = await screen.findByRole('button', { name: words.person.openCode });
    expect(act.getAttribute('data-meaning')).toBe('quiet');
    expect(act.closest('.mantine-Group-root')?.textContent).toContain(words.person.code);
  });

  it('the code’s change is not offered on a phone to someone who is not the root', async () => {
    atWidth('phone');
    openApp(at('EMP-0006'), { as: 'EMP-0001' });
    await heading('EMP-0006');
    await user.click(screen.getByRole('tab', { name: words.person.tab.signIn }));

    await screen.findByText(words.person.code);
    expect(screen.queryByRole('button', { name: words.person.openCode })).toBeNull();
  });

  it('the lock’s confirm is a bottom sheet over the page', async () => {
    atWidth('phone');
    openApp(at('EMP-0006'));
    await heading('EMP-0006');

    await user.click(await screen.findByRole('button', { name: words.parts.dangerZone }));
    await user.click(
      await screen.findByRole('button', { name: new RegExp(words.person.switchOff) }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(dialog.closest('.mantine-Drawer-content')).not.toBeNull();
  });

  it('the passkeys’ confirm is a bottom sheet over the page', async () => {
    atWidth('phone');
    openApp(at('EMP-0001'));
    await heading('EMP-0001');

    await user.click(await screen.findByRole('button', { name: words.parts.dangerZone }));
    await user.click(
      await screen.findByRole('button', { name: new RegExp(words.person.passkeysRemoveAll) }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(dialog.closest('.mantine-Drawer-content')).not.toBeNull();
  });

  it('at 768 and up the header keeps its acts and the “…” menu, and the basic card is drawn', async () => {
    openApp(at('EMP-0002'));
    await heading('EMP-0002');

    expect(screen.getByRole('button', { name: words.person.openPassword })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.person.moreActs })).toBeTruthy();
    expect(basic()).not.toBeNull();
  });

  it('the head is one title row, the short way back and the pencil, over the person; the chip only for a locked person', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');

    const back = screen.getByRole('link', { name: words.staff.back });
    expect(back.textContent).toBe(words.staff.title);
    expect(back.getAttribute('href')).toBe('/staff');
    expect(screen.queryByText(words.staff.chipActive)).toBeNull();
  });

  const pull = (to: number) => {
    fireEvent.touchStart(document, { touches: [{ clientY: 0 }] });
    fireEvent.touchMove(document, { touches: [{ clientY: to }] });
  };

  it('a pull from the top while reading checks the staff copy, with its mark; while editing nothing is pulled', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');

    pull(40);
    expect(screen.getByRole('status', { name: words.common.copyRefresh })).toBeTruthy();
    fireEvent.touchEnd(document);
    pull(200);
    fireEvent.touchEnd(document);
    await waitFor(() =>
      expect(screen.queryByRole('status', { name: words.common.copyRefresh })).toBeNull(),
    );

    await user.click(screen.getByRole('button', { name: words.person.edit }));
    pull(200);
    expect(screen.queryByRole('status', { name: words.common.copyRefresh })).toBeNull();
  });

  it('read on a phone, a field with no value leaves the page and a section with none says so; editing draws every box', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'), {
      override: (api, original) =>
        changePeople(api, original, (employee) => ({
          ...employee,
          extra: {},
          personal: undefined,
        })),
    });
    await heading('EMP-0002');

    await section(words.person.contacts);
    expect(screen.queryByText('—')).toBeNull();
    expect(screen.queryByText(words.person.phone)).toBeNull();
    expect(screen.getAllByText(words.person.nothingYet).length).toBeGreaterThanOrEqual(2);

    await user.click(screen.getByRole('button', { name: words.person.edit }));
    expect(await screen.findByLabelText(words.person.phone)).toBeTruthy();
    expect(screen.queryByText(words.person.nothingYet)).toBeNull();
  });

  it('the note is said once, under its title, without its own label, at every width', async () => {
    openApp(at('EMP-0002'), {
      override: (api, original) =>
        changePeople(api, original, (employee) => ({
          ...employee,
          extra: { ...employee.extra, note: 'Prefers mornings' },
        })),
    });
    await heading('EMP-0002');

    expect(await screen.findByText('Prefers mornings')).toBeTruthy();
    expect(screen.getAllByText(words.person.note)).toHaveLength(1);
  });
});

describe('a folded section says what it holds', () => {
  it('the contacts name the own number, else the personal one where the company keeps it; the note its first line with an ellipsis when more follows', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'), {
      override: (api, original) => {
        changeSetup(api, original, (setup) => ({
          ...setup,
          fields: { ...staffConfig(setup).fields, personalPhone: true },
        }));
        changePeople(api, original, (employee) => ({
          ...employee,
          extra: {
            ...employee.extra,
            phone: undefined,
            personalPhone: '0912345678',
            note: 'Prefers mornings\nNot on Sundays',
          },
        }));
      },
    });
    await heading('EMP-0002');

    expect((await section(words.person.contacts)).textContent).toContain('0912-345-678');
    expect((await section(words.person.note)).textContent).toContain('Prefers mornings…');
    expect((await section(words.person.note)).textContent).not.toContain('Not on Sundays');
  });

  it('the contacts say nothing yet where there is no number and the company keeps no personal one', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'), {
      override: (api, original) =>
        changeCopy(api, original, (data) => ({
          ...data,
          setup: {
            ...data.setup,
            fields: { ...staffConfig(data.setup).fields, personalPhone: false },
          },
          people: data.people.map((held) => ({
            ...held,
            employee: {
              ...held.employee,
              extra: { ...held.employee.extra, phone: undefined, personalPhone: '0912345678' },
            },
          })),
        })),
    });
    await heading('EMP-0002');

    const title = await section(words.person.contacts);
    expect(title.textContent).toContain(words.person.nothingYet);
    expect(title.textContent).not.toContain('0912');
  });
});

describe('a person’s permissions on a phone', () => {
  it('says the intro once, then every right a tick in its feature’s box, disabled until the record edits', async () => {
    atWidth('phone');
    openApp(at('EMP-0004'));
    await heading('EMP-0004');
    await user.click(await screen.findByRole('tab', { name: words.person.tab.permissions }));

    expect(await screen.findByText(words.person.permissionsIntro)).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(
      Object.keys(words.permissions.area).length,
    );
    const ticks = screen.getAllByRole<HTMLInputElement>('checkbox');
    expect(ticks.length).toBeGreaterThan(0);
    expect(ticks.every((one) => one.disabled)).toBe(true);
    expect(screen.queryAllByRole('radiogroup')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: words.person.edit }));
    await waitFor(() =>
      expect(screen.getAllByRole<HTMLInputElement>('checkbox').every((one) => !one.disabled)).toBe(
        true,
      ),
    );
  });
});

describe('one edit of a person on a phone, both tabs', () => {
  const tab = async (name: string) => user.click(await screen.findByRole('tab', { name }));
  const allowDelete = async () => {
    await user.click(
      await screen.findByRole('checkbox', { name: words.permissions.staff_canDelete }),
    );
  };
  const editedBoth = async () => {
    atWidth('phone');
    const opened = openApp(at('EMP-0004'));
    await heading('EMP-0004');
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    await tab(words.person.tab.permissions);
    await allowDelete();
    await tab(words.person.tab.profile);
    const box = await screen.findByLabelText(words.person.phone);
    await user.clear(box);
    await user.type(box, '0903111999');
    return opened;
  };
  const sent = (api: Awaited<ReturnType<typeof editedBoth>>['api']) => {
    const [id, body] = api.saveEmployee.mock.lastCall!;
    expect(id).toBe(person('EMP-0004').id);
    expect(body.permissions).toEqual({ 'staff.canDelete': true });
    expect(body.extra.phone).toBe('0903111999');
  };

  it('saved from the profile tab, the permission changed on the other tab goes with the number', async () => {
    const { api } = await editedBoth();
    expect(screen.getByTestId('save-bar').textContent).toContain(
      words.settings.dirtyMany.replace('{{count}}', '2'),
    );

    await user.click(screen.getByRole('button', { name: words.person.save }));
    await screen.findByText(words.person.saved);

    sent(api);
  });

  it('saved from the permissions tab, the number changed on the other tab goes with the permission', async () => {
    const { api } = await editedBoth();
    await tab(words.person.tab.permissions);
    expect(screen.getByTestId('save-bar').textContent).toContain(
      words.settings.dirtyMany.replace('{{count}}', '2'),
    );

    await user.click(screen.getByRole('button', { name: words.person.save }));
    await screen.findByText(words.person.saved);

    sent(api);
  });

  it('the undo of the permissions’ bar leaves every change, the profile’s too', async () => {
    const { api } = await editedBoth();
    await tab(words.person.tab.permissions);

    await user.click(screen.getByRole('button', { name: words.settings.undo }));

    expect(screen.queryByTestId('save-bar')).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(api.saveEmployee).not.toHaveBeenCalled();
  });

  it('a save from the permissions tab with a number the profile refuses takes the person to the profile', async () => {
    const { api } = await editedBoth();
    const box = screen.getByLabelText(words.person.phone);
    await user.clear(box);
    await user.type(box, '12');
    await tab(words.person.tab.permissions);

    await user.click(screen.getByRole('button', { name: words.person.save }));

    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: words.person.tab.profile }).getAttribute('aria-selected'),
      ).toBe('true'),
    );
    expect(api.saveEmployee).not.toHaveBeenCalled();
  });
});

describe('a person’s page on a tablet', () => {
  it('the sign-in acts are framed icons named by their words, in one row with the edit and the “…” menu, and they open their dialogs', async () => {
    atWidth('rows');
    openApp(at('EMP-0002'), { signIns: true });
    await heading('EMP-0002');

    for (const name of [words.person.openQr, words.person.openPassword])
      expect(screen.getByRole('button', { name }).textContent).toBe('');
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.person.moreActs })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: words.person.openQr }));
    expect(
      await screen.findByRole('dialog', { name: new RegExp(words.person.qrTitle) }),
    ).toBeTruthy();
  });

  it('both forms of each sign-in act are drawn, and the stylesheet hides one (the words from the PC, the icon below it), so the first paint is the right one', async () => {
    openApp(at('EMP-0002'), { signIns: true });
    await heading('EMP-0002');

    for (const name of [words.person.openQr, words.person.openPassword]) {
      const [withWords, icon] = screen.getAllByRole('button', { name, hidden: true });
      expect(withWords.textContent).toBe(name);
      expect(withWords.className).toContain('mantine-visible-from-lg');
      expect(icon.textContent).toBe('');
      expect(icon.parentElement?.className).toContain('mantine-hidden-from-lg');
    }
  });
});
