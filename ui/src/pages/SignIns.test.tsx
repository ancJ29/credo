import { personOf } from '../../tests/staff';
import { staffConfig } from '@credo/shared';
import { DEMO_MADE_TAG, DEMO_QR_SECRET } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { atWidth, hideByWidthNow } from '../../tests/width';
import { changeCopy, openApp, openFromList, person, type Spied } from '../../tests/open';
import { ApiError, type Api } from '../api';

import { DICTIONARIES } from '../i18n';
import { spokenName } from '../staffNames';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;
/** A word with its placeholders filled as the screen fills them. */
const filled = (text: string, values: Record<string, string>) =>
  Object.entries(values).reduce(
    (made, [name, value]) => made.replaceAll(`{{${name}}}`, value),
    text,
  );
const at = (code: string) => `/staff/${person(code).id}`;
/** The Sign-in tab of the person's page, opened: the email and the passkeys are there. */
const toSignIn = async () =>
  userEvent.click(await screen.findByRole('tab', { name: words.person.tab.signIn }));
const menu = () => within(screen.getAllByRole('navigation', { name: words.nav.menu })[0]);
const NEW = 'New-password-2@';
const OLD = 'Old-password-1!';

/** A company whose root saved the email sign-in off: the setup read says so. */
const emailOff = (spied: Spied, original: Api) =>
  changeCopy(spied, original, (data) => {
    const fields = { ...staffConfig(data.setup).fields, email: false };
    return { ...data, setup: { ...data.setup, fields } };
  });

/** Every person holding an email, as the copy says. */
const withEmail = (data: Parameters<Parameters<typeof changeCopy>[2]>[0]) => ({
  ...data,
  people: data.people.map((held) => ({
    ...held,
    employee: { ...held.employee, email: 'hung@minh-phat.example' },
  })),
});

/** The user's menu, opened by the header's button that names the person (a list may name them too, once it has drawn). */
const openUserMenu = (name: string) =>
  userEvent.click(screen.getAllByRole('button', { name }).find((button) => button.ariaHasPopup)!);

/** The Sign-in tab's email button, named for the act: add where none is held, change where one is. */
const emailButton = new RegExp(`^(${words.person.emailAdd}|${words.person.emailChange})$`);

/** The tab's own button, beside the email's value: from a PC the head holds the same act as a button too. */
const tabEmail = async () =>
  within(await screen.findByRole('tabpanel')).findByRole('button', { name: emailButton });

/** The login email's dialog, opened by the Sign-in tab's button, and the dialog drawn. */
const openEmail = async () => {
  await userEvent.click(await tabEmail());
  return within(await screen.findByRole('dialog'));
};

/** From 768 a person's dangerous acts stand, several together, in the head's "⋯". */
const inMenu = async (name: string) => {
  await userEvent.click(await screen.findByRole('button', { name: words.person.moreActs }));
  return screen.findByRole('menuitem', { name });
};

/** A fault of one box is said under that box, as the box's own description. */
const saidAt = async (label: string, word: string) => {
  const line = await screen.findByText(word);
  const box = screen.getByLabelText(starred(label));
  expect(box.getAttribute('aria-describedby')?.split(' ')).toContain(line.id);
};

// These screens draw both forms of an act (words and icon); the stylesheet hides one, so the test does as well.
beforeEach(hideByWidthNow);

/** A required box's label carries a star: it is found by the word it starts with. */
const starred = (word: string) => new RegExp(`^${word}`);

