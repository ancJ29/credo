import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../tests/open';
import { SLOW } from '../../tests/wait';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const box = (n: number) =>
  screen.getByRole<HTMLInputElement>('textbox', {
    name: words.reasons.box.replace('{{n}}', String(n)),
  });
const boxes = () => screen.queryAllByRole('textbox', { name: /^Reason \d/ });
const press = (name: string) => user.click(screen.getByRole('button', { name }));
const save = () => press(words.settings.save);
/** The orders' settings, once the list of why an order is cancelled is drawn. */
async function opened(options: Parameters<typeof openApp>[1] = {}) {
  const app = openApp('/settings/orders', options);
  await screen.findByRole('textbox', { name: words.reasons.box.replace('{{n}}', '1') });
  return app;
}

describe('the reasons a company offers', () => {
  it(
    'saves the list as typed, a box added and one removed, the empty ones left out, and Undo takes a change back',
    SLOW,
    async () => {
      const { api } = await opened();
      const first = box(1).value;
      const count = boxes().length;

      await user.clear(box(1));
      await user.type(box(1), 'Changed my mind');
      await press(words.settings.undo);
      expect(box(1).value).toBe(first);
      expect(api.saveConfig).not.toHaveBeenCalled();

      await user.clear(box(1));
      await user.type(box(1), '  Changed my mind ');
      await press(words.reasons.remove.replace('{{n}}', '2'));
      await press(words.reasons.add);
      await press(words.reasons.add);
      await user.type(box(count + 1), 'Too late');
      const typed = boxes()
        .map((one) => (one as HTMLInputElement).value.trim())
        .filter(Boolean);
      await save();

      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      expect(typed[0]).toBe('Changed my mind');
      expect((await api.getConfig()).config.cancelReasons).toEqual(typed);
    },
  );

  it('stores a list with every reason removed as none', SLOW, async () => {
    const { api } = await opened();

    while (boxes().length > 0) await press(words.reasons.remove.replace('{{n}}', '1'));
    await save();

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect((await api.getConfig()).config.cancelReasons).toEqual([]);
  });

  it('sends nothing while two boxes say one reason, and says so at the second', SLOW, async () => {
    const { api } = await opened();
    await user.clear(box(2));
    await user.type(box(2), box(1).value);

    await save();

    const line = screen.getByText(words.reasons.twice);
    expect(box(2).getAttribute('aria-describedby')?.split(' ')).toContain(line.id);
    expect(api.saveConfig).not.toHaveBeenCalled();
  });

  it(
    'keeps what was typed where the save is over a newer one, and reads it again at the press',
    SLOW,
    async () => {
      await opened({ cue: 'saveConfig:409' });
      const first = box(1).value;
      await user.clear(box(1));
      await user.type(box(1), 'Changed my mind');

      await save();

      expect(await screen.findByText(words.setup.conflict)).toBeTruthy();
      expect(box(1).value).toBe('Changed my mind');
      await press(words.setup.conflictReload);
      await waitFor(() => expect(box(1).value).toBe(first));
      expect(screen.queryByText(words.setup.conflict)).toBeNull();
    },
  );
});
