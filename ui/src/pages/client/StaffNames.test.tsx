import type { Employee } from '@credo/shared';
import { DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CHECK_EVERY_MS } from '../../copies';
import { onlineManager } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openApp, openFromList, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import classes from '../../design-system/theme.module.css';
import { DICTIONARIES } from '../../i18n';
import { toName } from './StaffNamesPage';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

/** People added with their code as their name, as a setup makes them, before the page first reads the staff. */
const added = (spied: Spied, original: Api, codes: string[]) => {
  const ready = Promise.all(
    codes.map((code) => original.addEmployee({ name: code, code, extra: {} })),
  );
  spied.staffCopy.mockImplementation(async (version) => {
    await ready;
    return original.staffCopy(version);
  });
};

const box = (code: string) =>
  screen.findByRole('textbox', { name: words.staffNames.boxOf.replace('{{code}}', code) });

const person = (over: Partial<Employee>): Employee => ({
  id: 'p',
  code: 'USR-0002',
  name: 'USR-0002',
  department: null,
  position: null,
  permissions: {},
  archived: false,
  extra: {},
  ...over,
});

describe('who the naming page offers', () => {
  it('is the people not locked, not named and not the owner, in code order, the first hundred', () => {
    const many = Array.from({ length: 105 }, (_, at) => {
      const code = `USR-${String(at + 2).padStart(4, '0')}`;
      return person({ id: `p${at}`, code, name: code });
    });
    const offered = toName([
      person({ id: 'owner', code: 'USR-0001', name: 'USR-0001', owner: true }),
      person({ id: 'left', code: 'USR-0000', name: 'USR-0000', archived: true }),
      person({ id: 'named', code: 'USR-0003', name: 'Lan' }),
      ...many.reverse(),
    ]);

    expect(offered).toHaveLength(100);
    expect(offered[0]?.code).toBe('USR-0002');
    expect(offered.map(({ id }) => id)).not.toContain('named');
    expect(offered.map(({ id }) => id)).not.toContain('owner');
    expect(offered.map(({ id }) => id)).not.toContain('left');
  });
});