describe('an email on a person', () => {
  it('C: The root gives a person an email in a dialog and takes it back; the page says it signs in beside the code and that no mail was sent, and the box holds the email held', async () => {
    const { api } = openApp(at('EMP-0002'));
    await toSignIn();
    const give = await openEmail();
    expect(give.queryByRole('button', { name: words.person.emailRemove })).toBeNull();
    await user.type(give.getByLabelText(words.person.emailNew), ' Hung@Minh-Phat.Example ');
    await userEvent.click(give.getByRole('button', { name: words.parts.save }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.setEmail).toHaveBeenCalledWith(person('EMP-0002').id, {
      version: expect.any(String) as string,
      email: ' Hung@Minh-Phat.Example ',
    });
    expect(
      screen.getByText(
        filled(words.person.signInReadyEmail, {
          code: 'EMP-0002',
          email: 'hung@minh-phat.example',
        }),
      ),
    ).toBeTruthy();

    // reopened, the box is filled with the one held, and it can be taken back
    const take = await openEmail();
    expect(take.getByLabelText<HTMLInputElement>(words.person.emailNew).value).toBe(
      'hung@minh-phat.example',
    );
    await userEvent.click(take.getByRole('button', { name: words.person.emailRemove }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const given = await (api.setEmail.mock.results[0].value as ReturnType<Api['setEmail']>);
    expect(api.setEmail).toHaveBeenLastCalledWith(person('EMP-0002').id, {
      // over the version the first made
      version: given.kind === 'set' && given.doc.version,
      email: null,
    });
    expect(screen.queryByText(words.person.signInNotYet)).toBeNull();
    expect(screen.getByText(words.person.emailNone)).toBeTruthy();
    // nothing here is the italic placeholder, not a value
    expect(screen.getByText(words.person.emailNone).style.fontStyle).toBe('italic');
    expect(
      (await openEmail()).queryByRole('button', { name: words.person.emailRemove }),
    ).toBeNull();
  });

  it('C: The page’s own button and the list’s row menu each open the same dialog, for the root where the company keeps the email', async () => {
    const page = openApp(at('EMP-0002'));
    await toSignIn();
    expect((await openEmail()).getByLabelText(words.person.emailNew)).toBeTruthy();
    page.unmount();

    openApp('/staff');
    const lan = (await screen.findAllByText('Trần Văn Hùng')).at(-1)?.closest('tr') as HTMLElement;
    await userEvent.click(within(lan).getByRole('button', { name: words.person.moreActs }));
    await userEvent.click(screen.getByRole('menuitem', { name: words.person.emailAdd }));
    const give = within(await screen.findByRole('dialog'));
    await user.type(give.getByLabelText(words.person.emailNew), 'hung@minh-phat.example');
    await userEvent.click(give.getByRole('button', { name: words.parts.save }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('C: A list row’s email dialog over a newer record says another change came first and takes the newer person its refusal carried, with no read', async () => {
    const { api } = openApp('/staff', {
      override: (spied, original) => {
        spied.setEmail.mockImplementationOnce(async (id) => ({
          kind: 'conflict',
          current: await personOf(original, id),
        }));
      },
    });
    const row = (await screen.findAllByText('Trần Văn Hùng')).at(-1)?.closest('tr') as HTMLElement;
    await userEvent.click(within(row).getByRole('button', { name: words.person.moreActs }));
    await userEvent.click(screen.getByRole('menuitem', { name: words.person.emailAdd }));
    const give = within(await screen.findByRole('dialog'));
    await user.type(give.getByLabelText(words.person.emailNew), 'hung@minh-phat.example');

    await userEvent.click(give.getByRole('button', { name: words.parts.save }));

    expect(await give.findByText(words.person.dialogConflict)).toBeTruthy();
    expect(api.staffCopy).toHaveBeenCalledTimes(1);
  });

  it('C: A company without the email sign-in, and anyone but the root, is offered the email in neither menu', async () => {
    const off = openApp(at('EMP-0002'), { override: emailOff });
    await screen.findByRole('heading', { level: 2, name: 'Trần Văn Hùng' });
    // the head's "⋯" holds the dangerous acts, and no email
    await inMenu(words.person.delete);
    expect(screen.queryByRole('menuitem', { name: words.person.emailAdd })).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.emailAdd })).toBeNull();
    off.unmount();

    openApp('/staff', { as: 'EMP-0001' });
    const row = (await screen.findAllByText('Trần Văn Hùng')).at(-1)?.closest('tr') as HTMLElement;
    await userEvent.click(within(row).getByRole('button', { name: words.person.moreActs }));
    expect(screen.queryByRole('menuitem', { name: words.person.emailAdd })).toBeNull();
  });

  it('C: A person who holds an email is offered to change it, never to add one, in the Sign-in tab, its dialog, the page’s menu and the list’s row menu', async () => {
    const held = (spied: Spied, original: Api) => changeCopy(spied, original, withEmail);
    const page = openApp(at('EMP-0002'), { override: held });
    await toSignIn();
    expect(screen.queryByRole('button', { name: words.person.emailAdd })).toBeNull();
    await userEvent.click(await tabEmail());
    expect(
      within(await screen.findByRole('dialog')).getByText(words.person.emailChange),
    ).toBeTruthy();
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: words.parts.cancel }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // the tab's pencil alone: the head holds no change of an email held
    expect(screen.getAllByRole('button', { name: words.person.emailChange })).toHaveLength(1);
    page.unmount();

    openApp('/staff', { override: held });
    const row = (await screen.findAllByText('Trần Văn Hùng')).at(-1)?.closest('tr') as HTMLElement;
    await userEvent.click(within(row).getByRole('button', { name: words.person.moreActs }));
    expect(screen.getByRole('menuitem', { name: words.person.emailChange })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: words.person.emailAdd })).toBeNull();
  });

  it('C: The tab adds an email that is not there in words, and changes the one held by a pencil beside it', async () => {
    const none = openApp(at('EMP-0002'));
    await toSignIn();
    expect((await tabEmail()).textContent).toBe(words.person.emailAdd);
    none.unmount();

    openApp(at('EMP-0002'), {
      override: (spied, original) => changeCopy(spied, original, withEmail),
    });
    await toSignIn();
    const pencil = await tabEmail();
    expect(pencil.textContent).toBe('');
    // the pencil's line holds it and the value
    expect(pencil.parentElement!.parentElement!.textContent).toBe('hung@minh-phat.example');
  });

  it.each(['wide', 'rows'] as const)(
    'C: The email is added and changed in the Sign-in tab alone: the head holds no act of it, as a button or in its "⋯" (%s)',
    async (width) => {
      atWidth(width);
      const none = openApp(at('EMP-0002'));
      const add = await tabEmail();
      expect(screen.getAllByRole('button', { name: words.person.emailAdd })).toEqual([add]);
      // a tablet's lone invitation is a button of its own; a PC's head draws it too
      expect(screen.getByRole('button', { name: words.invite.act })).toBeTruthy();
      await inMenu(words.person.delete);
      expect(screen.queryByRole('menuitem', { name: words.person.emailAdd })).toBeNull();
      none.unmount();

      openApp(at('EMP-0002'), {
        override: (spied, original) => changeCopy(spied, original, withEmail),
      });
      const pencil = await tabEmail();
      expect(screen.getAllByRole('button', { name: words.person.emailChange })).toEqual([pencil]);
      expect(screen.queryByRole('button', { name: words.person.emailAdd })).toBeNull();
      await inMenu(words.person.delete);
      expect(screen.queryByRole('menuitem', { name: words.person.emailChange })).toBeNull();
      expect(screen.queryByRole('menuitem', { name: words.person.emailAdd })).toBeNull();
    },
  );

  it('C: A person’s page says it signs in with the email only while the company has the email sign-in on', async () => {
    const off = openApp(at('EMP-0002'), {
      override: (spied, original) =>
        changeCopy(spied, original, (data) => {
          const fields = { ...staffConfig(data.setup).fields, email: false };
          return withEmail({ ...data, setup: { ...data.setup, fields } });
        }),
    });
    await toSignIn();
    // no email to show: the tab says the password is set, and the code stands in the head alone
    const tab = within(screen.getByRole('tabpanel'));
    expect(await tab.findByText(words.staff.passwordSet)).toBeTruthy();
    expect(tab.queryByText('EMP-0002')).toBeNull();
    expect(screen.queryByText(words.person.signInNotYet)).toBeNull();
    expect(off.api.staffCopy).toHaveBeenCalled();
    off.unmount();

    openApp(at('EMP-0002'), {
      override: (spied, original) => changeCopy(spied, original, (data) => withEmail(data)),
    });
    await toSignIn();
    expect(
      await screen.findByText(
        filled(words.person.signInReadyEmail, {
          code: 'EMP-0002',
          email: 'hung@minh-phat.example',
        }),
      ),
    ).toBeTruthy();
  });

  it('C: An email that is no address or is taken is said at its field and nothing wrong is sent; a version that moved and a failed save are each said inside the dialog', async () => {
    const { api } = openApp(at('EMP-0002'), {
      override: (spied, original) => {
        spied.setEmail
          .mockResolvedValueOnce({ kind: 'taken' })
          .mockImplementationOnce(async (id) => ({
            kind: 'conflict',
            current: await personOf(original, id),
          }))
          .mockRejectedValueOnce(new ApiError(503));
      },
    });
    await toSignIn();
    const give = await openEmail();
    const field = give.getByLabelText<HTMLInputElement>(words.person.emailNew);
    const save = () => userEvent.click(give.getByRole('button', { name: words.parts.save }));

    await user.type(field, 'not an address');
    await save();
    expect(await give.findByText(words.person.emailInvalid)).toBeTruthy();
    expect(api.setEmail).not.toHaveBeenCalled();

    await userEvent.clear(field);
    await user.type(field, 'lan@minh-phat.example');
    await save();
    expect(await give.findByText(words.person.emailTaken)).toBeTruthy();
    expect(field.value).toBe('lan@minh-phat.example');

    await save();
    expect(await give.findByText(words.person.dialogConflict)).toBeTruthy();
    expect(give.queryByText(words.person.emailTaken)).toBeNull();

    await save();
    expect(await give.findByText(words.person.emailFailed)).toBeTruthy();
    expect(field.value).toBe('lan@minh-phat.example');
  });

  it('C: The root’s person page offers the email and the QR code where the company never set the switches', async () => {
    openApp(at('EMP-0002'));
    await toSignIn();
    expect(await screen.findByText(words.person.emailTitle)).toBeTruthy();
    expect(await tabEmail()).toBeTruthy();
    expect(screen.getByRole('button', { name: words.person.openQr })).toBeTruthy();
  });

  it('C: The email’s button is the root’s alone, only while the company keeps the email, and the QR code does not follow it', async () => {
    openApp(at('EMP-0002'), { override: emailOff });
    await toSignIn();
    await screen.findByRole('heading', { level: 2, name: 'Trần Văn Hùng' });
    expect(screen.queryByText(words.person.emailTitle)).toBeNull();
    expect(screen.queryByRole('button', { name: emailButton })).toBeNull();
    expect(screen.getByRole('button', { name: words.person.openQr })).toBeTruthy();
  });

  it('C: Someone allowed to change people can read the email but not give it, and sees no QR code, and nor does the page of a person who left', async () => {
    openApp(at('EMP-0002'), { as: 'EMP-0001' });
    await toSignIn();
    await screen.findByRole('heading', { level: 2, name: 'Trần Văn Hùng' });
    expect(screen.getByText(words.person.emailTitle)).toBeTruthy();
    expect(screen.queryByRole('button', { name: emailButton })).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.openQr })).toBeNull();
  });

  it('C: A person who left shows neither the email’s button nor the QR code to the root', async () => {
    openApp(at('EMP-0008'));
    await toSignIn();
    await screen.findByRole('heading', { level: 2, name: 'Hoàng Gia Huy' });
    expect(screen.queryByRole('button', { name: emailButton })).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.openQr })).toBeNull();
  });

  it('C: The operator turns the QR sign-in off, where it starts on beside the email, and the person’s page then shows the email alone', async () => {
    // The operator saved before the root's tab read the staff copy, as the same tab's console does.
    openApp('/settings/staff', {
      operator: true,
      override: (_spied, original) =>
        void original.setClientSignInMethods('demo', {
          methods: { code: true, email: true, qr: false, passkey: true },
          version: DEMO_MADE_TAG,
        }),
    });
    await screen.findByRole('heading', {
      level: 2,
      name: words.settings.group.staff.name,
    });

    await userEvent.click(menu().getByRole('link', { name: words.nav.staff }));
    await openFromList('Trần Văn Hùng');
    await toSignIn();
    expect(await tabEmail()).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.openQr })).toBeNull();
  });
});

