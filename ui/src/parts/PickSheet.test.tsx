import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { PickSheet } from './PickSheet';

const user = userEvent.setup({ delay: null });
const words = DICTIONARIES.vi;
const rows = (count: number) =>
  Array.from({ length: count }, (_, at) => ({ value: `${at}`, label: `Kho ${at + 1}` }));
const sheet = (props: Partial<Parameters<typeof PickSheet>[0]> = {}) => {
  atWidth('phone');
  draw(
    <PickSheet
      title="Nơi"
      rows={rows(3)}
      chosen=""
      none="Không có"
      onPick={() => undefined}
      onClose={() => undefined}
      {...props}
    />,
    'vi',
  );
  return screen.findByRole('dialog', { name: 'Nơi' });
};

afterEach(() => vi.unstubAllGlobals());

describe('the sheet of a phone’s pick box', () => {
  it('with no search stands over an open keyboard at no height of its own', async () => {
    vi.stubGlobal(
      'visualViewport',
      Object.assign(new EventTarget(), { height: 400, offsetTop: 0 }),
    );
    const dialog = await sheet();
    const content = dialog.closest<HTMLElement>('[style*="bottom"]')!;
    expect(content.style.bottom).toBe(`${window.innerHeight - 400}px`);
    expect(content.style.maxHeight).toBe('380px');
    expect(content.style.height).toBe('');
  });

  it('with a search keeps one height over an open keyboard, so that it holds still as rows narrow', async () => {
    vi.stubGlobal(
      'visualViewport',
      Object.assign(new EventTarget(), { height: 400, offsetTop: 0 }),
    );
    const dialog = await sheet({ rows: rows(20) });
    const content = dialog.closest<HTMLElement>('[style*="bottom"]')!;
    expect(content.style.height).toBe('380px');
  });

  it('looks through the rows’ own words where they give no others', async () => {
    const dialog = await sheet({ rows: rows(20) });
    await user.type(within(dialog).getByRole('searchbox', { name: words.parts.search }), 'kho 17');
    expect(within(dialog).getAllByRole('radio')).toHaveLength(1);
    expect(within(dialog).getByRole('radio', { name: 'Kho 17' })).toBeTruthy();
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(within(dialog).getByRole('status').textContent).toBe('Không có');
  });

  it('draws nothing under the rows where its foot has nothing to offer', async () => {
    const foot = vi.fn(() => null);
    const dialog = await sheet({ foot });
    expect(foot).toHaveBeenCalled();
    expect(within(dialog).queryByRole('button', { name: words.parts.done })).toBeNull();
  });
});

describe('the sheet with rows that stand first', () => {
  const names = (dialog: HTMLElement) =>
    within(dialog)
      .getAllByRole('radio')
      .map((row) => row.textContent);
  const group = (dialog: HTMLElement, name: string) =>
    within(dialog).queryByRole('radiogroup', { name });
  const more = (dialog: HTMLElement, count: number) =>
    within(dialog).queryByRole('button', { name: `Xem thêm ${count}` });

  it.each([
    ['the setting left out', {}],
    ['none to stand first', { recent: () => [] }],
    ['only values no row has', { recent: () => ['gone'] }],
  ])('with %s is the list as before: its rows in order, then "Xem thêm"', async (_, props) => {
    const dialog = await sheet({ rows: rows(60), ...props });
    const list = within(dialog).getByRole('radiogroup', { name: 'Nơi' });
    const body = list.parentElement!;
    expect([...body.children]).toEqual([list, more(dialog, 10)!.parentElement]);
    expect(names(dialog)).toEqual(rows(50).map(({ label }) => label));
    expect(within(dialog).queryByText(words.orders.recent)).toBeNull();
  });

  it('draws them first under "Gần đây", and the others under them at "Xem thêm", 50 at a time', async () => {
    const dialog = await sheet({ rows: rows(120), recent: () => ['70', 'gone', '2'] });
    expect(names(dialog)).toEqual(['Kho 71', 'Kho 3']);
    expect(within(dialog).getByText(words.orders.recent)).toBeTruthy();
    await user.click(more(dialog, 50)!);
    expect(names(dialog).slice(0, 5)).toEqual(['Kho 71', 'Kho 3', 'Kho 1', 'Kho 2', 'Kho 4']);
    expect(names(dialog)).toHaveLength(52);
    await user.click(more(dialog, 50)!);
    await user.click(more(dialog, 18)!);
    expect(names(dialog)).toHaveLength(120);
    expect(new Set(names(dialog)).size).toBe(120);
  });

  it('keeps a chosen row that is none of them above them, in view and with the focus', async () => {
    const dialog = await sheet({ rows: rows(20), chosen: '9', recent: () => ['1'] });
    expect(names(dialog)).toEqual(['Kho 10', 'Kho 2']);
    const chosen = within(dialog).getByRole('radio', { name: 'Kho 10' });
    await waitFor(() => expect(document.activeElement).toBe(chosen));
    await user.click(more(dialog, 18)!);
    expect(names(dialog)).toHaveLength(20);
  });

  it('draws a chosen row that is one of them in its place alone', async () => {
    const dialog = await sheet({ rows: rows(20), chosen: '1', recent: () => ['0', '1'] });
    expect(names(dialog)).toEqual(['Kho 1', 'Kho 2']);
    expect(group(dialog, 'Nơi')).toBeNull();
  });

  it('finds every row from the first letter, and comes back to them as the search is emptied', async () => {
    const dialog = await sheet({ rows: rows(20), recent: () => ['1'] });
    const search = within(dialog).getByRole('searchbox', { name: words.parts.search });
    expect(document.activeElement).not.toBe(search);
    await user.type(search, 'k');
    expect(names(dialog)).toHaveLength(20);
    expect(group(dialog, words.orders.recent)).toBeNull();
    await user.clear(search);
    expect(names(dialog)).toEqual(['Kho 2']);
  });

  it('is the whole list where it is of 8 or fewer', async () => {
    const dialog = await sheet({ rows: rows(8), recent: () => ['5'] });
    expect(names(dialog)).toHaveLength(8);
    expect(group(dialog, words.orders.recent)).toBeNull();
  });

  it('asks which stand first once, as it opens', async () => {
    const recent = vi.fn(() => ['1']);
    const dialog = await sheet({ rows: rows(20), recent });
    await user.click(more(dialog, 19)!);
    expect(recent).toHaveBeenCalledOnce();
  });
});
