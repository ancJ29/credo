import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const card = () => screen.findByRole('link', { name: new RegExp(words.settings.group.stock.name) });

beforeEach(hideByWidthNow);

describe('Settings › Tồn kho', () => {
  it('has a card of its own right after Giá bán that says whether inventory is on', async () => {
    atWidth('wide');
    const on = openApp('/settings', { language: 'vi' });
    await card();
    const links = screen.getAllByRole('link').map((link) => link.textContent ?? '');
    const at = (name: string) => links.findIndex((text) => text.startsWith(name));
    expect(at(words.settings.group.stock.name)).toBe(at(words.settings.group.prices.name) + 1);
    expect((await card()).textContent).toContain(words.settings.stock.on);
    on.unmount();

    openApp('/settings', { language: 'vi', stock: 'off' });
    expect((await card()).textContent).toContain(words.settings.stock.off);
  });

  it('draws its one switch on, turns it off, marks it edited and saves it by the config’s own save', async () => {
    atWidth('wide');
    const drawn = openApp('/settings/stock', { language: 'vi' });

    const switchBox = await screen.findByRole('switch', { name: words.settings.stock.switch });
    expect((switchBox as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByText(words.settings.edited)).toBeNull();
    await user.click(switchBox);
    expect((switchBox as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText(words.settings.edited)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    await waitFor(() => expect(drawn.api.saveConfig).toHaveBeenCalledOnce());
    const sent = drawn.api.saveConfig.mock.calls[0][0];
    expect(sent.stock).toBe(false);
    expect(await screen.findByRole('status')).toBeTruthy();
  });

  it('says its sentence as the row’s own words with the switch at the row’s end, under no section title', async () => {
    atWidth('wide');
    openApp('/settings/stock', { language: 'vi' });

    const switchBox = await screen.findByRole('switch', { name: words.settings.stock.switch });
    const row = screen.getByText(words.settings.stock.switch).closest('label')?.parentElement;
    expect(row?.lastElementChild?.contains(switchBox)).toBe(true);
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
  });

  it('reads a company that chose off as off, as a company made now is, and a company that chose nothing as on', async () => {
    atWidth('wide');
    const off = openApp('/settings/stock', { language: 'vi', stock: 'off' });
    const box = await screen.findByRole('switch', { name: words.settings.stock.switch });
    expect((box as HTMLInputElement).checked).toBe(false);
    off.unmount();

    const made = openApp('/settings/stock', { language: 'vi', firstSetup: 'off' });
    const starting = await screen.findByRole('switch', { name: words.settings.stock.switch });
    expect((starting as HTMLInputElement).checked).toBe(false);
    made.unmount();

    openApp('/settings/stock', { language: 'vi' });
    const none = await screen.findByRole('switch', { name: words.settings.stock.switch });
    expect((none as HTMLInputElement).checked).toBe(true);
  });
});
