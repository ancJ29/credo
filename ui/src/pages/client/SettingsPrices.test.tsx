import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const card = () =>
  screen.findByRole('link', { name: new RegExp(words.settings.group.prices.name) });

beforeEach(hideByWidthNow);

describe('Settings › Giá bán', () => {
  it('has a card of its own under Operations that says what is set now: required, optional or not chosen', async () => {
    atWidth('wide');
    const required = openApp('/settings', { language: 'vi' });
    expect((await card()).textContent).toContain(words.settings.prices.required);
    required.unmount();

    openApp('/settings', { language: 'vi', prices: 'off' });
    expect((await card()).textContent).toContain(words.settings.prices.optional);
  });

  it('draws its one switch on, turns it off, marks it edited and saves the choice by the config’s own save', async () => {
    atWidth('wide');
    const drawn = openApp('/settings/prices', { language: 'vi' });

    const switchBox = await screen.findByRole('switch', { name: words.settings.prices.switch });
    expect((switchBox as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByText(words.settings.edited)).toBeNull();
    await user.click(switchBox);
    expect((switchBox as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText(words.settings.edited)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    await waitFor(() => expect(drawn.api.saveConfig).toHaveBeenCalledOnce());
    expect(drawn.api.saveConfig.mock.calls[0][0].prices).toBe(false);
    expect(await screen.findByRole('status')).toBeTruthy();
  });

  it('says its sentence as the row’s own words with the switch at the row’s end, under no section title', async () => {
    atWidth('wide');
    openApp('/settings/prices', { language: 'vi' });

    const switchBox = await screen.findByRole('switch', { name: words.settings.prices.switch });
    const row = screen.getByText(words.settings.prices.switch).closest('label')?.parentElement;
    expect(row?.lastElementChild?.contains(switchBox)).toBe(true);
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
  });

  it('reads a company that has chosen nothing as on, and says "not chosen" on its card', async () => {
    atWidth('wide');
    const landing = openApp('/settings', { language: 'vi', firstSetup: 'off' });
    expect((await card()).textContent).toContain(words.settings.prices.unset);
    landing.unmount();

    openApp('/settings/prices', { language: 'vi', firstSetup: 'off' });
    const switchBox = await screen.findByRole('switch', { name: words.settings.prices.switch });
    expect((switchBox as HTMLInputElement).checked).toBe(true);
  });
});
