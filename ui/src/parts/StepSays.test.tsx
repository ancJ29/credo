import { PAGE_BEHIND } from '@credo/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import type { Outcome } from '../useSave';
import { StepSays } from './StepSays';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

type Props = Parameters<typeof StepSays<string>>[0];
const says = (outcome: Outcome<string>, more: Partial<Props> = {}) =>
  draw(
    <StepSays save={{ outcome }} failed="Không xong." forbidden="Không được phép." {...more} />,
    'vi',
  );

describe('what an act left', () => {
  it('says nothing for none, the act’s own sentence for a failure or a refusal of the right', () => {
    const none = says(null);
    expect(screen.queryByRole('alert')).toBeNull();
    none.unmount();

    const failed = says({ kind: 'failed' });
    expect(screen.getByRole('alert').textContent).toContain('Không xong.');
    failed.unmount();

    says({ kind: 'forbidden' });
    expect(screen.getByRole('alert').textContent).toContain('Không được phép.');
  });

  it('says what the server’s refusal marked: a page too old to save says reload', () => {
    says({ kind: 'failed', detail: PAGE_BEHIND });
    expect(screen.getByRole('alert').textContent).toContain(words.newVersion.failed);
  });

  it('at the press that shows theirs, clears the message, closes the window and hands the newer record over', async () => {
    const [clear, onClose, onTheirs] = [vi.fn(), vi.fn(), vi.fn()];
    says(null, {
      save: { outcome: { kind: 'conflict', current: 'theirs' }, clear },
      onClose,
      onTheirs,
    });

    await user.click(screen.getByRole('button', { name: words.orders.showTheirs }));

    expect(clear).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
    expect(onTheirs).toHaveBeenCalledExactlyOnceWith('theirs');
  });

  it('hands nothing over where the refusal carried no record, and takes a record’s own words', async () => {
    const [clear, onTheirs] = [vi.fn(), vi.fn()];
    says(null, {
      save: { outcome: { kind: 'conflict', current: null }, clear },
      onTheirs,
      words: { conflict: 'Đã khác.', reload: 'Xem lại' },
    });
    expect(screen.getByText('Đã khác.')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Xem lại' }));

    expect(onTheirs).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });
});
