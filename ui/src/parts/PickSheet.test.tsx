import { fireEvent, screen, within } from '@testing-library/react';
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
