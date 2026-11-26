import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en.settings;
const dirty = (group: string) => words.dirty.replace('{{group}}', group);

describe('the walk’s settings steps, replayed on the real router and the fake', () => {
  it('23 to 25: the root opens the list, a group, the save bar and a group still to come, and Undo takes a change back', async () => {
    openApp('/settings', { language: 'en' });
    // the walk's finders: the list by its links, the bar by its words, a group by its heading
    const list = within(await screen.findByRole('navigation', { name: words.title }));
    expect(list.getAllByRole('link')).toHaveLength(7);

    await userEvent.click(list.getByRole('link', { name: new RegExp(words.group.branding.name) }));
    await screen.findByRole('heading', { level: 3, name: words.group.branding.name });
    await userEvent.type(screen.getByLabelText(words.description), 'Vật liệu xây dựng');
    expect(screen.getByText(dirty(words.group.branding.name))).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.undo }));
    expect(screen.queryByTestId('save-bar')).toBeNull();

    await userEvent.click(list.getByRole('link', { name: new RegExp(words.group.staff.name) }));
    await screen.findByRole('heading', { level: 3, name: words.group.staff.name });
    expect(screen.getByText(words.comingTitle)).toBeTruthy();
  });

  it('a group saved from the bar tells which group it saved, and the app wears the change', async () => {
    openApp('/settings/branding', { language: 'en' });

    await userEvent.type(await screen.findByLabelText(words.description), 'Vật liệu');
    await userEvent.click(screen.getByRole('button', { name: words.save }));

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        words.savedGroup.replace('{{group}}', words.group.branding.name),
      ),
    );
    expect(screen.queryByTestId('save-bar')).toBeNull();
  });

  it('an unsaved group asks before another is opened, and Save, then switch saves it and goes on', async () => {
    openApp('/settings/branding', { language: 'en' });
    await userEvent.type(await screen.findByLabelText(words.description), 'Vật liệu');

    await userEvent.click(
      screen.getByRole('link', { name: new RegExp(words.group.languages.name) }),
    );
    await userEvent.click(await screen.findByRole('button', { name: words.leaveSave }));

    await screen.findByLabelText(words.defaultLanguage);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