describe('the walk spec’s email sign-in, replayed on the real router', () => {
  it('The root gives a person an email on the default switches, signs out, and the email typed in the one box signs that person in', async () => {
    const { api, device } = openApp(at('EMP-0002'));
    await toSignIn();
    const give = await openEmail();
    await user.type(give.getByLabelText(words.person.emailNew), 'hung@minh-phat.example');
    await userEvent.click(give.getByRole('button', { name: words.parts.save }));
    await screen.findByText(
      filled(words.person.signInReadyEmail, { code: 'EMP-0002', email: 'hung@minh-phat.example' }),
    );

    await openUserMenu('root');
    await userEvent.click(screen.getByRole('menuitem', { name: words.user.signOut }));
    await user.type(await screen.findByLabelText(words.auth.username), 'hung@minh-phat.example');
    await user.type(screen.getByLabelText(words.auth.password), 'Fake-password-1!');
    expect(screen.getByLabelText<HTMLInputElement>(words.auth.username).value).toBe(
      'hung@minh-phat.example',
    );

    await userEvent.click(screen.getByRole('button', { name: words.auth.submit }));
    await waitFor(() => expect(device.authId()).toBe(`fake.session.${person('EMP-0002').id}`));
    expect(api.signIn).toHaveBeenLastCalledWith('hung@minh-phat.example', 'Fake-password-1!');
    expect(await screen.findByRole('button', { name: 'Trần Văn Hùng' })).toBeTruthy();
  });
});

