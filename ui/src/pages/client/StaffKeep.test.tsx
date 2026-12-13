import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { encodeState, readable } from '../../../tests/address';
import { choose } from '../../../tests/choose';
import { draw } from '../../../tests/render';
import { hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { createListKeep } from '../../listKeep';
import { sceneParts } from '../../scene';
import { StaffListPage } from './StaffListPage';

const words = DICTIONARIES.en;
const root = { name: 'root', root: true, permissions: {} };
const user = userEvent.setup({ delay: null });
const scope = { client: 'minh-phat', person: 'root' };

const memory = () => {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

function Probe() {
  return <output aria-label="address">{useLocation().search}</output>;
}
const address = () => screen.getByLabelText('address').textContent;

/** The list drawn at `path` with a store of its own, so no kept state leaks from one test to the next, and a clock the test sets. */
function drawn(path: string, who = scope, store = memory(), clock = { now: 1000 }) {
  const { api, shrink } = sceneParts({ language: 'en' });
  const lists = createListKeep(store, () => clock.now, who);
  draw(
    <>
      <StaffListPage
        api={api}
        user={root}
        onSignedOut={() => {}}
        onForbidden={() => {}}
        today={() => ''}
        shrink={shrink}
        lists={lists}
      />
      <Probe />
    </>,
    'en',
    path,
  );
  return { store, clock, lists };
}

describe('the staff list remembers its narrowing', () => {
  beforeEach(hideByWidthNow);

  it('an address with a state wins and becomes the kept state, and the list drawn from it keeps its time fresh', async () => {
    const store = memory();
    createListKeep(store, () => 1000, scope).write('staff', { s: 'all' });
    const { clock } = drawn(`/staff?f=${encodeState({ q: 'lan' })}`, scope, store);
    await screen.findByText('Nguyễn Thị Lan');
    expect(readable(address())).toBe('?{"q":"lan"}');
    expect(JSON.parse([...store.kept.values()][0])).toEqual({ at: clock.now, state: { q: 'lan' } });
  });

  it('an address with no state of the list, whatever else it holds, is drawn from the kept one', async () => {
    const store = memory();
    createListKeep(store, () => 1000, scope).write('staff', { s: 'inactive' });
    drawn('/staff?status=all', scope, store);
    await screen.findByText('Hoàng Gia Huy');
    expect(screen.queryByText('Nguyễn Thị Lan')).toBeNull();
    expect(readable(address())).toBe('?{"s":"inactive"}');
  });

  it('a bare address with nothing kept stays bare and keeps nothing', async () => {
    const { store } = drawn('/staff');
    await screen.findByText('Nguyễn Thị Lan');
    expect(address()).toBe('');
    expect(store.kept.size).toBe(0);
  });

  it('opens with the kept state of its last visit, and a change or "clear" writes the new state', async () => {
    const store = memory();
    createListKeep(store, () => 1000, scope).write('staff', { s: 'inactive' });
    drawn('/staff', scope, store);
    await waitFor(() => expect(readable(address())).toBe('?{"s":"inactive"}'));
    await screen.findByText('Hoàng Gia Huy');

    await choose(user, screen.getByRole('combobox', { name: words.staff.filterDepartment }), 'Kho');
    await user.click(await screen.findByRole('button', { name: words.staff.filtersClear }));
    await waitFor(() => expect(readable(address())).toBe('?{"s":"inactive"}'));
    expect((JSON.parse([...store.kept.values()][0]) as { state: unknown }).state).toEqual({
      s: 'inactive',
    });

    await choose(
      user,
      screen.getByRole('combobox', { name: words.staff.status }),
      words.staff.statusActive,
    );
    await waitFor(() => expect(address()).toBe(''));
    expect(store.kept.size).toBe(0);
  });
});
