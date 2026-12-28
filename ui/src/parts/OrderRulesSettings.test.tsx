import type { ConfigDoc, TenantConfig } from '@credo/shared';
import { DEMO_CONFIG } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { OneSaveBar } from './OneSaveBar';
import { ORDER_RULES, OrderRulesSettings } from './OrderRulesSettings';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

describe('the company’s rules of an order, ticked in Settings', () => {
  it('saves the changed ticks alone in one write over the settings as they stand, says a newer change and reads it again', async () => {
    let held: ConfigDoc = { config: DEMO_CONFIG, version: 'v1' };
    const save = vi.fn(async (config: TenantConfig) => {
      held = { config, version: 'v2' };
      return { kind: 'saved' as const, doc: held };
    });
    const onSaved = vi.fn(async () => undefined);
    draw(
      <OneSaveBar>
        <OrderRulesSettings
          {...ORDER_RULES}
          readKey={['rules']}
          read={async () => held}
          save={save}
          onSaved={onSaved}
          onSignedOut={() => undefined}
        />
      </OneSaveBar>,
      'vi',
    );
    const late = () =>
      screen.findByRole<HTMLInputElement>('checkbox', { name: words.orderRules.owedLate });
    const press = () => user.click(screen.getByRole('button', { name: words.settings.save }));

    expect((await late()).checked).toBe(false);
    await user.click(await late());
    await user.click(screen.getByRole('button', { name: words.settings.undo }));
    expect((await late()).checked).toBe(false);
    await user.click(await late());
    await press();
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(save.mock.calls).toEqual([[{ ...DEMO_CONFIG, owedLate: true }, 'v1']]);
    expect(onSaved).toHaveBeenCalledTimes(1);

    // someone else moved the same rule meanwhile
    held = { config: DEMO_CONFIG, version: 'v3' };
    await user.click(await late());
    await press();
    expect(await screen.findByText(words.setup.conflict)).toBeTruthy();
    expect(save).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
    expect((await late()).checked).toBe(false);
  });
});
