import type { EmployeeDoc, UserView } from '@credo/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { ApiError } from '../api';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { CodeDialog } from './CodeDialog';

const en = DICTIONARIES.en;
const words = en.person;
const user = userEvent.setup({ delay: null });
const lan = { id: 'p1', name: 'Nguyễn Thị Lan', code: 'EMP-0001', shortName: 'Lan' };
const doc = { version: 'v2' } as EmployeeDoc;

const setup = (
  changeCode = vi.fn().mockResolvedValue({ kind: 'changed', doc }),
  holder: string | null = 'Lê Minh Châu',
) => {
  const page = {
    api: { changeCode },
    user: { name: 'root', root: true, permissions: {} } satisfies UserView,
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
    today: () => '2026-11-29',
    shrink: vi.fn(),
  } as unknown as PageProps;
  const events = { onClose: vi.fn(), onChanged: vi.fn(), onConflict: vi.fn() };
  const holderOf = vi.fn().mockReturnValue(holder);
  draw(<CodeDialog page={page} person={lan} version="v1" holderOf={holderOf} {...events} />);
  return { page, changeCode, holderOf, ...events };
};
const type = (text: string) => user.type(screen.getByLabelText(words.codeNew), text);
const change = () => user.click(screen.getByRole('button', { name: words.codeSet }));

describe('CodeDialog', () => {
  it('says first that the sign-in name changes too and the person is signed out, over the current code, read-only, and the new one’s box', () => {
    setup();

    expect(screen.getByRole('dialog', { name: new RegExp(words.codeTitle) })).toBeDefined();
    expect(screen.getByText(words.codeWarnTitle)).toBeDefined();
    expect(screen.getByText(words.codeWarn.replace('{{name}}', 'Lan'))).toBeDefined();
    // The current code is plain text under its label, not a box.
    expect(screen.getByText(words.codeCurrent)).toBeDefined();
    expect(screen.getByText('EMP-0001')).toBeDefined();
    expect(screen.queryByLabelText(words.codeCurrent)).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>(words.codeNew).value).toBe('');
  });

  it('changes the code over the version it was given, hands the answer on and closes', async () => {
    const { changeCode, onChanged, onClose } = setup();

    await type('nv-12');
    await change();

    expect(changeCode).toHaveBeenCalledExactlyOnceWith('p1', { version: 'v1', code: 'nv-12' });
    expect(onChanged).toHaveBeenCalledExactlyOnceWith(doc);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('presses “Change code” by Enter in its box', async () => {
    const { changeCode } = setup();

    await type('nv-12{Enter}');

    expect(changeCode).toHaveBeenCalledOnce();
  });

  it('refuses what is not a code at its field and calls nothing, until it fits', async () => {
    const { changeCode } = setup();

    await change();
    expect(screen.getByText(words.codeInvalid)).toBeDefined();
    await type('a');
    await change();
    expect(screen.getByText(words.codeInvalid)).toBeDefined();
    expect(changeCode).not.toHaveBeenCalled();
    await type('b');
    await change();
    expect(changeCode).toHaveBeenCalledOnce();
    expect(screen.queryByText(words.codeInvalid)).toBeNull();
  });

  it('refuses a code already taken at its field, naming whose it is by the staff copy, the code as the service keeps it', async () => {
    const { holderOf, onChanged, onClose } = setup(
      vi.fn().mockResolvedValue({ kind: 'taken' }),
      'Lê Minh Châu',
    );

    await type('emp-0003');
    await change();

    expect(
      await screen.findByText(
        words.codeTakenBy.replace('{{code}}', 'EMP-0003').replace('{{name}}', 'Lê Minh Châu'),
      ),
    ).toBeDefined();
    expect(holderOf).toHaveBeenCalledWith('EMP-0003');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onChanged).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    // what was typed is kept, and the next try clears the refusal
    expect(screen.getByLabelText<HTMLInputElement>(words.codeNew).value).toBe('emp-0003');
  });

  it('says today’s words for a taken code when the staff copy does not hold its holder', async () => {
    setup(vi.fn().mockResolvedValue({ kind: 'taken' }), null);

    await type('EMP-0003');
    await change();

    expect(await screen.findByText(words.codeTaken)).toBeDefined();
  });

  it('says a newer record came first, checks the staff copy and keeps the dialog for the next press', async () => {
    const { onConflict, onChanged, onClose } = setup(
      vi.fn().mockResolvedValue({ kind: 'conflict' }),
    );

    await type('nv-12');
    await change();

    expect((await screen.findByRole('alert')).textContent).toBe(words.dialogConflict);
    expect(onConflict).toHaveBeenCalledOnce();
    expect(onChanged).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText<HTMLInputElement>(words.codeNew).value).toBe('nv-12');
  });

  it('says a failure in the dialog and keeps what was typed, and a 401 signs out', async () => {
    const { page, changeCode } = setup(vi.fn().mockRejectedValue(new ApiError(503)));

    await type('nv-12');
    await change();

    expect((await screen.findByRole('alert')).textContent).toBe(words.codeFailed);
    expect(screen.getByLabelText<HTMLInputElement>(words.codeNew).value).toBe('nv-12');
    changeCode.mockRejectedValue(new ApiError(401));
    await change();
    await vi.waitFor(() => expect(page.onSignedOut).toHaveBeenCalledOnce());
  });

  it('clears a problem said before at the next press', async () => {
    const { changeCode } = setup(vi.fn().mockRejectedValue(new ApiError(503)));
    await type('nv-12');
    await change();
    await screen.findByRole('alert');
    changeCode.mockResolvedValue({ kind: 'changed', doc });

    await change();

    await vi.waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('cancels without a call', async () => {
    const { changeCode, onClose } = setup();

    await user.click(screen.getByRole('button', { name: en.parts.cancel }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(changeCode).not.toHaveBeenCalled();
  });
});
