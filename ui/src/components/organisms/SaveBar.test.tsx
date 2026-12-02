import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { PHONE_QUERY } from '../../design-system/tokens';
import { SaveBar } from './SaveBar';

const realMatchMedia = window.matchMedia.bind(window);
afterEach(() => {
  window.matchMedia = realMatchMedia;
});

const bar = (props: Partial<Parameters<typeof SaveBar>[0]> = {}) =>
  draw(
    <form>
      <SaveBar
        subject="Nguyen Thi Lan"
        fields={['Phone', 'Note']}
        problem={null}
        busy={false}
        onUndo={vi.fn()}
        {...props}
      />
    </form>,
  );

describe('SaveBar', () => {
  it('counts the changes, names the subject and the fields, and offers Undo and the one Save', () => {
    bar();

    expect(screen.getByTestId('save-bar').textContent).toContain(
      '2 unsaved changes in Nguyen Thi Lan: Phone, Note',
    );
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save changes' }).getAttribute('type')).toBe(
      'submit',
    );
  });

  it('counts one change in the singular', () => {
    bar({ fields: ['Phone'] });

    expect(screen.getByTestId('save-bar').textContent).toContain(
      '1 unsaved change in Nguyen Thi Lan: Phone',
    );
  });

  it('says what is missing and holds the Save back until it is given', () => {
    bar({ problem: 'The name is empty.' });

    expect(screen.getByText('The name is empty.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('shows the Save busy while it saves and Undo calls its undo', async () => {
    const onUndo = vi.fn();
    bar({ busy: true, onUndo });

    expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('data-loading')).toBe(
      true,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledOnce();
  });

  it('reads the same word on a phone, and pins itself with a spacer of its own height in the page', () => {
    window.matchMedia = vi.fn((query: string) => ({
      ...realMatchMedia(query),
      matches: query === PHONE_QUERY,
    }));
    bar();

    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
    const spacer = screen.getByTestId('save-bar').previousElementSibling as HTMLElement;
    expect(spacer.getAttribute('aria-hidden')).toBe('true');
  });
});
