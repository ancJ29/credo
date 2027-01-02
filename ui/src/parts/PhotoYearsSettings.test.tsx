import type { ConfigDoc, TenantConfig } from '@credo/shared';
import { DEMO_CONFIG } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { OneSaveBar } from './OneSaveBar';
import { PhotoYearsSettings } from './PhotoYearsSettings';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

describe('how long a company keeps its photos, chosen in Settings', () => {
  it('keeps them for ever until a time is chosen, says what a shorter time deletes, and holds nothing once for ever is chosen again', async () => {
    const pictures = { logo: null, 'logo-on-colour': null, 'tab-icon': null, 'app-icon': null };
    let held: ConfigDoc = { config: DEMO_CONFIG, version: 'v1', pictures };
    let at = 1;
    const save = vi.fn((config: TenantConfig) => {
      held = { ...held, config, version: `v${++at}` };
      return Promise.resolve({ kind: 'saved' as const, doc: held });
    });
    draw(
      <OneSaveBar>
        <PhotoYearsSettings
          readKey={['years']}
          read={() => Promise.resolve(held)}
          save={save}
          onSignedOut={() => undefined}
        />
      </OneSaveBar>,
      'vi',
    );
    const pill = (name: string) => screen.findByRole<HTMLButtonElement>('radio', { name });
    const chosen = async (name: string) => (await pill(name)).getAttribute('aria-checked');
    const press = () => user.click(screen.getByRole('button', { name: words.settings.save }));
    const warning = (time: string) => words.photoYears.warn.replace('{{time}}', time);
    const three = words.photoYears.years.replace('{{count}}', '3');

    expect(await chosen(words.photoYears.ever)).toBe('true');
    expect(screen.getByRole('radiogroup', { name: words.photoYears.what })).toBeTruthy();
    await user.click(await pill(three));
    expect(screen.getByText(warning(three))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.settings.undo }));
    expect(await chosen(words.photoYears.ever)).toBe('true');
    await user.click(await pill(three));
    await press();
    expect(save.mock.calls.at(-1)![0]).toEqual({ ...DEMO_CONFIG, photoYears: 3 });
    expect(await chosen(three)).toBe('true');
    expect(screen.queryByText(warning(three))).toBeNull();

    // longer deletes nothing more, shorter does
    await user.click(await pill(words.photoYears.years.replace('{{count}}', '5')));
    expect(screen.queryByText(/sẽ bị xóa/)).toBeNull();
    await user.click(await pill(words.photoYears.yearsOne));
    expect(screen.getByText(warning(words.photoYears.yearsOne))).toBeTruthy();

    await user.click(await pill(words.photoYears.ever));
    expect(screen.queryByText(/sẽ bị xóa/)).toBeNull();
    await press();
    expect(save.mock.calls.at(-1)![0]).not.toHaveProperty('photoYears');
  });
});
