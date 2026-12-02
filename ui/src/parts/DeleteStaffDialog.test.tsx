import type { UserView } from '@credo/shared';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { ApiError } from '../api';
import { TONES } from '../design-system/tokens';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { DeleteStaffDialog } from './DeleteStaffDialog';

const words = DICTIONARIES.en.person;
const user = userEvent.setup({ delay: null });
const nam = {
  id: 'p6',
  name: 'Đặng Hoài Nam',
  shortName: undefined,
  code: 'EMP-0006',
  archived: false,
};

const setup = (call = vi.fn().mockResolvedValue({ kind: 'deleted' }), person = nam) => {
  const page = {
    api: { deleteEmployee: call },
    user: { name: 'root', root: true, permissions: {} } satisfies UserView,
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
    today: () => '2026-11-30',
    shrink: vi.fn(),
  } as unknown as PageProps;
  const events = { onClose: vi.fn(), onDeleted: vi.fn(), onConflict: vi.fn() };
  draw(<DeleteStaffDialog page={page} person={person} version="v2" {...events} />);
  return { call, ...events };
};
const press = () => screen.getByRole('button', { name: words.delete });
const type = (text: string) => user.type(screen.getByLabelText(words.deleteCodeLabel), text);

describe('DeleteStaffDialog', () => {
  it('names the person and the code, says what goes and what stays, and the red button is off until the code is typed', () => {
    const { call } = setup();

    const dialog = screen.getByRole('dialog', {
      name: new RegExp(words.deleteTitle.replace('{{name}}', 'Đặng Hoài Nam')),
    });
    expect(within(dialog).getByText('EMP-0006')).toBeTruthy();
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual([
      words.deleteGone.replace('{{name}}', 'Nam'),
      words.switchOffSignOut.replace('{{name}}', 'Nam'),
      words.deleteKept.replace('{{name}}', 'Nam').replace('{{code}}', 'EMP-0006'),
      words.deleteUndone,
    ]);
    expect(press().hasAttribute('disabled')).toBe(true);
    expect(press().getAttribute('style') ?? '').toContain(`--mantine-color-${TONES.danger}-`);
    expect(call).not.toHaveBeenCalled();
  });

  it('for a locked person drops the sign-out line and the advice to lock, and still says it cannot be undone', () => {
    setup(undefined, { ...nam, archived: true });

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual([
      words.deleteGone.replace('{{name}}', 'Nam'),
      words.deleteKept.replace('{{name}}', 'Nam').replace('{{code}}', 'EMP-0006'),
      words.deleteUndoneLocked,
    ]);
  });

  it('turns on for the code in any case with spaces round it, and a wrong code leaves it off', async () => {
    setup();

    await type('emp-0007');
    expect(press().hasAttribute('disabled')).toBe(true);
    await user.clear(screen.getByLabelText(words.deleteCodeLabel));
    await type('  emp-0006 ');
    expect(press().hasAttribute('disabled')).toBe(false);
  });

  it('deletes over the version given, then hands on and does not close itself', async () => {
    const { call, onDeleted } = setup();

    await type('EMP-0006');
    await user.click(press());

    expect(call).toHaveBeenCalledExactlyOnceWith('p6', 'v2');
    expect(onDeleted).toHaveBeenCalledOnce();
  });

  it('says a newer record came first, checks the copy, and the next press goes over it', async () => {
    const { call, onConflict, onDeleted } = setup(
      vi.fn().mockResolvedValueOnce({ kind: 'conflict' }).mockResolvedValue({ kind: 'deleted' }),
    );

    await type('EMP-0006');
    await user.click(press());

    expect((await screen.findByRole('alert')).textContent).toBe(words.dialogConflict);
    expect(onConflict).toHaveBeenCalledOnce();
    expect(onDeleted).not.toHaveBeenCalled();
    await user.click(press());
    expect(call).toHaveBeenCalledTimes(2);
    expect(onDeleted).toHaveBeenCalledOnce();
  });

  it('says so in the dialog when the delete fails, and stays open', async () => {
    const { onDeleted, onClose } = setup(vi.fn().mockRejectedValue(new ApiError(503)));

    await type('EMP-0006');
    await user.click(press());

    expect((await screen.findByRole('alert')).textContent).toBe(words.deleteFailed);
    expect(onDeleted).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('cancels with no call, and Enter before the code matches does nothing', async () => {
    const { call, onClose } = setup();

    await type('EMP-{Enter}');
    expect(call).not.toHaveBeenCalled();
    // a submit that gets past the off button (the browser's own Enter does not) is refused too
    fireEvent.submit(screen.getByLabelText(words.deleteCodeLabel).closest('form')!);
    expect(call).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: DICTIONARIES.en.parts.cancel }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
