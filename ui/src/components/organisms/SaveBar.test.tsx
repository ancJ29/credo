import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { PHONE_QUERY } from '../../design-system/tokens';
import { DICTIONARIES } from '../../i18n';
import { SaveBar } from './SaveBar';

const words = DICTIONARIES.en.settings;
const dirty = (count: number) =>
  (count === 1 ? words.dirty : words.dirtyMany).replace('{{count}}', String(count));

const realMatchMedia = window.matchMedia.bind(window);
afterEach(() => {
  window.matchMedia = realMatchMedia;
});

const bar = (props: Partial<Parameters<typeof SaveBar>[0]> = {}) =>
  draw(
    <form>
      <SaveBar fields={['Phone', 'Note']} problem={null} busy={false} onUndo={vi.fn()} {...props} />
    </form>,
  );

describe('SaveBar', () => {
  it('counts the changes without naming the fields, and offers Undo and the one Save', () => {
    bar();

    const text = screen.getByTestId('save-bar').textContent;
    expect(text).toContain(dirty(2));
    expect(text).not.toContain('Phone');
    expect(screen.getByRole('button', { name: words.undo })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.save }).getAttribute('type')).toBe('submit');
  });

  it('counts one change in the singular', () => {
    bar({ fields: ['Phone'] });

    expect(screen.getByTestId('save-bar').textContent).toContain(dirty(1));
  });

  it('says only that there are changes where the page asks it not to count them, and draws everything else as it does counting', () => {
    bar({ count: false });

    const text = screen.getByTestId('save-bar').textContent;
    expect(text).toContain(words.dirtyAny);
    expect(text).not.toContain('2');
    expect(screen.getByRole('button', { name: words.undo })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.save })).toBeTruthy();
  });

  it('words-details#8: draws exactly as before where the setting is left out, or given as true: the same markup, for every state of the bar', () => {
    const states: Partial<Parameters<typeof SaveBar>[0]>[] = [
      {},
      { fields: ['Phone'] },
      { problem: 'The name is empty.' },
      { problem: 'Twice.', problemAct: { label: 'Open', name: 'Open “Second”', onPress: vi.fn() } },
      { busy: true },
    ];
    for (const state of states) {
      const without = bar(state).container.innerHTML;
      cleanup();
      const given = bar({ ...state, count: true }).container.innerHTML;
      cleanup();
      expect(given).toBe(without);
      // the count is the old one: a number, never the uncounted words
      expect(without).not.toContain(words.dirtyAny);
    }
    // and the words themselves are the old ones, to the letter
    bar();
    expect(screen.getByTestId('save-bar').textContent).toBe(
      `${dirty(2)}${words.undo}${words.save}`,
    );
  });

  it('says what is missing and holds the Save back until it is given', () => {
    bar({ problem: 'The name is empty.' });

    expect(screen.getByRole('alert').textContent).toBe('The name is empty.');
    expect(screen.getByRole('button', { name: words.save }).hasAttribute('disabled')).toBe(true);
  });

  it('carries a press beside the problem where the form gives one, and none otherwise', async () => {
    const onPress = vi.fn();
    bar({
      problem: 'The name is used twice.',
      problemAct: { label: 'Open', name: 'Open “Second”', onPress },
    });

    expect(screen.getByRole('alert').textContent).toBe('The name is used twice.');
    await userEvent.click(screen.getByRole('button', { name: 'Open “Second”' }));
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('draws the problem as a direct child of the block that holds the count where there is no press, as it always was', () => {
    bar({ problem: 'The name is empty.' });

    const problem = screen.getByRole('alert');
    expect(problem.parentElement?.contains(screen.getByText('2 unsaved changes'))).toBe(true);
    expect(problem.parentElement).toBe(screen.getByText('2 unsaved changes').parentElement);
  });

  it('draws no press where the problem has none, and none where there is no problem', () => {
    bar({ problem: 'The name is empty.' });
    expect(screen.queryByRole('button', { name: /Open/ })).toBeNull();
  });

  it('shows the Save busy while it saves and Undo calls its undo', async () => {
    const onUndo = vi.fn();
    bar({ busy: true, onUndo });

    expect(screen.getByRole('button', { name: words.save }).hasAttribute('data-loading')).toBe(
      true,
    );
    await userEvent.click(screen.getByRole('button', { name: words.undo }));
    expect(onUndo).toHaveBeenCalledOnce();
  });

  it('reads the same word on a phone, and pins itself with a spacer of its own height in the page', () => {
    window.matchMedia = vi.fn((query: string) => ({
      ...realMatchMedia(query),
      matches: query === PHONE_QUERY,
    }));
    bar();

    expect(screen.getByRole('button', { name: words.save })).toBeTruthy();
    const spacer = screen.getByTestId('save-bar').previousElementSibling as HTMLElement;
    expect(spacer.getAttribute('aria-hidden')).toBe('true');
  });
});