describe('the quick naming page', () => {
  it('on a phone names the people typed with one save, leaves the others unnamed, and the list says how many were saved', async () => {
    atWidth('phone');
    openApp('/staff/names', {
      language: 'vi',
      override: (spied, original) => added(spied, original, ['USR-0101', 'USR-0102', 'USR-0103']),
    });

    expect(await screen.findByRole('heading', { name: words.staffNames.title })).toBeTruthy();
    const save = await screen.findByRole('button', { name: words.staffNames.saveNone });
    expect(save.hasAttribute('disabled')).toBe(true);
    await user.type(await box('USR-0101'), 'Lê Minh Châu');
    await user.type(await box('USR-0103'), 'Võ Thanh Tùng');
    await user.click(
      screen.getByRole('button', { name: words.staffNames.save.replace('{{count}}', '2') }),
    );

    expect(await screen.findByText('Đã lưu tên 2 người.')).toBeTruthy();
    expect(await screen.findAllByText('Lê Minh Châu')).not.toHaveLength(0);
    expect(screen.getAllByText('Võ Thanh Tùng')).not.toHaveLength(0);
    expect(screen.queryByText(words.staffNames.skipped.replace('{{count}}', '0'))).toBeNull();
  });

  it('draws each name box as the theme’s one-line box, the rule centring its line on a phone', async () => {
    atWidth('phone');
    openApp('/staff/names', {
      language: 'vi',
      override: (spied, original) => added(spied, original, ['USR-0101']),
    });

    expect((await box('USR-0101')).matches(`.${classes.pressInput}[data-one-line]`)).toBe(true);
  });

  it('reads the typed boxes by their count, and names one person in the singular', async () => {
    openApp('/staff/names', {
      language: 'vi',
      override: (spied, original) => added(spied, original, ['USR-0101', 'USR-0102']),
    });

    await user.type(await box('USR-0102'), '  Đặng Hoài Nam  ');

    expect(screen.getByRole('button', { name: 'Lưu tên 1 người' })).toBeTruthy();
    await user.clear(await box('USR-0102'));
    expect(screen.getByRole('button', { name: words.staffNames.saveNone })).toBeTruthy();
  });

  it('keeps what was typed when the save fails, says so, and a second press saves', async () => {
    const { api } = openApp('/staff/names', {
      language: 'vi',
      override: (spied, original) => {
        added(spied, original, ['USR-0101']);
        spied.nameStaff.mockRejectedValueOnce(new ApiError(null));
      },
    });

    await user.type(await box('USR-0101'), 'Ngô Lan');
    await user.click(screen.getByRole('button', { name: 'Lưu tên 1 người' }));

    expect((await screen.findByRole('alert')).textContent).toBe(words.person.saveFailed);
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('Ngô Lan');

    await user.click(screen.getByRole('button', { name: 'Lưu tên 1 người' }));

    expect(await screen.findByText('Đã lưu tên 1 người.')).toBeTruthy();
    expect(api.nameStaff).toHaveBeenCalledTimes(2);
  });

  it('says on the list how many were left as they are, when another device named or deleted them', async () => {
    openApp('/staff/names', {
      language: 'vi',
      override: (spied, original) => {
        added(spied, original, ['USR-0101', 'USR-0102']);
        spied.nameStaff.mockResolvedValueOnce({ named: 1, skipped: 1 });
      },
    });

    await user.type(await box('USR-0101'), 'Ngô Lan');
    await user.type(await box('USR-0102'), 'Tạ Phúc');
    await user.click(screen.getByRole('button', { name: 'Lưu tên 2 người' }));

    expect(await screen.findByText('Đã lưu tên 1 người.')).toBeTruthy();
    expect(
      screen.getByText('1 người đã được đặt tên hoặc đã xóa ở nơi khác nên giữ nguyên.'),
    ).toBeTruthy();
  });

  it('says only the skipped where nobody was named', async () => {
    openApp('/staff/names', {
      language: 'vi',
      override: (spied, original) => {
        added(spied, original, ['USR-0101', 'USR-0102']);
        spied.nameStaff.mockResolvedValueOnce({ named: 0, skipped: 2 });
      },
    });

    await user.type(await box('USR-0101'), 'Ngô Lan');
    await user.click(screen.getByRole('button', { name: 'Lưu tên 1 người' }));

    expect(
      await screen.findByText('2 người đã được đặt tên hoặc đã xóa ở nơi khác nên giữ nguyên.'),
    ).toBeTruthy();
    expect(screen.queryByText(/Đã lưu tên/)).toBeNull();
  });

  it('on a wide screen draws the rows in one card and goes back to the list by Hủy', async () => {
    openApp('/staff/names', {
      language: 'vi',
      override: (spied, original) => added(spied, original, ['USR-0101']),
    });

    await box('USR-0101');
    expect(screen.queryByTestId('page-foot')).toBeNull();
    await user.click(screen.getByRole('link', { name: words.parts.cancel }));

    expect(await screen.findByRole('heading', { name: words.staff.title })).toBeTruthy();
  });

  it('says that everyone has a name where nobody is left to name, with no save', async () => {
    openApp('/staff/names', { language: 'vi' });

    expect(await screen.findByText(words.staffNames.nobody)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.staffNames.saveNone })).toBeNull();
  });

  it('opens for a person who may edit staff and is the 403 for one who may only view them', async () => {
    openApp('/staff/names', {
      language: 'vi',
      override: (spied) =>
        spied.me.mockResolvedValue({
          user: { name: 'Hạnh', root: false, permissions: { 'staff.canView': true } },
        }),
    });

    expect(await screen.findByText(words.forbidden.title)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: words.staffNames.title })).toBeNull();
  });
});

describe('the saving', () => {
  it('locks the boxes while the save is under way, and opens them again with what was typed after a failure', async () => {
    let fail!: (error: Error) => void;
    openApp('/staff/names', {
      language: 'vi',
      override: (spied, original) => {
        added(spied, original, ['USR-0101']);
        spied.nameStaff.mockImplementationOnce(
          () => new Promise((_, reject) => (fail = reject as (error: Error) => void)),
        );
      },
    });

    await user.type(await box('USR-0101'), 'Ngô Lan');
    await user.click(screen.getByRole('button', { name: 'Lưu tên 1 người' }));

    expect((await box('USR-0101')).hasAttribute('disabled')).toBe(true);
    act(() => fail(new ApiError(null)));

    await screen.findByRole('alert');
    const again = await box('USR-0101');
    expect(again.hasAttribute('disabled')).toBe(false);
    expect((again as HTMLTextAreaElement).value).toBe('Ngô Lan');
  });
});

