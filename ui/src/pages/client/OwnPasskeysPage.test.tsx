import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEMO_PERSON_PASSKEYS } from '@credo/shared/demo';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hideByWidthNow } from '../../../tests/width';
import { openApp, person } from '../../../tests/open';
import { dayOf } from '../../day';
import { DICTIONARIES } from '../../i18n';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;
const lan = person('EMP-0001').code;
const [iphone, pc] = DEMO_PERSON_PASSKEYS;
const rows = () => screen.getAllByRole('row').slice(1);
/** Presses an act in the menu of the key that reads as `name`. */
async function actOf(name: string, act: string) {
  const row = rows().find((one) => within(one).queryByText(name))!;
  await userEvent.click(within(row).getByRole('button', { name: words.person.moreActs }));
  await userEvent.click(await screen.findByRole('menuitem', { name: act }));
}
const removeOf = (name: string) => actOf(name, words.passkey.remove);
const renameOf = (name: string) => actOf(name, words.passkey.rename);

afterEach(() => vi.restoreAllMocks());

// These screens draw both forms of an act (words and icon); the stylesheet hides one, so the test does as well.
beforeEach(hideByWidthNow);

describe('14: the passkey list', () => {
  it('draws each passkey of the person with its name, day added and day last used or never, and a menu of Rename and Remove', async () => {
    const { api } = openApp('/passkeys', { as: lan });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.ownPasskeys.title }),
    ).toBeTruthy();
    expect(await screen.findByText(words.ownPasskeys.text)).toBeTruthy();
    expect(api.ownPasskeys).toHaveBeenCalledOnce();
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      words.passkey.colKey,
      words.passkey.colAdded,
      words.passkey.colLastUsed,
      words.staff.colActs,
    ]);
    expect(rows().map((row) => row.textContent)).toEqual([
      `${iphone.name}${dayOf(iphone.addedAt, 'en')}${dayOf(iphone.lastUsedAt, 'en')}`,
      `${pc.name}${dayOf(pc.addedAt, 'en')}${words.passkey.never}`,
    ]);
    expect(screen.queryByText(words.ownPasskeys.removeAsk)).toBeNull();
    await removeOf(pc.name);
    expect(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: words.ownPasskeys.removeConfirm,
      }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: words.ownPasskey.submit }).getAttribute('href')).toBe(
      '/passkey',
    );
  });

  it('reads a passkey with no name by the day it was added, and marks the one in use', async () => {
    openApp('/passkeys', {
      as: lan,
      override: (spied) => {
        spied.ownPasskeys.mockResolvedValue([
          { id: 'old', name: null, addedAt: iphone.addedAt, lastUsedAt: null, current: true },
          { id: 'new', name: 'Mine', addedAt: pc.addedAt, lastUsedAt: null, current: false },
        ]);
      },
    });

    const first = (await screen.findAllByRole('row'))[1];
    expect(first?.textContent).toContain(words.passkey.keyOf);
    expect(within(first).getByText(words.passkey.inUse)).toBeTruthy();
    expect(screen.getAllByText(words.passkey.inUse)).toHaveLength(1);
  });

  it('a person with none sees the line and the way to add, and no table', async () => {
    openApp('/passkeys', { as: person('EMP-0002').code });

    expect(await screen.findByText(words.ownPasskeys.none)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('link', { name: words.ownPasskey.submit }).getAttribute('href')).toBe(
      '/passkey',
    );
  });

  it('a list that cannot be read says so and offers a retry, which reads it again', async () => {
    const { api } = openApp('/passkeys', { as: lan, cue: 'ownPasskeys:503' });

    await userEvent.click(await screen.findByRole('button', { name: words.common.retry }));

    expect(await screen.findByRole('table')).toBeTruthy();
    expect(api.ownPasskeys).toHaveBeenCalledTimes(2);
  });

  it('where passkeys are off the page says so, as a company’s choice, with no list and no way to add', async () => {
    openApp('/passkeys', { as: lan, cue: 'ownPasskeys:404' });

    expect((await screen.findByRole('alert')).textContent).toBe(words.ownPasskey.off);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('link', { name: words.ownPasskey.submit })).toBeNull();
  });
});

