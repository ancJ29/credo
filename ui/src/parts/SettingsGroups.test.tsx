import { NO_PICTURES, type TenantConfig } from '@credo/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { GROUP_IDS, PLANNED } from '../settingsGroups';
import { Settings } from './Settings';

const config: TenantConfig = {
  name: 'Minh Phát',
  colour: '#2f7d6d',
  whiteHeader: false,
  whiteMenu: false,
  menuIcons: false,
  languages: ['vi', 'en'],
  defaultLanguage: 'vi',
  formattedName: '',
  description: '',
};

type Props = Parameters<typeof Settings>[0];

const props = (more: Partial<Props> = {}): Props => ({
  status: 'ready',
  group: 'branding',
  config,
  outcome: null,
  saving: false,
  onSave: vi.fn(),
  onRetry: vi.fn(),
  onReload: vi.fn(),
  pictures: NO_PICTURES,
  onPicture: vi.fn(),
  pictureOutcome: null,
  ...more,
});

const words = DICTIONARIES.en.settings;
const wordsVi = DICTIONARIES.vi.settings;

/** Where the router stands, so a move the page makes can be read. */
function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}
const where = () => screen.getByTestId('where').textContent;

const page = (more: Partial<Props> = {}, language: 'en' | 'vi' = 'en') =>
  draw(
    <>
      <Settings {...props(more)} />
      <Where />
    </>,
    language,
  );
const list = () => within(screen.getByRole('navigation'));
const typeName = (text: string) =>
  userEvent.type(screen.getByLabelText(new RegExp(words.name)), text);

describe('the list of groups', () => {
  it('has two headings and a row a group, in order, each a link to its address, in both languages', () => {
    const { unmount } = page();
    const rows = () => list().getAllByRole('link');

    expect(list().getByText(words.groupsCompany)).toBeTruthy();
    expect(list().getByText(words.groupsOperations)).toBeTruthy();
    expect(rows().map((row) => row.getAttribute('href'))).toEqual(
      GROUP_IDS.map((id) => `/settings/${id}`),
    );
    expect(rows().map((row) => row.textContent)).toEqual([
      `${words.group.branding.name}Minh Phát · #2f7d6d`,
      `${words.group.languages.name}Tiếng Việt, English; default Tiếng Việt`,
      ...(['staff', 'orders', 'deliveries', 'customers', 'products'] as const).map(
        (id) => `${words.group[id].name}${words.coming}`,
      ),
    ]);
    unmount();

    page({}, 'vi');
    expect(rows()[0].textContent).toBe(`${wordsVi.group.branding.name}Minh Phát · #2f7d6d`);
    expect(list().getByText(wordsVi.groupsOperations)).toBeTruthy();
  });

  it('names a palette’s colour by the palette, and marks the open group', () => {
    page({ group: 'languages', config: { ...config, colour: '#3e618c' } });

    expect(list().getAllByRole('link')[0].textContent).toBe(
      `${words.group.branding.name}Minh Phát · ${words.palettes.steel}`,
    );
    expect(
      list()
        .getAllByRole('link')
        .filter((row) => row.getAttribute('aria-current') === 'true')
        .map((row) => row.getAttribute('href')),
    ).toEqual(['/settings/languages']);
  });

  it('a bare /settings opens the first group beside the list, with no back link', () => {
    page({ group: null });

    expect(list().getAllByRole('link')[0].getAttribute('aria-current')).toBe('true');
    expect(screen.getByLabelText(new RegExp(words.name))).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.groupsBack })).toBeNull();
  });

  it('a group has a link back to the list, for a phone', () => {
    page({ group: 'languages' });

    expect(screen.getByRole('link', { name: words.groupsBack }).getAttribute('href')).toBe(
      '/settings',
    );
  });

  it('a click on a clean group’s row goes there at once', async () => {
    page({ group: null });

    await userEvent.click(list().getByRole('link', { name: new RegExp(words.group.staff.name) }));

    expect(where()).toBe('/settings/staff');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('a group’s header and its placeholder', () => {
  it('a group still to come says so, with a dashed card for each planned section and no form', () => {
    page({ group: 'orders' });

    expect(screen.getByRole('heading', { level: 3, name: words.group.orders.name })).toBeTruthy();
    expect(screen.getByText(words.group.orders.line)).toBeTruthy();
    expect(screen.getByText(words.comingTitle)).toBeTruthy();
    expect(screen.getByText(words.comingText)).toBeTruthy();
    const cards = [...document.querySelectorAll('section')].map((card) => card.textContent);
    expect(cards).toHaveLength(PLANNED.orders.length);
    PLANNED.orders.forEach((card, at) =>
      expect(cards[at]).toContain(words.group.orders[card].title),
    );
    expect(screen.queryByRole('button', { name: words.save })).toBeNull();
    expect(screen.queryByRole('link', { name: DICTIONARIES.en.nav.staffSetup })).toBeNull();
  });

  it('Staff points to the page that holds its settings today, in both languages', () => {
    const { unmount } = page({ group: 'staff' });
    expect(screen.getByText(words.staffNow)).toBeTruthy();
    expect(
      screen.getByRole('link', { name: DICTIONARIES.en.nav.staffSetup }).getAttribute('href'),
    ).toBe('/staff-setup');
    unmount();

    page({ group: 'staff' }, 'vi');
    expect(screen.getByText(wordsVi.group.staff.roles.title)).toBeTruthy();
  });

  it('every planned section has its words in both dictionaries', () => {
    for (const [id, cards] of Object.entries(PLANNED))
      for (const card of cards)
        for (const dictionary of [words, wordsVi]) {
          const group = dictionary.group[id as keyof typeof PLANNED] as unknown as Record<
            string,
            { title: string; line: string }
          >;
          expect(group[card].title).not.toBe('');
          expect(group[card].line).not.toBe('');
        }
  });
});

describe('the save bar', () => {
  it('appears on a change with the group named, and Undo takes the change back', async () => {
    page();
    expect(screen.queryByTestId('save-bar')).toBeNull();

    await typeName('x');
    expect(
      within(screen.getByTestId('save-bar')).getByText(
        words.dirty.replace('{{group}}', words.group.branding.name),
      ),
    ).toBeTruthy();
    expect(
      list().getByRole('img', {
        name: words.dirty.replace('{{group}}', words.group.branding.name),
      }),
    ).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.undo }));

    expect(screen.queryByTestId('save-bar')).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>(new RegExp(words.name)).value).toBe('Minh Phát');
    expect(list().queryByRole('img')).toBeNull();
  });

  it('starts from what the mock drew typed in, over the stored settings, with the bar shown', () => {
    page({ typed: { ...config, name: 'Typed name' } });

    expect(screen.getByLabelText<HTMLInputElement>(new RegExp(words.name)).value).toBe(
      'Typed name',
    );
    expect(screen.getByTestId('save-bar')).toBeTruthy();
    expect(list().getAllByRole('link')[0].textContent).toContain('Minh Phát');
  });

  it('says why a group cannot be saved yet: a name, a language, or a colour with no word', async () => {
    const { unmount } = page();
    await userEvent.clear(screen.getByLabelText(new RegExp(words.name)));
    expect(within(screen.getByTestId('save-bar')).getByText(words.nameRequired)).toBeTruthy();
    expect(screen.getByRole('button', { name: words.save }).hasAttribute('disabled')).toBe(true);
    unmount();

    page({ group: 'languages' });
    await userEvent.click(screen.getByRole('checkbox', { name: 'Tiếng Việt' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'English' }));
    expect(within(screen.getByTestId('save-bar')).getByText(words.languagesRequired)).toBeTruthy();
  });

  it('Save sends the stored settings with only this group’s change, though another group was edited', async () => {
    const onSave = vi.fn();
    const { rerender } = draw(<Settings {...props({ onSave })} />);
    await typeName('x');

    rerender(<Settings {...props({ onSave, group: 'languages' })} />);
    await userEvent.selectOptions(screen.getByLabelText(words.defaultLanguage), 'en');
    await userEvent.click(screen.getByRole('button', { name: words.save }));

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ ...config, defaultLanguage: 'en' });
  });
});