describe('the walk spec’s passkey scenes, replayed on the real router', () => {
  const HUNG = 'Trần Văn Hùng';

  it('A person opens the add page, adds a passkey, signs out, and the passkey button signs them in as themselves', async () => {
    openApp('/passkey', { as: 'EMP-0002' });
    expect(
      await screen.findByRole('heading', { level: 2, name: words.ownPasskey.title }),
    ).toBeTruthy();
    expect(await screen.findByRole('button', { name: words.ownPasskey.submit })).toBeTruthy();

    await user.type(
      screen.getByLabelText(new RegExp(`^${words.ownPassword.current}`)),
      'Old-password-1!',
    );
    await userEvent.click(screen.getByRole('button', { name: words.ownPasskey.submit }));
    expect((await screen.findByRole('status')).textContent).toContain(words.ownPasskey.added);
    expect(screen.getByText(words.ownPasskey.addedText)).toBeTruthy();

    await openUserMenu(HUNG);
    await userEvent.click(screen.getByRole('menuitem', { name: words.user.signOut }));
    await userEvent.click(await screen.findByRole('button', { name: words.auth.passkey }));
    expect(await screen.findByRole('button', { name: HUNG })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: words.ownPasskey.title })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.auth.passkey })).toBeNull();
  });

  it('The door’s passkey button tells a device that gives none, and a passkey that opens nothing here', async () => {
    const notGiven = openApp('/staff', { out: true, cue: 'passkey:notGiven' });
    await userEvent.click(await screen.findByRole('button', { name: words.auth.passkey }));
    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.notGiven);
    notGiven.unmount();

    openApp('/staff', { out: true, cue: 'passkeySignIn:401' });
    await userEvent.click(await screen.findByRole('button', { name: words.auth.passkey }));
    expect((await screen.findByRole('alert')).textContent).toBe(words.auth.passkeyRefused);
  });
});

describe('the walk spec’s own-passkey and person-passkey scenes, replayed on the real router', () => {
  it('The office’s manager sees her two passkeys, is asked before the PC’s goes, and one row is left with the message', async () => {
    openApp('/passkeys', { as: 'EMP-0001' });
    expect(
      await screen.findByRole('heading', { level: 2, name: words.ownPasskeys.title }),
    ).toBeTruthy();
    expect(await screen.findByRole('cell', { name: 'iPhone · Safari' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'Windows · Chrome' })).toBeTruthy();

    const pcRow = screen
      .getAllByRole('row')
      .find((row) => within(row).queryByText('Windows · Chrome'))!;
    await userEvent.click(within(pcRow).getByRole('button', { name: words.person.moreActs }));
    await userEvent.click(await screen.findByRole('menuitem', { name: words.passkey.remove }));
    expect(screen.getByText(words.ownPasskeys.removeAsk)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.ownPasskeys.removeConfirm }));
    expect((await screen.findByRole('status')).textContent).toBe(words.ownPasskeys.removed);
    expect(screen.queryByRole('cell', { name: 'Windows · Chrome' })).toBeNull();
    // The walk's finder for the table's scroll container, and its reset before office-10's picture.
    const viewport = screen.getByRole('table').closest('.mantine-ScrollArea-viewport');
    expect(viewport).toBeTruthy();
    if (viewport) viewport.scrollLeft = 0;
    expect(viewport?.scrollLeft).toBe(0);
    expect(screen.getByRole('cell', { name: 'iPhone · Safari' })).toBeTruthy();
  });

  it('A person with no passkey is told so, with the way to add one', async () => {
    openApp('/passkeys', { as: 'EMP-0002' });
    expect(await screen.findByText(words.ownPasskeys.none)).toBeTruthy();
    expect(screen.getByRole('link', { name: words.ownPasskey.submit })).toBeTruthy();
  });

  it('The root sees the manager hold two passkeys, is asked, and removes them with the person signed out said by name', async () => {
    openApp(`/staff/${person('EMP-0001').id}`);
    await toSignIn();
    expect(
      (await screen.findByText(words.person.passkeysCount)).parentElement?.textContent,
    ).toContain('2');
    const name = spokenName(person('EMP-0001'));
    await userEvent.click(await inMenu(words.person.passkeysRemoveAll));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: words.person.passkeysConfirm,
      }),
    );
    expect((await screen.findAllByRole('status'))[0]?.textContent).toBe(
      filled(words.person.passkeysRemoved, { name }),
    );
  });
});

/** A company whose root saved the passkey sign-in off: the setup read says so. */
const passkeysOff = (spied: Spied, original: Api) =>
  changeCopy(spied, original, (data) => {
    const fields = { ...staffConfig(data.setup).fields, passkey: false };
    return { ...data, setup: { ...data.setup, fields } };
  });

