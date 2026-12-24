import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { DeleteButton } from './DeleteButton';

const words = DICTIONARIES.en.setup;

describe('DeleteButton', () => {
  it('on a PC deletes at once, its words red and unfilled', async () => {
    const onDelete = vi.fn();
    draw(<DeleteButton name="Kho" label="Delete Kho" onDelete={onDelete} />);

    const button = screen.getByRole('button', { name: 'Delete Kho' });
    expect(button.getAttribute('data-meaning')).toBe('quietDanger');
    expect(button.getAttribute('data-variant')).toBe('subtle');
    await userEvent.click(button);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('keeps a word of its own, and is held while disabled', () => {
    draw(
      <DeleteButton
        name="Kho"
        label="Delete Kho"
        word="Remove option"
        disabled
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Delete Kho' }).disabled).toBe(
      true,
    );
    expect(screen.getByText('Remove option')).toBeDefined();
  });

  it('on a phone asks first, in a sheet that names what goes, and deletes only on the confirm', async () => {
    atWidth('phone');
    const onDelete = vi.fn();
    draw(<DeleteButton name="Kho" label="Delete Kho" onDelete={onDelete} />);

    await userEvent.click(screen.getByRole('button', { name: 'Delete Kho' }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.getByText(words.deleteTitle.replace('{{name}}', 'Kho'))).toBeDefined();
    expect(screen.getByText(words.deleteGone.replace('{{name}}', 'Kho'))).toBeDefined();

    await userEvent.click(screen.getByRole('button', { name: DICTIONARIES.en.parts.cancel }));
    expect(onDelete).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Delete Kho' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByText(words.deleteGone.replace('{{name}}', 'Kho'))).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Delete Kho' }));
    await userEvent.click(screen.getByRole('button', { name: words.remove }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('is a plain button, no red words, where what goes is an option or a row not saved yet', async () => {
    const onDelete = vi.fn();
    draw(<DeleteButton name="Kho" label="Delete Kho" plain onDelete={onDelete} />);

    const button = screen.getByRole('button', { name: 'Delete Kho' });
    expect(button.getAttribute('data-meaning')).toBe('other');
    await userEvent.click(button);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('on a phone, confirmed inside a form, deletes without submitting that form', async () => {
    atWidth('phone');
    const onDelete = vi.fn();
    const outer = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    draw(
      <form onSubmit={outer}>
        <DeleteButton name="Kho" label="Delete Kho" onDelete={onDelete} />
      </form>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Delete Kho' }));
    await userEvent.click(screen.getByRole('button', { name: words.remove }));

    expect(onDelete).toHaveBeenCalledOnce();
    expect(outer).not.toHaveBeenCalled();
  });
});
