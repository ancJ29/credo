import { ALL_SHOWN } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const card = () =>
  screen.findByRole('link', { name: new RegExp(`^${words.settings.group.reconcile.name}`) });

beforeEach(hideByWidthNow);

describe('Settings › Đối soát', () => {
  it('reconcile-toggle#5: has a card of its own right after Phiếu giao hàng that says whether reconciling is on', async () => {
    atWidth('wide');
    const on = openApp('/settings', { language: 'vi' });
    await card();
    const links = within(screen.getByRole('main'))
      .getAllByRole('link')
      .map((link) => link.textContent ?? '');
    const at = (name: string) => links.findIndex((text) => text.startsWith(name));
    expect(at(words.settings.group.reconcile.name)).toBe(
      at(words.settings.group.deliveries.name) + 1,
    );
    expect((await card()).textContent).toContain(words.settings.reconcile.on);
    on.unmount();

    openApp('/settings', { language: 'vi', reconcile: 'off' });
    expect((await card()).textContent).toContain(words.settings.reconcile.off);
  });

  it('reconcile-toggle#5: draws no card where credo closed the section', async () => {
    atWidth('wide');
    openApp('/settings', {
      language: 'vi',
      override: (spied, original) => {
        spied.getConfig.mockImplementation(async () => {
          const doc = await original.getConfig();
          return { ...doc, shown: { ...ALL_SHOWN, reconcile: false } };
        });
      },
    });
    await screen.findByRole('link', { name: new RegExp(`^${words.settings.group.prices.name}`) });
    expect(
      screen.queryByRole('link', { name: new RegExp(`^${words.settings.group.reconcile.name}`) }),
    ).toBeNull();
  });

  it('reconcile-toggle#5: draws its one switch on, turns it off, marks it edited and saves it by the config’s own save', async () => {
    atWidth('wide');
    const drawn = openApp('/settings/reconcile', { language: 'vi' });

    const switchBox = await screen.findByRole('switch', {
      name: words.settings.reconcile.switch,
    });
    expect((switchBox as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByText(words.settings.edited)).toBeNull();
    await user.click(switchBox);
    expect((switchBox as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText(words.settings.edited)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    await waitFor(() => expect(drawn.api.saveConfig).toHaveBeenCalledOnce());
    expect(drawn.api.saveConfig.mock.calls[0][0].reconcile).toBe(false);
    expect(await screen.findByRole('status')).toBeTruthy();
  });
});