describe('the passkeys panel on a person’s page', () => {
  const lan = person('EMP-0001');
  const lanSpoken = spokenName(lan);
  const heldWords = words.person.passkeysCount;

  it('shows the root how many passkeys a person holds and why to remove them all, and the removal is one of the head’s dangerous acts, which asks first', async () => {
    const { api } = openApp(at('EMP-0001'));
    await toSignIn();

    expect(
      await screen.findByRole('heading', { level: 3, name: words.person.passkeysTitle }),
    ).toBeTruthy();
    expect(screen.getByText(heldWords).parentElement?.textContent).toContain('2');
    expect(api.personPasskeys).toHaveBeenCalledExactlyOnceWith(lan.id);
    // the sign-in tab keeps the count and its caption; the press is not there
    expect(screen.queryByRole('button', { name: words.person.passkeysRemoveAll })).toBeNull();

    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(await inMenu(words.person.passkeysRemoveAll));
    expect(
      screen.getByRole('dialog', {
        name: new RegExp(words.person.passkeysAsk),
      }),
    ).toBeTruthy();
    expect(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: words.person.passkeysConfirm,
      }),
    ).toBeTruthy();
    expect(api.removePersonPasskeys).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: words.person.passkeysCancel }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await inMenu(words.person.passkeysRemoveAll)).toBeTruthy();
    expect(api.removePersonPasskeys).not.toHaveBeenCalled();
    expect(screen.getByText(heldWords).parentElement?.textContent).toContain('2');
  });

  it('a confirmed removal tells the outcome by the person’s short name and leaves none to remove', async () => {
    const { api } = openApp(at('EMP-0001'));
    await userEvent.click(await inMenu(words.person.passkeysRemoveAll));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: words.person.passkeysConfirm,
      }),
    );

    expect((await screen.findAllByRole('status'))[0]?.textContent).toContain(
      filled(words.person.passkeysRemoved, { name: lanSpoken }),
    );
    expect(api.removePersonPasskeys).toHaveBeenCalledExactlyOnceWith(lan.id);
    await inMenu(words.person.delete);
    expect(screen.queryByRole('menuitem', { name: words.person.passkeysRemoveAll })).toBeNull();
    await toSignIn();
    expect(screen.queryByText(heldWords)).toBeNull();
  });

  it('a failed removal is told and the person’s passkeys stay to remove', async () => {
    openApp(at('EMP-0001'), { cue: 'removePersonPasskeys:503' });
    await userEvent.click(await inMenu(words.person.passkeysRemoveAll));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: words.person.passkeysConfirm,
      }),
    );

    expect((await screen.findByRole('alert')).textContent).toBe(words.person.passkeysFailed);
    await userEvent.click(screen.getByRole('button', { name: words.person.passkeysCancel }));
    expect(await inMenu(words.person.passkeysRemoveAll)).toBeTruthy();
    expect(screen.getByText(heldWords).parentElement?.textContent).toContain('2');
  });

  it('shows no panel where none is held, where passkeys are off, to anyone but the root, or for a person who left', async () => {
    const none = openApp(at('EMP-0002'));
    await toSignIn();
    await screen.findByRole('heading', { level: 2, name: 'Trần Văn Hùng' });
    expect(screen.queryByRole('heading', { name: words.person.passkeysTitle })).toBeNull();
    expect(none.api.personPasskeys).toHaveBeenCalledOnce();
    none.unmount();

    const off = openApp(at('EMP-0001'), { override: passkeysOff });
    await toSignIn();
    await screen.findByRole('heading', { level: 2, name: lan.name });
    expect(screen.queryByRole('heading', { name: words.person.passkeysTitle })).toBeNull();
    expect(off.api.personPasskeys).not.toHaveBeenCalled();
    off.unmount();

    const other = openApp(at('EMP-0001'), { as: 'EMP-0001' });
    await toSignIn();
    await screen.findByRole('heading', { level: 2, name: lan.name });
    expect(screen.queryByRole('heading', { name: words.person.passkeysTitle })).toBeNull();
    expect(other.api.personPasskeys).not.toHaveBeenCalled();
    other.unmount();

    const left = openApp(at('EMP-0008'));
    await toSignIn();
    await screen.findByRole('heading', { level: 2, name: 'Hoàng Gia Huy' });
    expect(screen.queryByRole('heading', { name: words.person.passkeysTitle })).toBeNull();
    expect(left.api.personPasskeys).not.toHaveBeenCalled();
  });

  it('a person’s page that cannot read the count says the page could not load, as for any other read', async () => {
    openApp(at('EMP-0001'), { cue: 'personPasskeys:503' });

    expect(await screen.findByRole('button', { name: words.common.retry })).toBeTruthy();
  });
});

