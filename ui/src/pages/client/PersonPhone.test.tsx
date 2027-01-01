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

describe('a person’s folded personal section', () => {
  it('names the filled fields in its grey line and no value, and says nothing is kept where none is filled', async () => {
    atWidth('phone');
    const filled = openApp(at('EMP-0003'));
    await heading('EMP-0003');
    const line = (await section(words.fields.personalCard)).textContent;
    for (const name of [words.fields.idCard, words.fields.birthDate, words.fields.startDate])
      expect(line).toContain(name);
    expect(line).not.toContain(words.fields.address);
    expect(line).not.toContain('000100000003');
    filled.unmount();

    openApp(at('EMP-0004'));
    await heading('EMP-0004');
    expect((await section(words.fields.personalCard)).textContent).toBe(
      `${words.fields.personalCard}${words.person.nothingYet}`,
    );
  });

  it('asks the birth date before the start date in its edit', async () => {
    atWidth('phone');
    openApp(at('EMP-0003'));
    await heading('EMP-0003');
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    await user.click(
      within(await section(words.fields.personalCard)).getByRole('button'),
    );

    const birth = await screen.findByLabelText(words.fields.birthDate);
    const start = screen.getByLabelText(words.fields.startDate);
    expect(birth.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('a person’s page on a phone', () => {
  it('the root, QR sign-in on, number on file: the sign-in acts in one row, with no call among them, and the edit as the title row’s pencil; no “…” menu', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));

    expect(await acts('EMP-0002')).toEqual([
      words.invite.act,
      words.person.openQr,
      words.staff.password,
    ]);
    expect(screen.queryByRole('link', { name: words.staff.call })).toBeNull();
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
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
    openApp(at('EMP-0002'));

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

    // the title and its edit share one head row, so the line under them is the row's sibling: read the block that holds both
    const line = title.parentElement!.parentElement!.parentElement!.textContent ?? '';
    expect(line).toContain(person('EMP-0002').code);
    expect(line).not.toContain('0903 111 002');
  });

  it('the folded contact row carries the call as the number’s own link, a tel link named by the number, outside its press', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');

    const call = await screen.findByRole('link', {
      name: words.phone.call.replace('{{phone}}', '0903-111-002'),
    });
    expect(call.getAttribute('href')).toBe('tel:0903111002');
    const press = within(await section(words.person.contacts)).getByRole('button');
    expect(press.contains(call)).toBe(false);
    expect(press.textContent).toContain('0903-111-002');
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

  it('a person with two numbers has the grey line only while the row is closed, as every row', async () => {
    atWidth('phone');
    openApp(at('EMP-0004'));
    await heading('EMP-0004');

    const press = await unfold(words.person.contacts);
    expect(press.getAttribute('aria-describedby')).toBeNull();
    const contacts = within((await section(words.person.contacts)).closest('section')!);
    expect(contacts.getAllByText('0903-111-004')).toHaveLength(1);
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

    expect(await acts('EMP-0002')).toEqual([words.staff.password]);
    expect(screen.queryByRole('button', { name: words.invite.act })).toBeNull();
  });

  it('with no number on file there is no call', async () => {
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

  it('someone with the right to edit staff, not the root, has the edit and no acts row', async () => {
    atWidth('phone');
    openApp(at('EMP-0006'), { as: 'EMP-0001' });

    expect(await acts('EMP-0006')).toEqual([]);
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
  });

  it('someone who may only view staff has no acts row', async () => {
    atWidth('phone');
    openApp(at('EMP-0006'), { as: 'EMP-0004' });

    expect(await acts('EMP-0006')).toEqual([]);
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
  });

  it('a locked person, seen by whoever may unlock, has the unlock and no edit', async () => {
    atWidth('phone');
    openApp(at('EMP-0008'));

    expect(await acts('EMP-0008')).toEqual([words.person.switchOn]);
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

  it('while editing, the code is a box after the name, as the name is, for the root', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');
    await user.click(screen.getByRole('button', { name: words.person.edit }));

    const box = await screen.findByLabelText<HTMLInputElement>(new RegExp(words.person.code));
    expect(box.value).toBe('EMP-0002');
    expect(screen.queryByText(words.person.codeSignIn)).toBeNull();
    await user.type(box, '9');
    expect(await screen.findByText(words.person.codeSignIn)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.person.stopEdit }));
  });

  it('while editing, whoever may edit a person has the code’s box, not only the root', async () => {
    atWidth('phone');
    openApp(at('EMP-0006'), { as: 'EMP-0001' });
    await heading('EMP-0006');
    await user.click(screen.getByRole('button', { name: words.person.edit }));

    await screen.findByLabelText(new RegExp(words.person.name));
    expect(screen.getByLabelText(new RegExp(words.person.code))).toBeTruthy();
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
    await user.click(screen.getByRole('button', { name: words.settings.save }));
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
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);
    expect(open(words.person.contacts)).toBe('true');

    await user.click(await screen.findByRole('tab', { name: words.person.tab.signIn }));
    await user.click(await screen.findByRole('tab', { name: words.person.tab.profile }));

    expect(open(words.person.contacts)).toBe('false');
  });

  it('the sign-in tab leaves the code to the head, with no act to change it', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');
    await user.click(screen.getByRole('tab', { name: words.person.tab.signIn }));

    const tab = within(await screen.findByRole('tabpanel'));
    expect(tab.queryByText(words.person.code)).toBeNull();
    expect(screen.queryAllByRole('button', { name: /^Đổi mã/ })).toEqual([]);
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

  it('at 768 and up the header keeps its acts, the email’s add stands in the Sign-in tab alone, and no basic card is drawn', async () => {
    openApp(at('EMP-0002'));
    await heading('EMP-0002');

    expect(screen.getByRole('button', { name: words.person.openPassword })).toBeTruthy();
    const add = within(screen.getByRole('tabpanel')).getByRole('button', {
      name: words.person.emailAdd,
    });
    expect(screen.getAllByRole('button', { name: words.person.emailAdd })).toEqual([add]);
    expect(basic()).toBeNull();
  });

  it('at a tablet the invitation is a button of its own, its dialog opening from it; while edited "Cancel" stands alone where "Edit" stood', async () => {
    atWidth('rows');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');

    expect(screen.getByRole('button', { name: words.person.openQr })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.person.moreActs }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.person.switchOff,
      words.person.delete,
    ]);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menuitem')).toBeNull());
    await user.click(screen.getByRole('button', { name: words.invite.act }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: words.person.edit }));
    expect(screen.getByRole('button', { name: words.person.stopEdit })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.openQr })).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
  });

  it('the head is one title row, the pencil alone, over the person, the way back being the dock’s; the chip only for a locked person', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');

    // no title row holds a way back: the dock's is the page's one
    expect(document.querySelector('[data-title-row]')).toBeNull();
    const dock = within(screen.getByTestId('record-dock'));
    expect(dock.getByRole('button', { name: words.dock.back })).toBeTruthy();
    expect(dock.getByRole('link', { name: words.nav.staff }).getAttribute('href')).toBe('/staff');
    expect(dock.getByRole('link', { name: words.nav.home }).getAttribute('href')).toBe('/home');
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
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
    // Editing, the sections stay folded, the empty ones still saying so; a press opens the one to change.
    expect((await section(words.person.contacts)).textContent).toContain(words.person.nothingYet);
    expect(screen.queryByRole('textbox', { name: words.person.phone })).toBeNull();
    await unfold(words.person.contacts);
    expect(await screen.findByLabelText(words.person.phone)).toBeTruthy();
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
  it('reads every feature as a closed fold; behind Edit every right is a tick in its feature’s box', async () => {
    atWidth('phone');
    openApp(at('EMP-0004'));
    await heading('EMP-0004');
    await user.click(await screen.findByRole('tab', { name: words.person.tab.permissions }));

    for (const area of Object.values(words.permissions.area)) {
      const head = await screen.findByRole('button', { name: area });
      expect(head.getAttribute('aria-expanded')).toBe('false');
    }
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.queryAllByRole('radiogroup')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: words.person.edit }));
    // Editing, the areas stay folds: a press opens the one to change, and its ticks can be pressed.
    for (const area of Object.values(words.permissions.area)) {
      const head = await screen.findByRole('button', { name: area });
      expect(head.getAttribute('aria-expanded')).toBe('false');
    }
    await user.click(screen.getByRole('button', { name: words.permissions.area.staff }));
    const ticks = await screen.findAllByRole<HTMLInputElement>('checkbox');
    expect(ticks.length).toBeGreaterThan(0);
    expect(ticks.every((one) => !one.disabled)).toBe(true);
  });
});