describe('16: renaming a passkey', () => {
  const nameBox = () =>
    screen.getByRole('textbox', { name: new RegExp(words.passkey.renameLabel) });

  it('opens the box on the name held, and a new name replaces it in the row and the list read', async () => {
    const { api } = openApp('/passkeys', { as: lan });
    await screen.findByRole('table');

    await renameOf(pc.name);
    expect((nameBox() as HTMLInputElement).value).toBe(pc.name);
    expect((nameBox() as HTMLInputElement).maxLength).toBe(40);
    await userEvent.clear(nameBox());
    await user.type(nameBox(), 'Office PC');
    await userEvent.click(screen.getByRole('button', { name: words.parts.save }));

    expect(await within(rows()[1]).findByText('Office PC')).toBeTruthy();
    expect(api.ownPasskeyRename).toHaveBeenCalledExactlyOnceWith(pc.id, 'Office PC');
    expect(
      screen.queryByRole('textbox', { name: new RegExp(words.passkey.renameLabel) }),
    ).toBeNull();
    expect(rows()).toHaveLength(2);
  });

  it('refuses an empty name at the field and sends nothing; Cancel leaves the name as it was', async () => {
    const { api } = openApp('/passkeys', { as: lan });
    await screen.findByRole('table');

    await renameOf(iphone.name);
    await userEvent.clear(nameBox());
    await userEvent.click(screen.getByRole('button', { name: words.parts.save }));
    expect(await screen.findByText(words.passkey.renameEmpty)).toBeTruthy();
    expect(api.ownPasskeyRename).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: words.parts.cancel }));

    expect(screen.queryByText(words.passkey.renameEmpty)).toBeNull();
    expect(within(rows()[0]).getByText(iphone.name)).toBeTruthy();
  });

  it('a failure is told inside the box, which stays open on what was typed', async () => {
    openApp('/passkeys', { as: lan, cue: 'ownPasskeyRename:503' });
    await screen.findByRole('table');

    await renameOf(pc.name);
    await user.type(nameBox(), ' 2');
    await userEvent.click(screen.getByRole('button', { name: words.parts.save }));

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.renameFailed);
    expect((nameBox() as HTMLInputElement).value).toBe(`${pc.name} 2`);
  });

  it('a session the service no longer knows signs the person out', async () => {
    openApp('/passkeys', { as: lan, cue: 'ownPasskeyRename:401' });
    await screen.findByRole('table');

    await renameOf(pc.name);
    await user.type(nameBox(), ' 2');
    await userEvent.click(screen.getByRole('button', { name: words.parts.save }));

    expect(await screen.findByLabelText(new RegExp(words.auth.username))).toBeTruthy();
  });
});

describe('15: removing a passkey', () => {
  it('asks first: Keep it keeps every row, and nothing is sent', async () => {
    const { api } = openApp('/passkeys', { as: lan });
    await screen.findByRole('table');

    await removeOf(pc.name);
    expect(screen.getByText(words.ownPasskeys.removeAsk)).toBeTruthy();
    expect(api.ownPasskeyRemove).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: words.parts.cancel }));

    expect(screen.queryByText(words.ownPasskeys.removeAsk)).toBeNull();
    expect(rows()).toHaveLength(2);
    expect(api.ownPasskeyRemove).not.toHaveBeenCalled();
  });

  it('a confirmed removal says so, takes the session that replaces the one held, and drops the row', async () => {
    const { api, device } = openApp('/passkeys', {
      as: lan,
      override: (spied, original) => {
        spied.ownPasskeyRemove.mockImplementation(async (id) => {
          const done = await original.ownPasskeyRemove(id);
          return { ...done, session: { ...done.session, authId: 'fake.session.renewed' } };
        });
      },
    });
    await screen.findByRole('table');

    await removeOf(pc.name);
    await userEvent.click(screen.getByRole('button', { name: words.ownPasskeys.removeConfirm }));

    expect((await screen.findByRole('status')).textContent).toContain(words.ownPasskeys.removed);
    expect(api.ownPasskeyRemove).toHaveBeenCalledExactlyOnceWith(pc.id);
    expect(rows()).toHaveLength(1);
    expect(within(rows()[0]).getByText(iphone.name)).toBeTruthy();
    expect(screen.queryByText(words.ownPasskeys.removeAsk)).toBeNull();
    expect(device.authId()).toBe('fake.session.renewed');
  });

  it('the last one removed leaves the line and the way to add', async () => {
    openApp('/passkeys', { as: lan });
    await screen.findByRole('table');
    for (const one of [pc, iphone]) {
      await removeOf(one.name);
      await userEvent.click(screen.getByRole('button', { name: words.ownPasskeys.removeConfirm }));
      await waitFor(() => expect(screen.queryByText(words.ownPasskeys.removeAsk)).toBeNull());
    }

    expect(await screen.findByText(words.ownPasskeys.none)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('a failure is told, and the row stays', async () => {
    openApp('/passkeys', { as: lan, cue: 'ownPasskeyRemove:503' });
    await screen.findByRole('table');

    await removeOf(pc.name);
    await userEvent.click(screen.getByRole('button', { name: words.ownPasskeys.removeConfirm }));

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.removeFailed);
    expect(rows()).toHaveLength(2);
  });

  it('a session the service no longer knows signs the person out', async () => {
    openApp('/passkeys', { as: lan, cue: 'ownPasskeyRemove:401' });
    await screen.findByRole('table');

    await removeOf(pc.name);
    await userEvent.click(screen.getByRole('button', { name: words.ownPasskeys.removeConfirm }));

    expect(await screen.findByLabelText(new RegExp(words.auth.username))).toBeTruthy();
  });
});
