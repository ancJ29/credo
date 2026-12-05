import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readable } from '../../../tests/address';
import { choose } from '../../../tests/choose';
import { pagerWords } from '../../../tests/pager';
import { draw } from '../../../tests/render';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { sceneParts } from '../../scene';
import { StaffListPage } from './StaffListPage';

const words = DICTIONARIES.en;
const root = { name: 'root', root: true, permissions: {} };
const user = userEvent.setup({ delay: null });

/** The list's address, drawn beside it. */
function Probe() {
  return <output aria-label="address">{useLocation().search}</output>;
}
const address = () => screen.getByLabelText('address').textContent;

/** The list drawn at `path` over the data set's people and `more` working people besides (cloned from the first, each with a name and a code of their own), the copy as the fake answers it. */
function drawn(more: number, path = '/staff') {
  const { api, shrink } = sceneParts({ language: 'en' });
  const original = api.staffCopy.bind(api);
  vi.spyOn(api, 'staffCopy').mockImplementation(async (version) => {
    const read = await original(version);
    if (!read.changed) return read;
    const first = read.data.people[0];
    const clones = Array.from({ length: more }, (_, at) => ({
      ...first,
      employee: {
        ...first.employee,
        id: `00000000-0000-4000-8000-${String(900 + at).padStart(12, '0')}`,
        code: `EMP-${String(900 + at).padStart(4, '0')}`,
        name: `Người thử ${String(at + 1).padStart(2, '0')}`,
      },
    }));
    return { ...read, data: { ...read.data, people: [...read.data.people, ...clones] } };
  });
  return draw(
    <>
      <StaffListPage
        api={api}
        user={root}
        onSignedOut={() => {}}
        onForbidden={() => {}}
        today={() => ''}
        shrink={shrink}
      />
      <Probe />
    </>,
    'en',
    path,
  );
}

/** The rows of the table or the list: the people drawn, by their name cell or button. */
const tableRows = () => screen.getAllByRole('row').length - 1;
const phoneRows = () =>
  screen
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-labelledby')?.endsWith('-name')).length;

describe('the staff list’s pages', () => {
  beforeEach(hideByWidthNow);

  it('draws no pager while the list holds 20 people or fewer', async () => {
    drawn(0);
    await screen.findByText('Nguyễn Thị Lan');
    expect(screen.queryByRole('combobox', { name: words.pager.size })).toBeNull();
    expect(tableRows()).toBe(7);
    // exactly 20 working people: still none
    drawn(13);
    await screen.findAllByText('Người thử 13');
    expect(screen.queryByRole('combobox', { name: words.pager.size })).toBeNull();
  });

  it('on a PC, 21 people give two pages of 20 and 1: the range, a press of page 2 writes it in the address, and the second page holds the last person', async () => {
    drawn(14);
    await screen.findByText('Nguyễn Thị Lan');
    expect(tableRows()).toBe(20);
    expect(screen.getByText(pagerWords.range(1, 20, 21))).toBeTruthy();
    expect(address()).toBe('');

    await user.click(screen.getByRole('button', { name: pagerWords.goTo(2) }));
    expect(readable(address())).toBe('?{"g":2}');
    expect(tableRows()).toBe(1);
    expect(screen.getByText(pagerWords.range(21, 21, 21))).toBeTruthy();
  });

  it('a narrowing, a status and a size each go back to page 1, and the size is kept in the address', async () => {
    drawn(14, '/staff?page=2');
    await screen.findByText(pagerWords.range(21, 21, 21));
    expect(tableRows()).toBe(1);

    await choose(
      user,
      screen.getByRole('combobox', { name: words.staff.status }),
      words.staff.statusAll,
    );
    await waitFor(() => expect(readable(address())).toBe('?{"s":"all"}'));
    expect(screen.getByText(pagerWords.range(1, 20, 22))).toBeTruthy();

    await user.click(screen.getByRole('button', { name: pagerWords.goTo(2) }));
    expect(readable(address())).toBe('?{"s":"all","g":2}');
    await user.type(screen.getByLabelText(words.staff.search), 'thử 0{Enter}');
    await waitFor(() => expect(readable(address())).not.toContain('"g"'));
    expect(readable(address())).toContain('"q"');

    await user.clear(screen.getByLabelText(words.staff.search));
    await user.keyboard('{Enter}');
    await waitFor(() => expect(readable(address())).toBe('?{"s":"all"}'));
    await user.click(screen.getByRole('button', { name: pagerWords.goTo(2) }));
    await choose(user, screen.getByRole('combobox', { name: words.pager.size }), '50');
    await waitFor(() => expect(readable(address())).toBe('?{"s":"all","z":50}'));
    expect(tableRows()).toBe(22);
    expect(screen.queryByRole('button', { name: pagerWords.goTo(2) })).toBeNull();
  });

  it('reads a page and a size from the address, a page past the last as the last', async () => {
    drawn(14, '/staff?page=9');
    await screen.findByText(pagerWords.range(21, 21, 21));
    expect(tableRows()).toBe(1);
  });

  it('on a tablet draws the same pager under its rows', async () => {
    atWidth('rows');
    drawn(14);
    await screen.findByText(pagerWords.range(1, 20, 21));
    expect(screen.getByRole('combobox', { name: words.pager.size })).toBeTruthy();
  });

  it('on a phone shows the first 20 rows and “Show 1 more”, each press showing 20 more, the groups keeping their whole counts', async () => {
    atWidth('phone');
    drawn(34);
    await screen.findByRole('group', { name: words.staff.filters });
    expect(phoneRows()).toBe(20);
    expect(screen.queryByRole('combobox', { name: words.pager.size })).toBeNull();
    // 41 people working: 21 more rows
    await user.click(screen.getByRole('button', { name: pagerWords.more(21) }));
    expect(phoneRows()).toBe(40);
    // the office group's header says its whole count (the first person and the clones) wherever the cut falls
    const headers = screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent);
    expect(headers.every((text) => / · \d+$/.test(text ?? ''))).toBe(true);
    await user.click(screen.getByRole('button', { name: pagerWords.more(1) }));
    expect(phoneRows()).toBe(41);
    expect(screen.queryByRole('button', { name: pagerWords.anyMore })).toBeNull();
    // nothing of it is in the address
    expect(address()).toBe('');
  });

  it('on a phone a narrowing starts again at the first rows, and a group whose rows all lie past the cut is not drawn yet', async () => {
    atWidth('phone');
    drawn(20);
    await screen.findByRole('group', { name: words.staff.filters });
    expect(phoneRows()).toBe(20);
    // the people in no department come last and lie past the cut: three groups drawn, then four
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: pagerWords.more(7) }));
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(4);
    expect(phoneRows()).toBe(27);

    await user.click(
      screen.getByRole('button', { name: new RegExp(`^${words.staff.filterDepartment}`) }),
    );
    const sheet = within(await screen.findByRole('dialog'));
    await user.click(
      sheet.getByRole('radio', { name: new RegExp(`^${words.staff.noDepartment}`) }),
    );
    await waitFor(() => expect(readable(address())).toBe('?{"d":"~"}'));
    expect(phoneRows()).toBe(1);
    expect(screen.queryByRole('button', { name: pagerWords.anyMore })).toBeNull();
  });
});