describe('a QR code for a person', () => {
  it('The root opens a QR code from a person’s header: the code is issued at once, with its link and the time left, the link is copied by its button, and a new code asks first while one is live; “Keep this one” keeps it', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = openApp(at('EMP-0004'));
    await user.click(await screen.findByRole('button', { name: words.person.openQr }));

    await screen.findByRole('img', { name: words.person.qrImage });
    expect(screen.getByText(words.person.qrOnce.replace('{{minutes}}', '15'))).toBeTruthy();
    expect(api.issueQr).toHaveBeenCalledExactlyOnceWith(person('EMP-0004').id);

    // the link is copied by its button
    await user.click(
      screen.getByRole('button', { name: new RegExp(`^${words.operator.copyLink}`) }),
    );
    const first = await navigator.clipboard.readText();
    expect(first).toMatch(
      new RegExp(
        `^https?://[^/]+/login\\?client-code=demo&qr=${person('EMP-0004').id}\\.fake-qr-minted-1$`,
      ),
    );

    // a new code asks first: keeping the one shown asks the BFF for nothing
    await user.click(screen.getByRole('button', { name: words.person.qrNewConfirm }));
    expect(screen.getByText(words.person.qrNewAsk)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.person.qrNewCancel }));
    expect(screen.queryByText(words.person.qrNewAsk)).toBeNull();
    expect(api.issueQr).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: words.person.qrNewConfirm }));
    await user.click(screen.getByRole('button', { name: words.person.qrNewConfirm }));
    await waitFor(() => expect(api.issueQr).toHaveBeenCalledTimes(2));
    await user.click(
      await screen.findByRole('button', { name: new RegExp(`^${words.operator.copyLink}`) }),
    );
    expect(await navigator.clipboard.readText()).not.toBe(first);
    expect(screen.queryByText(words.person.qrNewAsk)).toBeNull();
  });

  it('C: A QR code that could not be made says so in the dialog, and “Make a new code” asks again; opened again after its ✕, it asks the service for a new one', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = openApp(at('EMP-0004'), { cue: 'issueQr:503' });
    await user.click(await screen.findByRole('button', { name: words.person.openQr }));

    expect((await screen.findByRole('alert')).textContent).toBe(words.person.qrFailed);
    expect(screen.queryByRole('img', { name: words.person.qrImage })).toBeNull();
    await user.click(screen.getByRole('button', { name: words.person.qrNewConfirm }));
    expect(await screen.findByRole('img', { name: words.person.qrImage })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();

    await user.click(screen.getByRole('button', { name: words.parts.close }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: words.person.openQr }));
    expect(await screen.findByRole('img', { name: words.person.qrImage })).toBeTruthy();
    expect(api.issueQr).toHaveBeenCalledTimes(3);
  });
});

describe('the door’s QR button', () => {
  it('the card offers “Use a QR code” where the company has it on, and it opens the scan page', async () => {
    const { api } = openApp('/', { out: true });
    await userEvent.click(await screen.findByRole('button', { name: words.qrScan.button }));
    expect(await screen.findByRole('heading', { level: 2, name: words.qrScan.title })).toBeTruthy();
    expect(api.signInMethods).toHaveBeenCalled();
  });

  it('the door’s grey line for the owner shows only where the answer says the company signed itself up', async () => {
    const owned = openApp('/', {
      out: true,
      override: (spied) =>
        spied.signInMethods.mockResolvedValue({
          code: true,
          email: false,
          qr: false,
          passkey: false,
          ownerPhone: true,
        }),
    });
    expect(await screen.findByText(words.auth.ownerHint)).toBeTruthy();
    owned.unmount();

    const other = openApp('/', { out: true });
    await screen.findByRole('heading', { level: 2, name: words.auth.title });
    await waitFor(() => expect(other.api.signInMethods).toHaveBeenCalled());
    expect(screen.queryByText(words.auth.ownerHint)).toBeNull();
  });

  it('and none where it is off or the read fails', async () => {
    const off = openApp('/', {
      out: true,
      override: (spied) =>
        spied.signInMethods.mockResolvedValue({
          code: true,
          email: true,
          qr: false,
          passkey: true,
        }),
    });
    await screen.findByRole('heading', { level: 2, name: words.auth.title });
    await waitFor(() => expect(off.api.signInMethods).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: words.qrScan.button })).toBeNull();
    off.unmount();

    const down = openApp('/', {
      out: true,
      override: (spied) => spied.signInMethods.mockRejectedValue(new ApiError(503)),
    });
    await screen.findByRole('heading', { level: 2, name: words.auth.title });
    await waitFor(() => expect(down.api.signInMethods).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: words.qrScan.button })).toBeNull();
  });
});

describe('the door by the operator’s methods', () => {
  const methods = (on: Partial<Record<'code' | 'email' | 'qr' | 'passkey', boolean>>) => ({
    code: false,
    email: false,
    qr: false,
    passkey: false,
    ...on,
  });
  const doorWith = async (on: Parameters<typeof methods>[0]) => {
    const opened = openApp('/', {
      out: true,
      override: (spied) => spied.signInMethods.mockResolvedValue(methods(on)),
    });
    await screen.findByRole('heading', { level: 2, name: words.auth.title });
    await waitFor(() => expect(opened.api.signInMethods).toHaveBeenCalled());
    return opened;
  };

  it('the passkey button is drawn only while passkey is on', async () => {
    const off = await doorWith({ code: true });
    expect(screen.queryByRole('button', { name: words.auth.passkey })).toBeNull();
    off.unmount();

    await doorWith({ code: true, passkey: true });
    expect(await screen.findByRole('button', { name: words.auth.passkey })).toBeTruthy();
  });

  it('the name and password form goes while code + password and email are both off', async () => {
    await doorWith({ passkey: true });
    expect(await screen.findByRole('button', { name: words.auth.passkey })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.auth.submit })).toBeNull();
    expect(screen.queryByText(words.auth.or)).toBeNull();
  });

  it('the form stays while email alone is on', async () => {
    await doorWith({ email: true });
    expect(screen.getByRole('button', { name: words.auth.submit })).toBeTruthy();
  });

  it('on the fake, after the operator turns QR off, the door draws no QR code button', async () => {
    // The operator saves before the door asks, as the same tab's console would.
    openApp('/', {
      out: true,
      operator: true,
      override: (spied, original) =>
        spied.signInMethods.mockImplementation(async () => {
          await original.setClientSignInMethods('demo', {
            methods: { code: true, email: true, qr: false, passkey: true },
            version: DEMO_MADE_TAG,
          });
          return original.signInMethods();
        }),
    });
    await screen.findByRole('button', { name: words.auth.passkey });
    expect(screen.queryByRole('button', { name: words.qrScan.button })).toBeNull();
  });
});