describe('a person edited on a phone keeps the sections folded', () => {
  const edit = async () => {
    atWidth('phone');
    openApp(at('EMP-0004'));
    await heading('EMP-0004');
    await user.click(screen.getByRole('button', { name: words.person.edit }));
  };
  const isOpen = (title: string) =>
    screen.getByRole('button', { name: title }).getAttribute('aria-expanded') === 'true';
  /** Opens a section, clears a box in it, closes the section and presses save. */
  const refuse = async (title: string, box: string | RegExp, text: string) => {
    await user.click(screen.getByRole('button', { name: title }));
    const field = await screen.findByRole('textbox', { name: box });
    await user.clear(field);
    if (text !== '') await user.type(field, text);
    await user.click(screen.getByRole('button', { name: title }));
    expect(isOpen(title)).toBe(false);
    await user.click(screen.getByRole('button', { name: words.settings.save }));
  };

  it('a press opens the section to change and no other', async () => {
    await edit();

    await user.click(screen.getByRole('button', { name: words.person.contacts }));

    expect(isOpen(words.person.contacts)).toBe(true);
    expect(isOpen(words.person.note)).toBe(false);
    expect(isOpen(words.person.basic)).toBe(false);
  });

  it('a phone that does not fit opens the contacts, and no other section', async () => {
    await edit();

    await refuse(words.person.contacts, words.person.phone, '12');

    expect(isOpen(words.person.contacts)).toBe(true);
    expect(isOpen(words.person.note)).toBe(false);
  });

  it('a name left empty opens the basic section', async () => {
    await edit();

    await refuse(words.person.basic, new RegExp(`^${words.person.name}`), '');

    expect(isOpen(words.person.basic)).toBe(true);
    expect(isOpen(words.person.contacts)).toBe(false);
  });

  it('a save that meets a newer person opens the section whose box they moved, under which it says so', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'), { cue: 'saveEmployee:409' });
    await heading('EMP-0002');
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    await user.click(screen.getByRole('button', { name: words.person.basic }));
    const name = await screen.findByRole('textbox', { name: new RegExp(`^${words.person.name}`) });
    await user.type(name, ' x');
    await user.click(screen.getByRole('button', { name: words.person.basic }));
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    await screen.findByRole('alert');

    expect(isOpen(words.person.contacts)).toBe(true);
    expect(isOpen(words.person.note)).toBe(false);
    expect(screen.getByText(words.person.latest.replace('{{value}}', '0903-111-999'))).toBeTruthy();
  });

  it('a code that does not fit opens the basic section', async () => {
    await edit();

    await refuse(words.person.basic, words.person.code, '');

    expect(isOpen(words.person.basic)).toBe(true);
    expect(isOpen(words.person.contacts)).toBe(false);
  });
});

