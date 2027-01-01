import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { openApp, person } from '../../../tests/open';
import { type Api } from '../../api';
import { PasskeyNotGiven } from '../../passkeys';
import { DICTIONARIES } from '../../i18n';
import { type Spied } from '../../../tests/open';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const submit = () => screen.getByRole('button', { name: words.ownPasskey.submit });
const press = () => user.click(submit());
const opened = () => screen.findByRole('button', { name: words.ownPasskey.submit });
const box = () =>
  screen.getByLabelText<HTMLInputElement>(new RegExp(`^${words.ownPassword.current}`));
/** The page open and the current password typed, as who holds one does before the press. */
async function typed(password = 'Old-password-1!') {
  await opened();
  await user.type(box(), password);
}
/** The person as one who holds no password. */
const noPassword = (spied: Spied) => {
  spied.ownPassword.mockResolvedValue({ held: false, setAt: null });
};

afterEach(() => vi.restoreAllMocks());

// These screens draw both forms of an act (words and icon); the stylesheet hides one, so the test does as well.
beforeEach(hideByWidthNow);

describe('the add-a-passkey page', () => {
  it('asks the current password and nothing of the device as it opens; Enter adds the passkey with it and says how to use it', async () => {
    const { api, passkeys } = openApp('/passkey', { as: person('EMP-0002').code });
    const register = vi.spyOn(passkeys, 'register');

    expect(
      await screen.findByRole('heading', { level: 2, name: words.ownPasskey.title }),
    ).toBeTruthy();
    await typed();
    expect(api.ownPasskeyOptions).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();

    await user.type(box(), '{Enter}');

    expect(await screen.findByText(words.ownPasskey.added)).toBeTruthy();
    expect(screen.getByText(words.ownPasskey.addedText)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.ownPasskey.submit })).toBeNull();
    expect(screen.queryByLabelText(new RegExp(`^${words.ownPassword.current}`))).toBeNull();
    expect(api.ownPasskeyOptions).toHaveBeenCalledExactlyOnceWith('Old-password-1!');
    const sent = api.ownPasskeyAdd.mock.calls[0]?.[0];
    expect(sent?.token).toBe('fake.token');
    expect(sent?.response.id).toBeTruthy();
  });

  it('A press with nothing typed says so under the box and calls nothing', async () => {
    const { api } = openApp('/passkey');
    await opened();
    await press();

    expect(await screen.findByText(words.ownPassword.currentEmpty)).toBeTruthy();
    expect(api.ownPasskeyOptions).not.toHaveBeenCalled();
  });

  it('A person is told under the box whom to ask for a password, a refusal beside it', async () => {
    openApp('/passkey', { as: person('EMP-0002').code });
    await opened();
    await press();

    expect(await screen.findByText(words.ownPassword.currentEmpty)).toBeTruthy();
    expect(screen.getByText(words.ownPasskey.forgot)).toBeTruthy();
  });

  it('The company’s owner, who has no one above to ask, is not told so', async () => {
    openApp('/passkey');
    await opened();

    expect(box()).toBeTruthy();
    expect(screen.queryByText(words.ownPasskey.forgot)).toBeNull();
  });

  it('SECURITY: a wrong password is said under the box, what was typed kept, and the device is never asked; typing takes the words away', async () => {
    const { api, passkeys } = openApp('/passkey', { cue: 'ownPasskeyOptions:403' });
    const register = vi.spyOn(passkeys, 'register');
    await typed('not it');
    await press();

    expect(await screen.findByText(words.ownPassword.wrong)).toBeTruthy();
    expect(box().value).toBe('not it');
    expect(register).not.toHaveBeenCalled();
    expect(api.ownPasskeyAdd).not.toHaveBeenCalled();

    await user.type(box(), '!');
    expect(screen.queryByText(words.ownPassword.wrong)).toBeNull();
  });

  it('SECURITY: too many wrong tries are told with the wait, and the device is never asked', async () => {
    const { passkeys } = openApp('/passkey', {
      override: (spied: Spied) => {
        spied.ownPasskeyOptions.mockResolvedValue({ kind: 'wait', seconds: 45 });
      },
    });
    const register = vi.spyOn(passkeys, 'register');
    await typed();
    await press();

    expect(await screen.findByText(words.wait.seconds.replace('{{count}}', '45'))).toBeTruthy();
    expect(register).not.toHaveBeenCalled();
  });

  it('A passkey not given says so, the box emptied; the next press goes to the device on the options held, the password not asked again', async () => {
    const { api } = openApp('/passkey', { cue: 'passkey:notGiven' });
    await typed();
    await press();

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.notGiven);
    expect(box().value).toBe('');
    expect(api.ownPasskeyAdd).not.toHaveBeenCalled();
    await press();

    expect(await screen.findByText(words.ownPasskey.added)).toBeTruthy();
    expect(api.ownPasskeyOptions).toHaveBeenCalledOnce();
  });

  it('SECURITY: a password typed again after a passkey not given leaves the box at the next press, though the device gives none again', async () => {
    const { api, passkeys } = openApp('/passkey');
    const register = vi.spyOn(passkeys, 'register').mockRejectedValue(new PasskeyNotGiven());
    await typed();
    await press();
    await screen.findByRole('alert');

    await user.type(box(), 'Old-password-1!');
    await press();

    await vi.waitFor(() => expect(register).toHaveBeenCalledTimes(2));
    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.notGiven);
    expect(box().value).toBe('');
    expect(api.ownPasskeyOptions).toHaveBeenCalledOnce();
  });

  it('A second press while the first is out asks the device once', async () => {
    const { api } = openApp('/passkey', {
      override: (spied: Spied) => {
        spied.ownPasskeyAdd.mockImplementation(() => new Promise(() => {}));
      },
    });
    await typed();
    await press();
    await press();
    await user.type(box(), '{Enter}');

    expect(api.ownPasskeyAdd).toHaveBeenCalledOnce();
  });

  it('A device that already holds one of the person’s passkeys says so, and adds nothing', async () => {
    const { api, passkeys } = openApp('/passkey', {
      override: (spied: Spied, original: Api) => {
        spied.ownPasskeyOptions.mockImplementation(async (current) => {
          const result = await original.ownPasskeyOptions(current);
          if (result.kind !== 'options') return result;
          const { options } = result.reply;
          return {
            ...result,
            reply: {
              ...result.reply,
              options: { ...options, excludeCredentials: [{ id: 'held' }] },
            },
          };
        });
      },
    });
    passkeys.hold('held');
    await typed();
    await press();

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.alreadyHere);
    expect(api.ownPasskeyAdd).not.toHaveBeenCalled();
  });

  it('An add the service fails says it was not added, and the next press asks the password again for fresh options, the first being sent', async () => {
    const { api } = openApp('/passkey', { cue: 'ownPasskeyAdd:503' });
    await typed();
    await press();

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.addFailed);
    await press();
    expect(await screen.findByText(words.ownPassword.currentEmpty)).toBeTruthy();
    expect(api.ownPasskeyOptions).toHaveBeenCalledOnce();

    await user.type(box(), 'Old-password-1!');
    await press();

    expect(await screen.findByText(words.ownPasskey.added)).toBeTruthy();
    expect(api.ownPasskeyOptions).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Who holds no password sees no box, and one press adds the passkey, nothing sent with the ask', async () => {
    const { api } = openApp('/passkey', { as: person('EMP-0007').code, override: noPassword });
    await opened();
    expect(screen.queryByLabelText(new RegExp(`^${words.ownPassword.current}`))).toBeNull();
    await press();

    expect(await screen.findByText(words.ownPasskey.added)).toBeTruthy();
    expect(api.ownPasskeyOptions).toHaveBeenCalledExactlyOnceWith(undefined);
  });

  it.each(['ownPasskeyOptions:403', 'ownPasskeyAdd:403'])(
    'Who holds no password and signed in too long ago is told to sign in again, and stays signed in (%s)',
    async (cue) => {
      openApp('/passkey', { cue, as: person('EMP-0007').code, override: noPassword });
      await opened();
      await press();

      expect((await screen.findByRole('alert')).textContent).toBe(words.ownPasskey.tooOld);
      expect(submit()).toBeTruthy();
    },
  );

  it('Past four minutes the options held are no use: nothing is sent and the box asks, and the password typed asks new ones', async () => {
    const { api, passkeys } = openApp('/passkey', { cue: 'passkey:notGiven' });
    const register = vi.spyOn(passkeys, 'register');
    await typed();
    await press();
    await screen.findByRole('alert');
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 5 * 60_000);
    await press();

    expect(await screen.findByText(words.ownPassword.currentEmpty)).toBeTruthy();
    expect(register).toHaveBeenCalledOnce();
    expect(api.ownPasskeyOptions).toHaveBeenCalledOnce();

    await user.type(box(), 'Old-password-1!');
    await press();

    expect(await screen.findByText(words.ownPasskey.added)).toBeTruthy();
    expect(api.ownPasskeyOptions).toHaveBeenCalledTimes(2);
  });

  it('Where passkeys are off the page’s own list is a 404: the page says so, as a company’s choice and not a failure to load, with no button to add', async () => {
    openApp('/passkey', { cue: 'ownPasskeys:404' });

    expect((await screen.findByRole('alert')).textContent).toBe(words.ownPasskey.off);
    expect(screen.queryByRole('button', { name: words.ownPasskey.submit })).toBeNull();
  });

  it.each(['ownPasskeys:503', 'ownPassword:503'])(
    'A read that fails as the page opens says so and offers a retry, which reads again (%s)',
    async (cue) => {
      openApp('/passkey', { cue });

      await user.click(await screen.findByRole('button', { name: words.common.retry }));

      expect(await opened()).toBeTruthy();
    },
  );

  it('A session the service no longer knows signs the person out', async () => {
    openApp('/passkey', { cue: 'ownPasskeyAdd:401' });
    await typed();
    await press();

    expect(await screen.findByLabelText(new RegExp(words.auth.username))).toBeTruthy();
  });

  it('More lists the profile for a person, and the profile’s Passkeys act opens the list', async () => {
    atWidth('phone');
    openApp('/more', { as: person('EMP-0002').code });

    const link = await screen.findByRole('link', { name: words.user.profile });
    expect(link.getAttribute('href')).toBe('/me');
    await user.click(link);
    await user.click(await screen.findByRole('button', { name: words.user.passkey }));

    expect(
      await screen.findByRole('heading', { level: 2, name: words.ownPasskeys.title }),
    ).toBeTruthy();
  });

  it('from 768 has “Cancel” before the act and the way back after the add; a phone draws the act alone, its way back over the page', async () => {
    atWidth('phone');
    const phone = openApp('/passkey', { as: person('EMP-0002').code });
    await typed();
    const ways = () => screen.getAllByRole('link', { name: words.ownPasskeys.title });
    expect(screen.queryByRole('link', { name: words.parts.cancel })).toBeNull();
    expect(ways()).toHaveLength(1);
    await press();
    await screen.findByText(words.ownPasskey.added);
    expect(ways()).toHaveLength(1);
    phone.unmount();

    atWidth('wide');
    openApp('/passkey', { as: person('EMP-0002').code });
    await typed();
    const cancel = screen.getByRole('link', { name: words.parts.cancel });
    expect(cancel.getAttribute('href')).toBe('/passkeys');
    expect(
      cancel.compareDocumentPosition(submit()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await press();
    await screen.findByText(words.ownPasskey.added);
    const back = screen.getByRole('link', { name: words.ownPasskeys.title });
    expect(back.getAttribute('href')).toBe('/passkeys');
    await user.click(back);

    expect(
      await screen.findByRole('heading', { level: 2, name: words.ownPasskeys.title }),
    ).toBeTruthy();
    expect((await screen.findAllByRole('row')).length).toBe(2);
  });
});
