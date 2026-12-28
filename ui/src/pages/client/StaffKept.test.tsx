import { sha256Hex } from '@credo/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp, person } from '../../../tests/open';
import { turns } from '../../../tests/turn';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import type { KeyValue } from '../../copies';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;

/** A data-set driver, who holds neither the right to see the staff nor their personal items. */
const DRIVER = 'EMP-0005';

/** A map as the browser's store. */
function memory(initial: Record<string, string> = {}): KeyValue & { held: Map<string, string> } {
  const held = new Map(Object.entries(initial));
  return {
    held,
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, value) => Promise.resolve(held.set(key, value)),
    del: (key) => Promise.resolve(held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  };
}

/** A required box's label carries a star after its words. */
const starting = (word: string) => new RegExp(`^${word}`);

describe('the staff copy kept in the browser', () => {
  it('Keeps the list of a signed-in session, and signing out leaves no copy behind', async () => {
    const store = memory({ 'other/key': 'stays' });
    openApp('/staff', { copyStore: store });
    await screen.findAllByText('Nguyễn Thị Lan');
    await waitFor(() =>
      expect([...store.held.keys()].filter((k) => k.startsWith('copy/'))).toHaveLength(1),
    );
    expect([...store.held.keys()].join()).toMatch(/copy\/[^/]+\/[0-9a-f]{16}\/staff/);

    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    await userEvent.click(screen.getByRole('menuitem', { name: words.user.signOut }));

    await screen.findByLabelText(words.auth.username);
    await waitFor(() => expect([...store.held.keys()]).toEqual(['other/key']));
  });

  it('Signing out while the first read is still out leaves no copy behind when the read comes back', async () => {
    const store = memory();
    let answer: () => void = () => undefined;
    openApp('/staff', {
      copyStore: store,
      override: (spied, original) =>
        spied.staffCopy.mockImplementation(
          (version) =>
            new Promise((resolve) => {
              answer = () => void original.staffCopy(version).then(resolve);
            }),
        ),
    });
    await userEvent.click(await screen.findByRole('button', { name: 'root' }));
    await userEvent.click(screen.getByRole('menuitem', { name: words.user.signOut }));
    await screen.findByLabelText(words.auth.username);

    answer();
    await turns(5);

    expect([...store.held.keys()]).toEqual([]);
  });

  it('A session the service has ended leaves no copy behind: at the app’s start, and when one’s own password is changed', async () => {
    const old = { 'copy/old/0000000000000000/staff': 'old', 'other/key': 'stays' };
    const ended = memory(old);
    const { unmount } = openApp('/staff', {
      copyStore: ended,
      override: (spied) => spied.me.mockRejectedValue(new ApiError(401)),
    });
    await screen.findByLabelText(words.auth.username);
    await waitFor(() => expect([...ended.held.keys()]).toEqual(['other/key']));
    unmount();

    const changed = memory(old);
    openApp('/password', { as: 'EMP-0001', copyStore: changed });
    await user.type(
      await screen.findByLabelText(starting(words.ownPassword.current)),
      'Fake-password-1!',
    );
    await user.type(screen.getByLabelText(starting(words.ownPassword.new)), 'Another-pass-1!');
    await user.type(screen.getByLabelText(starting(words.ownPassword.again)), 'Another-pass-1!');
    expect([...changed.held.keys()]).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: words.ownPassword.submit }));
    await waitFor(() => expect([...changed.held.keys()]).toEqual(['other/key']));
  });

  it('A start with no session leaves no copy behind, even where the service does not answer: a sign-in without “Remember me” ended with its tab', async () => {
    const old = { 'copy/old/0000000000000000/staff': 'old', 'other/key': 'stays' };
    const closed = memory(old);
    const { unmount } = openApp('/staff', { out: true, copyStore: closed });
    await screen.findByLabelText(words.auth.username);
    await waitFor(() => expect([...closed.held.keys()]).toEqual(['other/key']));
    unmount();

    const silent = memory(old);
    openApp('/staff', {
      out: true,
      copyStore: silent,
      override: (spied) => spied.getConfig.mockRejectedValue(new ApiError(503)),
    });
    await screen.findByRole('button', { name: words.common.retry });
    await waitFor(() => expect([...silent.held.keys()]).toEqual(['other/key']));
  });

  it('Signing in leaves no copy of an earlier session, and a session that holds none is read from the service', async () => {
    const store = memory({ 'copy/old/0000000000000000/staff': 'old', 'other/key': 'stays' });
    const { api } = openApp('/staff', { out: true, copyStore: store });
    await user.type(await screen.findByLabelText(words.auth.username), 'root');
    await user.type(screen.getByLabelText(words.auth.password), 'Fake-password-1!');

    await userEvent.click(screen.getByRole('button', { name: words.auth.submit }));

    await screen.findAllByText('Nguyễn Thị Lan');
    expect(store.held.has('copy/old/0000000000000000/staff')).toBe(false);
    expect(store.held.get('other/key')).toBe('stays');
    expect(api.staffCopy).toHaveBeenCalledOnce();
  });

  it('A phone that holds a whole list from before loses it as its driver opens the app, with no page reading the staff', async () => {
    // A list as the root's phone holds it, put under the key of the driver's own session.
    const root = memory();
    const first = openApp('/staff', { copyStore: root });
    await waitFor(() => expect([...root.held.keys()].join()).toContain('/staff'));
    const [rootKey, whole] = [...root.held].find(([key]) => key.endsWith('/staff'))!;
    first.unmount();
    const own = openApp('/', { as: DRIVER });
    const hash = (await sha256Hex(own.device.authId()!)).slice(0, 16);
    own.unmount();
    const key = rootKey.replace(/[0-9a-f]{16}/, hash);
    const store = memory({ [key]: whole });

    const home = openApp('/', { as: DRIVER, copyStore: store });

    await waitFor(() => expect(store.held.has(key)).toBe(false));
    expect(home.api.staffCopy).not.toHaveBeenCalled();
  }, 30_000);

  it('A store that throws still opens the app of a person without the right', async () => {
    const refuse = () => Promise.reject(new Error('no storage'));
    openApp('/profile', {
      as: DRIVER,
      copyStore: { get: refuse, set: refuse, del: refuse, keys: refuse },
    });
    expect((await screen.findAllByText(person(DRIVER).name)).length).toBeGreaterThan(0);
  });

  it('Keeps the customers’ and the products’ lists and the lists’ own fields each in a place of its own, and signing out leaves none of them behind', async () => {
    const store = memory({ 'other/key': 'stays' });
    openApp('/customers', { copyStore: store });
    await screen.findByText('KH-001');
    await userEvent.click(screen.getAllByRole('link', { name: words.nav.products })[0]);
    await screen.findByText('VT-001');
    await waitFor(() =>
      expect(
        // Each copy is kept as it lands, so the order they land in says nothing.
        [...store.held.keys()]
          .filter((k) => k.startsWith('copy/'))
          .map((k) => k.split('/').at(-1))
          .sort(),
      ).toEqual(['customers', 'list-fields', 'products']),
    );

    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    await userEvent.click(screen.getByRole('menuitem', { name: words.user.signOut }));

    await screen.findByLabelText(words.auth.username);
    await waitFor(() => expect([...store.held.keys()]).toEqual(['other/key']));
  });
});