describe('the page keeps the people it first read', () => {
  afterEach(() => onlineManager.setOnline(true));

  it('keeps the boxes and the typed names when the save and the list’s read both fail, then offline', async () => {
    const { api } = openApp('/staff/names', {
      language: 'vi',
      override: (spied, original) => {
        added(spied, original, ['USR-0101', 'USR-0102']);
        spied.nameStaff.mockRejectedValue(new ApiError(null));
      },
    });

    await user.type(await box('USR-0101'), 'Ngô Lan');
    await user.type(await box('USR-0102'), 'Tạ Phúc');
    api.staffCopy.mockRejectedValue(new ApiError(null));
    await user.click(screen.getByRole('button', { name: 'Lưu tên 2 người' }));

    expect((await screen.findByRole('alert')).textContent).toBe(words.person.saveFailed);
    expect(((await box('USR-0101')) as HTMLTextAreaElement).value).toBe('Ngô Lan');
    expect(((await box('USR-0102')) as HTMLTextAreaElement).value).toBe('Tạ Phúc');

    onlineManager.setOnline(false);
    await user.click(screen.getByRole('button', { name: 'Lưu tên 2 người' }));

    await waitFor(() => expect(api.nameStaff).toHaveBeenCalledTimes(2));
    expect((await screen.findByRole('alert')).textContent).toBe(words.person.saveFailed);
    expect(((await box('USR-0101')) as HTMLTextAreaElement).value).toBe('Ngô Lan');
    expect(screen.getByRole('button', { name: 'Lưu tên 2 người' })).toBeTruthy();
    expect(api.nameStaff).toHaveBeenLastCalledWith([
      expect.objectContaining({ name: 'Ngô Lan' }),
      expect.objectContaining({ name: 'Tạ Phúc' }),
    ]);
  });

  it('sends both names when a colleague named one of the two under the open page, and the list says one was left', async () => {
    let beside!: Api;
    const { api } = openApp('/staff/names', {
      language: 'vi',
      override: (spied, original) => {
        beside = original;
        added(spied, original, ['USR-0101', 'USR-0102']);
        spied.nameStaff.mockRejectedValueOnce(new ApiError(null));
      },
    });

    await user.type(await box('USR-0101'), 'Ngô Lan');
    await user.type(await box('USR-0102'), 'Tạ Phúc');
    const read = await beside.staffCopy('');
    if (!read.changed) throw new Error('the copy was read whole');
    const one = read.data.people.find(({ employee }) => employee.code === 'USR-0101')!;
    await beside.nameStaff([{ id: one.employee.id, name: 'Người khác' }]);
    await user.click(screen.getByRole('button', { name: 'Lưu tên 2 người' }));
    await screen.findByRole('alert');
    expect(((await box('USR-0101')) as HTMLTextAreaElement).value).toBe('Ngô Lan');

    await user.click(screen.getByRole('button', { name: 'Lưu tên 2 người' }));

    expect(
      await screen.findByText('1 người đã được đặt tên hoặc đã xóa ở nơi khác nên giữ nguyên.'),
    ).toBeTruthy();
    expect(api.nameStaff).toHaveBeenLastCalledWith([
      expect.objectContaining({ name: 'Ngô Lan' }),
      expect.objectContaining({ name: 'Tạ Phúc' }),
    ]);
  });
});

describe('the rows follow the copy until the first character is typed', () => {
  afterEach(() => vi.useRealTimers());

  it('opens on an old copy with nobody to name, and draws both people the check brings a moment later', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    openApp('/staff/names', {
      language: 'vi',
      override: (spied, original) => {
        spied.staffCopy.mockImplementationOnce(async (version) => {
          const old = await original.staffCopy(version);
          await Promise.all(
            ['USR-0101', 'USR-0102'].map((code) =>
              original.addEmployee({ name: code, code, extra: {} }),
            ),
          );
          return old;
        });
      },
    });
    expect(await screen.findByText(words.staffNames.nobody)).toBeTruthy();

    await act(() => vi.advanceTimersByTimeAsync(CHECK_EVERY_MS));

    expect(await box('USR-0101')).toBeTruthy();
    expect(await box('USR-0102')).toBeTruthy();
  });

  it('holds both rows from the first character typed, though a copy then lacks the other person', async () => {
    let beside!: Api;
    const { api } = openApp('/staff/names', {
      language: 'vi',
      override: (spied, original) => {
        beside = original;
        added(spied, original, ['USR-0101', 'USR-0102']);
        spied.nameStaff.mockRejectedValueOnce(new ApiError(null));
      },
    });

    await user.type(await box('USR-0101'), 'Ngô Lan');
    const read = await beside.staffCopy('');
    if (!read.changed) throw new Error('the copy was read whole');
    const one = read.data.people.find(({ employee }) => employee.code === 'USR-0102')!;
    await beside.nameStaff([{ id: one.employee.id, name: 'Người khác' }]);
    await user.click(screen.getByRole('button', { name: 'Lưu tên 1 người' }));
    await screen.findByRole('alert');

    expect(await box('USR-0101')).toBeTruthy();
    expect(await box('USR-0102')).toBeTruthy();
    expect(api.nameStaff).toHaveBeenCalledTimes(1);
  });
});

