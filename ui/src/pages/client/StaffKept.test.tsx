import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { DICTIONARIES } from '../../i18n';
import type { KeyValue } from '../../staffCopy';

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
    openApp('/staff', { staffStore: store });
    await screen.findAllByText('Nguyễn Thị Lan');
    await waitFor(() =>
      expect([...store.held.keys()].filter((k) => k.startsWith('staff/'))).toHaveLength(1),
    );
    expect([...store.held.keys()].join()).toMatch(/staff\/[^/]+\/[0-9a-f]{16}\/staff/);

    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    await userEvent.click(screen.getByRole('menuitem', { name: words.user.signOut }));

    await screen.findByLabelText(words.auth.username);
    await waitFor(() => expect([...store.held.keys()]).toEqual(['other/key']));
  });

  it('Signing in leaves no copy of an earlier session, and a session that holds none is read from the service', async () => {
    const store = memory({ 'staff/old/0000000000000000/staff': 'old', 'other/key': 'stays' });
    const { api } = openApp('/staff', { out: true, staffStore: store });
    await userEvent.type(await screen.findByLabelText(words.auth.username), 'root');
    await userEvent.type(screen.getByLabelText(words.auth.password), 'Fake-password-1!');

    await userEvent.click(screen.getByRole('button', { name: words.auth.submit }));

    await screen.findAllByText('Nguyễn Thị Lan');
    expect(store.held.has('staff/old/0000000000000000/staff')).toBe(false);
    expect(store.held.get('other/key')).toBe('stays');
    expect(api.staffCopy).toHaveBeenCalledOnce();
  });
});