describe('the phone that opens a QR code', () => {
  const link = (secret: string, id = person('EMP-0004').id) =>
    `/login?client-code=demo&qr=${id}.${secret}`;

  it('C: A QR code opened on a phone signs that phone in, on the person’s first page, and the address is cleared of it', async () => {
    const { api, device } = openApp(link(DEMO_QR_SECRET), { out: true });

    expect(await screen.findByRole('heading', { level: 2, name: words.nav.home })).toBeTruthy();
    expect(api.signInQr).toHaveBeenCalledOnce();
    expect(api.signInQr).toHaveBeenCalledWith(person('EMP-0004').id, DEMO_QR_SECRET);
    expect(device.authId()).toBe(`fake.session.${person('EMP-0004').id}`);
    // the name is on the account menu, and on the person's row once the list has come
    expect(screen.getAllByRole('button', { name: 'Phạm Quốc Bảo' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('heading', { name: words.qrSignIn.busyTitle })).toBeNull();
  });

  it('C: While the code is being read the phone says it is signing in', async () => {
    let finish: (() => void) | undefined;
    const { api } = openApp(link(DEMO_QR_SECRET), {
      out: true,
      override: (spied, original) => {
        spied.signInQr.mockImplementationOnce(
          (id, secret) =>
            new Promise((resolve) => {
              finish = () => resolve(original.signInQr(id, secret));
            }),
        );
      },
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.qrSignIn.busyTitle }),
    ).toBeTruthy();
    await waitFor(() => expect(api.signInQr).toHaveBeenCalledOnce());
    finish?.();
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.home })).toBeTruthy();
  });

  it('C: A code used before, or past its 15 minutes, is refused and says to ask for a new one; the password sign-in is one press away', async () => {
    const { device } = openApp(link('used-before-qr-code'), { out: true });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.qrSignIn.refusedTitle }),
    ).toBeTruthy();
    expect(screen.getByText(words.qrSignIn.refusedText)).toBeTruthy();
    expect(device.authId()).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: words.qrSignIn.password }));
    expect(await screen.findByRole('heading', { level: 2, name: words.auth.title })).toBeTruthy();
  });

  it('C: A code opened a second time is refused: the first opening spent it', async () => {
    const first = openApp(link(DEMO_QR_SECRET), { out: true });
    await screen.findByRole('heading', { level: 2, name: words.nav.home });
    first.unmount();

    const second = openApp(link(DEMO_QR_SECRET), {
      out: true,
      override: (spied) => {
        spied.signInQr.mockRejectedValueOnce(new ApiError(401));
      },
    });
    expect(
      await screen.findByRole('heading', { level: 2, name: words.qrSignIn.refusedTitle }),
    ).toBeTruthy();
    second.unmount();
  });

  it('C: A company with the QR sign-in off refuses every code', async () => {
    // the fake's own switch is held in fake.test.tsx; here the refusal is what the phone draws
    openApp(link(DEMO_QR_SECRET), {
      out: true,
      override: (spied) => spied.signInQr.mockRejectedValueOnce(new ApiError(401)),
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.qrSignIn.refusedTitle }),
    ).toBeTruthy();
  });

  it('C: A service that is down is not a refused code: the phone says so, and Try again asks again and signs in', async () => {
    const { api } = openApp(link(DEMO_QR_SECRET), {
      out: true,
      cue: 'signInQr:503',
    });

    expect((await screen.findByRole('alert')).textContent).toBe(words.common.unavailable);
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.home })).toBeTruthy();
    expect(api.signInQr).toHaveBeenCalledTimes(2);
  });

  it('C: A device already signed in takes the person the code names, and an address that names no code is the ordinary sign-in', async () => {
    const { device } = openApp(link(DEMO_QR_SECRET));
    await waitFor(() => expect(device.authId()).toBe(`fake.session.${person('EMP-0004').id}`));
    expect(await screen.findByRole('button', { name: 'Phạm Quốc Bảo' })).toBeTruthy();
  });

  it('C: A link whose code is not one is the ordinary sign-in', async () => {
    const { api } = openApp('/login?client-code=demo&qr=garbage', { out: true });

    expect(await screen.findByRole('heading', { level: 2, name: words.auth.title })).toBeTruthy();
    expect(api.signInQr).not.toHaveBeenCalled();
  });
});