describe('the foot by width', () => {
  it('from 768 stands inside the card with Hủy before the save; on a phone the save comes first, pinned', async () => {
    const draws = (language: 'vi') =>
      openApp('/staff/names', {
        language,
        override: (spied, original) => added(spied, original, ['USR-0101']),
      });
    const view = draws('vi');
    await box('USR-0101');
    const names = () =>
      screen
        .getAllByRole('link')
        .concat(screen.getAllByRole('button'))
        .filter((one) =>
          [words.parts.cancel, words.staffNames.saveNone].includes(one.textContent ?? ''),
        )
        .sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1))
        .map((one) => one.textContent);
    expect(names()).toEqual([words.parts.cancel, words.staffNames.saveNone]);
    view.unmount();

    atWidth('phone');
    draws('vi');
    await box('USR-0101');
    expect(names()).toEqual([words.staffNames.saveNone, words.parts.cancel]);
  });
});

describe('the phone’s page', () => {
  it('has no bar of the app under it: the foot is the page’s own', async () => {
    atWidth('phone');
    openApp('/staff/names', {
      language: 'vi',
      override: (spied, original) => added(spied, original, ['USR-0101']),
    });

    await box('USR-0101');

    expect(screen.getByTestId('page-foot')).toBeTruthy();
    // the side menu alone (the stylesheet hides it on a phone), never the phone's bar
    expect(screen.queryAllByRole('navigation', { name: words.nav.menu })).toHaveLength(1);
  });
});

describe('the phone’s bar where the page draws no foot of its own', () => {
  const bars = () => screen.queryAllByRole('navigation', { name: words.nav.menu });

  it('stays under "Ai cũng đã có tên."', async () => {
    atWidth('phone');
    openApp('/staff/names', { language: 'vi' });

    expect(await screen.findByText(words.staffNames.nobody)).toBeTruthy();
    expect(bars()).toHaveLength(2);
  });

  it('stays under the notice for a colleague with no right to name', async () => {
    atWidth('phone');
    openApp('/staff/names', {
      language: 'vi',
      override: (spied) =>
        spied.me.mockResolvedValue({
          user: { name: 'Hạnh', root: false, permissions: { 'staff.canView': true } },
        }),
    });

    expect(await screen.findByText(words.forbidden.title)).toBeTruthy();
    expect(bars()).toHaveLength(2);
  });
});

describe('a person not named yet, read on the list, the quick view and the page', () => {
  const open = (path: string) =>
    openApp(path, {
      language: 'vi',
      override: (spied, original) => added(spied, original, ['USR-0101', 'USR-0102']),
    });

  it('on a wide list has the code for a name and the words "no name yet" in the code’s place, after everybody who has a name', async () => {
    open('/staff');

    const first = (await screen.findAllByText('USR-0101'))[0];
    expect(first).toBeTruthy();
    expect(screen.getAllByText(new RegExp(words.staffNames.notNamed)).length).toBeGreaterThan(1);
    const names = screen.getAllByRole('button').map((one) => one.textContent);
    const at = (name: string) => names.findIndex((one) => one === name);
    expect(at('USR-0101')).toBeGreaterThan(at('Nguyễn Thị Lan') === -1 ? 0 : at('Nguyễn Thị Lan'));
    expect(at('USR-0102')).toBeGreaterThan(at('USR-0101'));
  });

  it('on a phone says "Chưa đặt tên" after the unit on the row', async () => {
    atWidth('phone');
    openApp('/staff', {
      language: 'vi',
      override: (spied, original) => {
        added(spied, original, ['USR-0101']);
        const kho = DEMO_STAFF_SETUP.departments[0];
        void original.addEmployee({
          name: 'USR-0103',
          code: 'USR-0103',
          extra: {},
          departmentId: kho.id,
        });
      },
    });

    await screen.findAllByText('USR-0103');

    expect(document.body.textContent).toContain(
      `${DEMO_STAFF_SETUP.departments[0].name} · Chưa đặt tên`,
    );
    expect(screen.getAllByText(new RegExp(words.staffNames.notNamed)).length).toBeGreaterThan(1);
  });

  it('opens a quick view and a page that say "no name yet" with the code once, and the edit’s name box holds the code', async () => {
    open('/staff');

    await openFromList('USR-0101', 'vi');

    expect(await screen.findByRole('heading', { name: 'USR-0101' })).toBeTruthy();
    const head = screen.getAllByText(new RegExp(words.staffNames.notNamed))[0];
    expect(head.textContent).not.toContain('USR-0101');
    await user.click(await screen.findByRole('button', { name: words.person.edit }));
    expect(
      (await screen.findByRole<HTMLInputElement>('textbox', { name: words.person.name })).value,
    ).toBe('USR-0101');
  });
});
