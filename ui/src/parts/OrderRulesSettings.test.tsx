import type { ConfigDoc, TenantConfig } from '@credo/shared';
import { DEMO_CONFIG } from '@credo/shared/demo';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { OneSaveBar } from './OneSaveBar';
import { ORDER_RULES, OrderRulesSettings, SPEAK_RULES } from './OrderRulesSettings';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

describe('the company’s rules of an order, ticked in Settings', () => {
  it('saves the changed ticks alone in one write over the settings as they stand, says a newer change and reads it again', async () => {
    const pictures = { logo: null, 'logo-on-colour': null, 'tab-icon': null, 'app-icon': null };
    let held: ConfigDoc = { config: DEMO_CONFIG, version: 'v1', pictures };
    const save = vi.fn((config: TenantConfig) => {
      held = { ...held, config, version: 'v2' };
      return Promise.resolve({ kind: 'saved' as const, doc: held });
    });
    const onSaved = vi.fn(() => Promise.resolve());
    draw(
      <OneSaveBar>
        <OrderRulesSettings
          {...ORDER_RULES}
          readKey={['rules']}
          read={() => Promise.resolve(held)}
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

    const tomorrow = () =>
      screen.getByRole<HTMLInputElement>('checkbox', { name: words.orderRules.deliverTomorrow });
    expect((await late()).checked).toBe(false);
    expect(tomorrow().checked).toBe(false);
    await user.click(await late());
    await user.click(screen.getByRole('button', { name: words.settings.undo }));
    expect((await late()).checked).toBe(false);
    await user.click(await late());
    await user.click(tomorrow());
    await user.click(screen.getByRole('checkbox', { name: words.orderRules.rowGoods }));
    await press();
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(save.mock.calls).toEqual([
      [{ ...DEMO_CONFIG, owedLate: true, deliverTomorrow: true, rowGoods: true }, 'v1'],
    ]);
    expect(tomorrow().checked).toBe(true);
    expect(onSaved).toHaveBeenCalledTimes(1);

    // someone else moved the same rule meanwhile
    held = { ...held, config: DEMO_CONFIG, version: 'v3' };
    await user.click(await late());
    await press();
    expect(await screen.findByText(words.setup.conflict)).toBeTruthy();
    expect(save).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
    expect((await late()).checked).toBe(false);
  });

  it('says under the tick of orders with no products that they move no stock, where the company keeps stock', async () => {
    for (const [stock, shown] of [
      [true, 1],
      [false, 0],
    ] as const) {
      const config = { ...DEMO_CONFIG, stock };
      draw(
        <OneSaveBar>
          <OrderRulesSettings
            {...ORDER_RULES}
            readKey={['rules', String(stock)]}
            read={() => Promise.resolve({ config, version: 'v1' } as ConfigDoc)}
            save={() => new Promise(() => undefined)}
            onSignedOut={() => undefined}
          />
        </OneSaveBar>,
        'vi',
      );
      await screen.findByRole('checkbox', { name: words.orderRules.orderByMessage });
      expect(screen.queryAllByText(words.orderRules.orderByMessageStock)).toHaveLength(shown);
      cleanup();
    }
  });

  it('draws the tick of speaking what the customer sent only where orders take a message, saying what goes out', async () => {
    const pictures = { logo: null, 'logo-on-colour': null, 'tab-icon': null, 'app-icon': null };
    for (const orderByMessage of [false, true]) {
      const config = { ...DEMO_CONFIG, orderByMessage };
      const save = vi.fn((next: TenantConfig) =>
        Promise.resolve({
          kind: 'saved' as const,
          doc: { config: next, version: 'v2', pictures },
        }),
      );
      const read = vi.fn(() => Promise.resolve({ config, version: 'v1', pictures }));
      draw(
        <OneSaveBar>
          <OrderRulesSettings
            {...SPEAK_RULES}
            readKey={['speak', String(orderByMessage)]}
            read={read}
            save={save}
            onSignedOut={() => undefined}
          />
        </OneSaveBar>,
        'vi',
      );
      await waitFor(() => expect(read).toHaveBeenCalled());
      if (!orderByMessage) {
        await act(() => Promise.resolve());
        expect(screen.queryByRole('checkbox')).toBeNull();
        cleanup();
        continue;
      }
      await user.click(
        await screen.findByRole('checkbox', { name: words.orderRules.speakMessage }),
      );
      expect(screen.getByText(words.speakSetting.hint)).toBeTruthy();
      await user.click(screen.getByRole('button', { name: words.settings.save }));
      await waitFor(() =>
        expect(save.mock.calls).toEqual([[{ ...config, speakMessage: true }, 'v1']]),
      );
    }
  });
});