describe('one edit of a person on a phone, both tabs', () => {
  const tab = async (name: string) => user.click(await screen.findByRole('tab', { name }));
  const allowDelete = async () => {
    await user.click(await screen.findByRole('button', { name: words.permissions.area.staff }));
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
    await unfold(words.person.contacts);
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
    // the rights are one set: the bar gives no number
    expect(screen.getByTestId('save-bar').textContent).toContain(words.settings.dirtyAny);

    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);

    sent(api);
  });

  it('saved from the permissions tab, the number changed on the other tab goes with the permission', async () => {
    const { api } = await editedBoth();
    await tab(words.person.tab.permissions);
    // the rights are one set: the bar gives no number
    expect(screen.getByTestId('save-bar').textContent).toContain(words.settings.dirtyAny);

    await user.click(screen.getByRole('button', { name: words.settings.save }));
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

    await user.click(screen.getByRole('button', { name: words.settings.save }));

    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: words.person.tab.profile }).getAttribute('aria-selected'),
      ).toBe('true'),
    );
    expect(api.saveEmployee).not.toHaveBeenCalled();
  });
});

describe('a person’s page on a tablet', () => {
  it('the sign-in acts say their words, in one row with the edit and the “…” menu, and they open their dialogs', async () => {
    atWidth('rows');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');

    for (const name of [words.person.openQr, words.person.openPassword])
      expect(screen.getByRole('button', { name }).textContent).toBe(name);
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.person.moreActs })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: words.person.openQr }));
    expect(
      await screen.findByRole('dialog', { name: new RegExp(words.person.qrTitle) }),
    ).toBeTruthy();
  });
});