describe('leaving a group with unsaved changes', () => {
  const dialog = () => within(screen.getByRole('dialog'));
  const toLanguages = () =>
    userEvent.click(list().getByRole('link', { name: new RegExp(words.group.languages.name) }));

  it('asks, and Stay keeps the page and what was typed', async () => {
    page();
    await typeName('x');

    await toLanguages();
    expect(dialog().getByText(words.leaveTitle)).toBeTruthy();
    expect(
      dialog().getByText(words.leaveText.replace('{{group}}', words.group.branding.name)),
    ).toBeTruthy();
    await userEvent.click(dialog().getByRole('button', { name: words.leaveStay }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(where()).toBe('/settings');
    expect(screen.getByLabelText<HTMLInputElement>(new RegExp(words.name)).value).toBe(
      'Minh Phátx',
    );
  });

  it('Discard goes on to the group and forgets the change', async () => {
    page();
    await typeName('x');

    await toLanguages();
    await userEvent.click(dialog().getByRole('button', { name: words.leaveDiscard }));

    expect(where()).toBe('/settings/languages');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByTestId('save-bar')).toBeNull();
  });

  it('Save, then switch sends the group’s change and goes on once it is saved', async () => {
    const onSave = vi.fn<Props['onSave']>();
    page({ onSave });
    await typeName('x');

    await toLanguages();
    await userEvent.click(dialog().getByRole('button', { name: words.leaveSave }));

    expect(onSave).toHaveBeenCalledExactlyOnceWith(
      { ...config, name: 'Minh Phátx' },
      expect.any(Function),
    );
    expect(where()).toBe('/settings');
    onSave.mock.calls[0][1]?.();
    expect(await screen.findByText('/settings/languages')).toBeTruthy();
  });

  it('a group that cannot be saved offers only Discard and Stay', async () => {
    page();
    await userEvent.clear(screen.getByLabelText(new RegExp(words.name)));

    await toLanguages();

    expect(dialog().getByRole('button', { name: words.leaveSave }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('the row of the group already open asks nothing', async () => {
    page();
    await typeName('x');

    await userEvent.click(
      list().getByRole('link', { name: new RegExp(words.group.branding.name) }),
    );

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('the back link of a phone asks too, and a clean one goes at once', async () => {
    const { unmount } = page({ group: 'languages' });
    await userEvent.click(screen.getByRole('link', { name: words.groupsBack }));
    expect(where()).toBe('/settings');
    unmount();

    page({ group: 'languages' });
    await userEvent.click(screen.getByRole('checkbox', { name: 'English' }));
    await userEvent.click(screen.getByRole('link', { name: words.groupsBack }));
    expect(dialog().getByText(words.leaveTitle)).toBeTruthy();
    await userEvent.click(dialog().getByRole('button', { name: words.leaveDiscard }));
    expect(where()).toBe('/settings');
  });
});
