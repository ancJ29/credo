import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en.settings;
/** A group's card on the landing, by its address: the menu has links of the same names. */
const card = async (group: string) =>
  (await screen.findAllByRole('link', { name: new RegExp(`^${group}`) })).find((link) =>
    link.getAttribute('href')?.startsWith('/settings/'),
  )!;

/** Back to the landing: the page's back link, or the menu's own Settings, which goes to the same place. */
const toLanding = () => userEvent.click(screen.getAllByRole('link', { name: words.title })[0]);

describe('the walk’s settings steps, replayed on the real router and the fake', () => {
  it('23 to 25: the root opens the landing, a group, the save bar and a group still to come, and Undo takes a change back', async () => {
    openApp('/settings', { language: 'en' });
    // the walk's finders: the cards by their links, the bar by its words, a group by its heading
    await screen.findByRole('heading', { level: 2, name: words.title });

    await userEvent.click(await card(words.group.branding.name));
    await screen.findByRole('heading', {
      level: 2,
      name: words.titleIn.replace('{{group}}', words.group.branding.name),
    });
    await userEvent.type(screen.getByLabelText(words.description), 'Vật liệu xây dựng');
    expect(
      screen.getByText(
        words.dirty
          .replace('{{count}}', '1')
          .replace('{{group}}', words.group.branding.name)
          .replace('{{fields}}', words.description),
      ),
    ).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.undo }));
    expect(screen.queryByTestId('save-bar')).toBeNull();

    await toLanding();
    await userEvent.click(await card(words.group.orders.name));
    await screen.findByRole('heading', {
      level: 2,
      name: words.titleIn.replace('{{group}}', words.group.orders.name),
    });
    expect(
      screen.getByText(
        words.comingText.replace('{{group}}', words.group.orders.name.toLowerCase()),
      ),
    ).toBeTruthy();
  });

  it('a group saved from the bar says Saved by its title, and the bar goes', async () => {
    openApp('/settings/branding', { language: 'en' });

    await userEvent.type(await screen.findByLabelText(words.description), 'Vật liệu');
    await userEvent.click(screen.getByRole('button', { name: words.save }));

    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(words.savedMark));
    expect(screen.queryByTestId('save-bar')).toBeNull();
  });

  it('an unsaved group keeps its change while another is opened, and its card on the landing says so', async () => {
    openApp('/settings/branding', { language: 'en' });
    await userEvent.type(await screen.findByLabelText(words.description), 'Vật liệu');

    await toLanding();
    const branding = await card(words.group.branding.name);
    expect(within(branding).getByText(words.unsaved)).toBeTruthy();
    await userEvent.click(await card(words.group.languages.name));
    await screen.findByRole('combobox', { name: words.defaultLanguage });
    await toLanding();
    await userEvent.click(await card(words.group.branding.name));

    expect(screen.getByLabelText<HTMLInputElement>(words.description).value).toBe('Vật liệu');
    expect(screen.getByTestId('save-bar')).toBeTruthy();
  });
});