describe('one’s own password', () => {
  const typeAll = async (current: string, next: string, again = next) => {
    await user.type(await screen.findByLabelText(starred(words.ownPassword.current)), current);
    await user.type(screen.getByLabelText(starred(words.ownPassword.new)), next);
    await user.type(screen.getByLabelText(starred(words.ownPassword.again)), again);
  };
  const submit = () =>
    userEvent.click(screen.getByRole('button', { name: words.ownPassword.submit }));

  it('C: A person finds the page in their menu, gives the current password first, and is told the others were signed out', async () => {
    const { api, device } = openApp('/staff', { as: 'EMP-0001' });
    await screen.findByRole('heading', { level: 2, name: words.staff.title });
    await openUserMenu('Nguyễn Thị Lan');
    await userEvent.click(screen.getByRole('menuitem', { name: words.user.password }));

    expect(
      await screen.findByRole('heading', { level: 2, name: words.ownPassword.title }),
    ).toBeTruthy();
    await typeAll(OLD, NEW);
    await submit();

    expect((await screen.findByRole('status')).textContent).toBe(words.ownPassword.changed);
    expect(api.changePassword).toHaveBeenCalledWith(OLD, NEW);
    expect(device.authId()).toBe(`fake.session.${person('EMP-0001').id}`);
    expect(screen.getByLabelText<HTMLInputElement>(starred(words.ownPassword.current)).value).toBe(
      '',
    );
  });

  it('ticks each rule of the new password as it is typed, and says the rules with its box', async () => {
    openApp('/password', { as: 'EMP-0001' });
    const box = await screen.findByLabelText(starred(words.ownPassword.new));
    const rule = (text: string) => screen.getByText(text).closest('li')!.getAttribute('data-met');
    expect(rule(words.person.passwordRules.small)).toBe('false');

    await user.type(box, 'abc');

    expect(rule(words.person.passwordRules.small)).toBe('true');
    expect(rule(words.person.passwordRules.capital)).toBe('false');
    const said = box.getAttribute('aria-describedby')!.split(/ +/);
    expect(said.map((id) => document.getElementById(id)?.textContent)).toContain(
      words.person.passwordHint,
    );
  });

  it('C: Its section keeps the 18 rem head of a sentence and a body held to no width, as before the settings’ column', async () => {
    openApp('/password');
    const current = await screen.findByLabelText(starred(words.ownPassword.current));

    const section = current.closest('section');
    expect(section?.dataset.split).toBe('true');
    expect(section?.dataset.wide).toBe('true');
  });

  it('C: The root changes their own password too, and takes the session that replaces theirs', async () => {
    const { device } = openApp('/password', {
      override: (spied, original) => {
        spied.changePassword.mockImplementationOnce(async (current, next) => {
          const done = await original.changePassword(current, next);
          return done.kind === 'changed'
            ? { kind: 'changed', session: { ...done.session, authId: 'd.fresh' } }
            : done;
        });
      },
    });
    await typeAll(OLD, NEW);
    await submit();

    expect(await screen.findByText(words.ownPassword.changed)).toBeTruthy();
    expect(device.authId()).toBe('d.fresh');
  });

  it('C: Someone allowed nothing still changes their own password', async () => {
    openApp('/staff', { as: 'EMP-0005', noDrivers: true });
    await screen.findByRole('heading', { level: 2, name: words.nothing.title });
    await openUserMenu('Võ Thanh Tùng');
    await userEvent.click(screen.getByRole('menuitem', { name: words.user.password }));

    expect(
      await screen.findByRole('heading', { level: 2, name: words.ownPassword.title }),
    ).toBeTruthy();
    await typeAll(OLD, NEW);
    await submit();
    expect(await screen.findByText(words.ownPassword.changed)).toBeTruthy();
  });

  it('C: A current password that is wrong is said, nothing is changed, and what was typed stays', async () => {
    const { device } = openApp('/password', { as: 'EMP-0001', cue: 'changePassword:403' });
    await typeAll('Wrong-password-1!', NEW);
    await submit();

    await saidAt(words.ownPassword.current, words.ownPassword.wrong);
    expect(screen.getByLabelText<HTMLInputElement>(starred(words.ownPassword.current)).value).toBe(
      'Wrong-password-1!',
    );
    expect(screen.getByLabelText<HTMLInputElement>(starred(words.ownPassword.new)).value).toBe(NEW);
    expect(device.authId()).toBe(`fake.session.${person('EMP-0001').id}`);
  });

  it('A second press while the first is out sends no second change', async () => {
    const { api } = openApp('/password', {
      as: 'EMP-0001',
      override: (spied) => {
        spied.changePassword.mockImplementation(() => new Promise(() => {}));
      },
    });
    await typeAll(OLD, NEW);
    await submit();
    await submit();
    await user.type(screen.getByLabelText(starred(words.ownPassword.again)), '{Enter}');

    expect(api.changePassword).toHaveBeenCalledOnce();
  });

  it('A wait on the current password is drawn in the same words, and what was typed stays', async () => {
    openApp('/password', {
      as: 'EMP-0001',
      override: (api) => {
        api.changePassword.mockResolvedValue({ kind: 'wait', seconds: 30 });
      },
    });
    await typeAll('Wrong-password-1!', NEW);
    await submit();

    expect((await screen.findByRole('alert')).textContent).toBe(
      filled(words.wait.seconds, { count: '30' }),
    );
    expect(screen.getByLabelText<HTMLInputElement>(starred(words.ownPassword.current)).value).toBe(
      'Wrong-password-1!',
    );
  });

  it('C: A new password off the rule, two that differ and no current password are said before anything is sent', async () => {
    const { api } = openApp('/password', { as: 'EMP-0001' });
    await typeAll(OLD, 'weak');
    await submit();
    await saidAt(words.ownPassword.new, words.ownPassword.invalid);

    await userEvent.clear(screen.getByLabelText(starred(words.ownPassword.new)));
    await user.type(screen.getByLabelText(starred(words.ownPassword.new)), NEW);
    await submit();
    await saidAt(words.ownPassword.again, words.ownPassword.mismatch);

    await userEvent.clear(screen.getByLabelText(starred(words.ownPassword.again)));
    await user.type(screen.getByLabelText(starred(words.ownPassword.again)), NEW);
    await userEvent.clear(screen.getByLabelText(starred(words.ownPassword.current)));
    await submit();
    await saidAt(words.ownPassword.current, words.ownPassword.currentEmpty);
    expect(api.changePassword).not.toHaveBeenCalled();
  });

  it('C: A failed change says so and keeps what was typed, and a refused session signs the person out', async () => {
    const { device } = openApp('/password', {
      as: 'EMP-0001',
      override: (spied) => {
        spied.changePassword
          .mockRejectedValueOnce(new ApiError(503))
          .mockRejectedValueOnce(new ApiError(401));
      },
    });
    await typeAll(OLD, NEW);
    await submit();
    expect((await screen.findByRole('alert')).textContent).toBe(words.ownPassword.failed);
    expect(screen.getByLabelText<HTMLInputElement>(starred(words.ownPassword.new)).value).toBe(NEW);

    await submit();
    expect(await screen.findByRole('heading', { level: 2, name: words.auth.title })).toBeTruthy();
    expect(device.authId()).toBeNull();
  });
});
