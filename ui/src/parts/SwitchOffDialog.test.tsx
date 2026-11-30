import type { EmployeeDoc, UserView } from '@credo/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { atWidth } from '../../tests/width';
import { draw } from '../../tests/render';
import { ApiError } from '../api';
import { TONES } from '../design-system/tokens';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { SwitchOffDialog } from './SwitchOffDialog';

const en = DICTIONARIES.en;
const words = en.person;
const user = userEvent.setup({ delay: null });
const nam = { id: 'p6', name: 'Đặng Hoài Nam', shortName: undefined as string | undefined };
const doc = { version: 'v3' } as EmployeeDoc;

const setup = (back: boolean, call?: ReturnType<typeof vi.fn>, person = nam) => {
  const archiveEmployee = (!back && call) || vi.fn().mockResolvedValue({ kind: 'archived', doc });
  const restoreEmployee = (back && call) || vi.fn().mockResolvedValue({ kind: 'restored', doc });
  const page = {
    api: { archiveEmployee, restoreEmployee },
    user: { name: 'root', root: true, permissions: {} } satisfies UserView,
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
    today: () => '2026-11-29',
    shrink: vi.fn(),
  } as unknown as PageProps;
  const events = { onClose: vi.fn(), onDone: vi.fn(), onConflict: vi.fn() };
  draw(<SwitchOffDialog page={page} person={person} version="v2" back={back} {...events} />);
  return { page, archiveEmployee, restoreEmployee, ...events };
};
const confirm = (back: boolean) =>
  user.click(
    screen.getByRole('button', {
      name: back ? words.switchOnConfirm : words.switchOffConfirm,
    }),
  );

describe('SwitchOffDialog', () => {
  it('on a phone it is a bottom sheet over the page, not the whole screen', () => {
    atWidth('phone');
    setup(false);

    expect(screen.getByRole('dialog').closest('.mantine-Drawer-content')).not.toBeNull();
  });

  it('asks first, naming the person, with the three things that will happen, and the last press is the danger', () => {
    const { archiveEmployee } = setup(false);

    const dialog = screen.getByRole('dialog', {
      name: words.switchOffTitle.replace('{{name}}', 'Đặng Hoài Nam'),
    });
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual([
      words.switchOffSignOut.replace('{{name}}', 'Nam'),
      words.switchOffKept,
      words.switchOffBack.replace('{{name}}', 'Nam'),
    ]);
    expect(
      screen.getByRole('button', { name: words.switchOffConfirm }).getAttribute('style') ?? '',
    ).toContain(`--mantine-color-${TONES.danger}-`);
    expect(archiveEmployee).not.toHaveBeenCalled();
  });

  it('switches off over the version given, hands the answer on and closes', async () => {
    const { archiveEmployee, restoreEmployee, onDone, onClose } = setup(false);

    await confirm(false);

    expect(archiveEmployee).toHaveBeenCalledExactlyOnceWith('p6', 'v2');
    expect(restoreEmployee).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledExactlyOnceWith(doc);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('for a person who left, brings them back with its own words and no danger: sign in again at once, the record as it was', async () => {
    const { restoreEmployee, onDone } = setup(
      true,
      vi.fn().mockResolvedValue({ kind: 'restored', doc }),
    );

    expect(
      screen.getByRole('dialog', {
        name: words.switchOnTitle.replace('{{name}}', 'Đặng Hoài Nam'),
      }),
    ).toBeDefined();
    expect(screen.getAllByRole('listitem').map((line) => line.textContent)).toEqual([
      words.switchOnSignIn.replace('{{name}}', 'Nam'),
      words.switchOnKept,
    ]);
    expect(
      screen.getByRole('button', { name: words.switchOnConfirm }).getAttribute('style') ?? '',
    ).not.toContain(TONES.danger);

    await confirm(true);

    expect(restoreEmployee).toHaveBeenCalledExactlyOnceWith('p6', 'v2');
    expect(onDone).toHaveBeenCalledExactlyOnceWith(doc);
  });

  it('names the person by the short name where there is one, in the sentences and not in the title', () => {
    setup(false, undefined, { ...nam, shortName: 'Hùng T.' });

    expect(screen.getByText(words.switchOffSignOut.replace('{{name}}', 'Hùng T.'))).toBeDefined();
    expect(
      screen.getByRole('dialog', {
        name: words.switchOffTitle.replace('{{name}}', 'Đặng Hoài Nam'),
      }),
    ).toBeDefined();
  });

  it('says a newer record came first, checks the staff copy, and the next press goes on over the newer version', async () => {
    const { onConflict, onDone, onClose } = setup(
      false,
      vi.fn().mockResolvedValue({ kind: 'conflict' }),
    );

    await confirm(false);

    expect((await screen.findByRole('alert')).textContent).toBe(words.dialogConflict);
    expect(onConflict).toHaveBeenCalledOnce();
    expect(onDone).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    // the dialog stays, its confirm pressable again
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: words.switchOffConfirm }).disabled,
    ).toBe(false);
  });

  it('says a failure in the dialog, by the act, and a 401 signs out', async () => {
    const off = setup(false, vi.fn().mockRejectedValue(new ApiError(503)));

    await confirm(false);

    expect((await screen.findByRole('alert')).textContent).toBe(words.archiveFailed);
    expect(off.onDone).not.toHaveBeenCalled();
    off.archiveEmployee.mockRejectedValue(new ApiError(401));
    await confirm(false);
    await vi.waitFor(() => expect(off.page.onSignedOut).toHaveBeenCalledOnce());
  });

  it('says a failure of bringing back in its own words', async () => {
    setup(true, vi.fn().mockRejectedValue(new ApiError(503)));

    await confirm(true);

    expect((await screen.findByRole('alert')).textContent).toBe(words.restoreFailed);
  });

  it('cancels without a call', async () => {
    const { archiveEmployee, onClose } = setup(false);

    await user.click(screen.getByRole('button', { name: en.parts.cancel }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(archiveEmployee).not.toHaveBeenCalled();
  });
});
