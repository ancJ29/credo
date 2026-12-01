import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { RenamePasskeyDialog } from './RenamePasskeyDialog';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });

const setup = (name: string | null, save = vi.fn().mockResolvedValue(undefined)) => {
  const onClose = vi.fn();
  draw(<RenamePasskeyDialog name={name} subject="Mac · Chrome" save={save} onClose={onClose} />);
  return { save, onClose };
};
const box = () =>
  screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(words.passkey.renameLabel) });
const press = (name: string) => user.click(screen.getByRole('button', { name }));

describe('the dialog that renames a passkey', () => {
  it('holds the name the key has, says which key it renames, and keeps a new name trimmed by the BFF, closing once it is kept', async () => {
    const { save, onClose } = setup('Mac · Chrome');

    expect(box().value).toBe('Mac · Chrome');
    expect(box().maxLength).toBe(40);
    expect(screen.getByText('Mac · Chrome', { selector: 'span' })).toBeTruthy();
    expect(screen.getByText(words.passkey.renameHint)).toBeTruthy();
    await user.clear(box());
    await user.type(box(), 'Work laptop');
    await press(words.parts.save);

    expect(save).toHaveBeenCalledExactlyOnceWith('Work laptop');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('starts empty for a key with no name, and refuses an empty or blank name at the field, sending nothing', async () => {
    const { save, onClose } = setup(null);

    expect(box().value).toBe('');
    await press(words.parts.save);
    expect(await screen.findByText(words.passkey.renameEmpty)).toBeTruthy();
    await user.type(box(), '   ');
    await press(words.parts.save);

    expect(save).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('says a failure inside the dialog, stays open on what was typed, and clears it on the next try', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(undefined);
    const { onClose } = setup('Mac', save);

    await press(words.parts.save);
    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.renameFailed);
    expect(box().value).toBe('Mac');
    expect(onClose).not.toHaveBeenCalled();
    await press(words.parts.save);

    expect(save).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByText(words.passkey.renameFailed)).toBeNull();
  });

  it('leaves at Cancel with nothing sent', async () => {
    const { save, onClose } = setup('Mac');

    await press(words.parts.cancel);

    expect(onClose).toHaveBeenCalledOnce();
    expect(save).not.toHaveBeenCalled();
  });
});
