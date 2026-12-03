import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { DICTIONARIES } from '../../i18n';
import type { KeyValue } from '../../copies';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;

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
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect([...store.held.keys()]).toEqual([]);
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

  it('Keeps the customers’ and the products’ lists each in a place of its own, and signing out leaves none of them behind', async () => {
    const store = memory({ 'other/key': 'stays' });
    openApp('/customers', { copyStore: store });
    await screen.findByText('KH-001');
    await userEvent.click(screen.getAllByRole('link', { name: words.nav.products })[0]);
    await screen.findByText('VT-001');
    await waitFor(() =>
      expect(
        [...store.held.keys()].filter((k) => k.startsWith('copy/')).map((k) => k.split('/').at(-1)),
      ).toEqual(['customers', 'products']),
    );

    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    await userEvent.click(screen.getByRole('menuitem', { name: words.user.signOut }));

    await screen.findByLabelText(words.auth.username);
    await waitFor(() => expect([...store.held.keys()]).toEqual(['other/key']));
  });
});
