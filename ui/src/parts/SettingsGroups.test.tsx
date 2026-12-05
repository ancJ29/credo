import { NO_PICTURES, type TenantConfig, type UserView } from '@credo/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES, LANGUAGE_NAMES } from '../i18n';
import {
  changedFields,
  GROUPS,
  groupAt,
  isDirty,
  isSaved,
  settingsAddress,
  withGroup,
} from '../settingsGroups';
import type { PageProps } from '../page';
import { PALETTES } from '../design-system/palettes';
import { Settings } from './Settings';
import { choose } from '../../tests/choose';

const user = userEvent.setup({ delay: null });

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
  code: 'minh-phat',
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

/** The staff page stands in for the real one, which has its own tests. */
vi.mock('./StaffSettings', () => ({ StaffSettings: () => <p>the staff page</p> }));

const ROOT: UserView = { name: 'root', root: true, permissions: {} };
const pageProps = (user: UserView): PageProps => ({
  api: {} as never,
  user,
  onSignedOut: vi.fn(),
  onForbidden: vi.fn(),
  today: () => '2026-11-28',
  shrink: vi.fn(),
});

const words = DICTIONARIES.en.settings;
const wordsVi = DICTIONARIES.vi.settings;

/** Where the router stands, so a move the page makes can be read. */
function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}
/** The page's own status: the router's readout is an `output`, which is one too. */
const statuses = () =>
  screen.getAllByRole('status').filter((status) => status.dataset.testid !== 'where');
const where = () => screen.getByTestId('where').textContent;

const page = (more: Partial<Props> = {}, language: 'en' | 'vi' = 'en') =>
  draw(
    <>
      <Settings {...props(more)} />
      <Where />
    </>,
    language,
  );
/** A dictionary line with its `{{values}}` filled in, as the page's own translation fills it. */
const said = (line: string, values: Record<string, string>) =>
  Object.entries(values).reduce((text, [key, value]) => text.replace(`{{${key}}}`, value), line);
const cards = () => screen.getAllByRole('link').filter((link) => link.className.includes('card'));
const typeName = (text: string) => user.type(screen.getByLabelText(new RegExp(words.name)), text);

describe('the one list of groups', () => {
  it('holds the eight groups in order, the first two ready under Company, the settings file third under Company taking the settings whole, Staff keeping its own record, and the last four coming under Operations', () => {
    expect(GROUPS.map((group) => [group.id, group.section, group.status])).toEqual([
      ['branding', 'company', 'ready'],
      ['languages', 'company', 'ready'],
      ['file', 'company', 'whole'],
      ['staff', 'business', 'apart'],
      ['orders', 'business', 'coming'],
      ['deliveries', 'business', 'coming'],
      ['customers', 'business', 'coming'],
      ['products', 'business', 'coming'],
    ]);
  });

  it('makes every address in one helper, and reads a group back from its address only', () => {
    expect(settingsAddress()).toBe('/settings');
    expect(settingsAddress('staff')).toBe('/settings/staff');
    expect(groupAt('/settings/languages')?.id).toBe('languages');
    expect(groupAt('/settings')).toBeUndefined();
    expect(groupAt('/settings/nothing')).toBeUndefined();
    expect(groupAt('/settings/languages/')?.id).toBe('languages');
  });

  it('knows a group’s changed fields and takes only that group into a save', () => {
    const [branding, languages, staff] = [GROUPS[0], GROUPS[1], GROUPS[2]];
    const draft = { ...config, name: 'New', defaultLanguage: 'en' as const };

    expect(changedFields(branding, config, draft)).toEqual(['name']);
    expect(changedFields(languages, config, draft)).toEqual(['defaultLanguage']);
    expect(changedFields(staff, config, draft)).toEqual([]);
    expect(isDirty(branding, config, draft)).toBe(true);
    expect(isDirty(branding, config, config)).toBe(false);
    // the languages in another order are the same languages
    expect(isDirty(languages, config, { ...config, languages: ['en', 'vi'] })).toBe(false);
    expect(isDirty(staff, config, draft)).toBe(false);
    expect(isSaved(branding) && withGroup(config, draft, branding)).toEqual({
      ...config,
      name: 'New',
    });
  });

  it('says what makes a group’s values unsavable: no name, a colour that is not #rrggbb, no language', () => {
    const [branding, languages] = [GROUPS[0], GROUPS[1]];

    expect(branding.problem(config)).toBeNull();
    expect(branding.problem({ ...config, name: ' ' })).toBe('settings.nameRequired');
    expect(branding.problem({ ...config, colour: '#12' })).toBe('settings.colourRequired');
    expect(languages.problem(config)).toBeNull();
    expect(languages.problem({ ...config, languages: [] })).toBe('settings.languagesRequired');
  });
});

describe('the landing', () => {
  it('has two headings and a card a group, in order, each a link to its address, in both languages', () => {
    const { unmount } = page({ group: null });

    expect(screen.getByRole('heading', { level: 2, name: words.title })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: words.groupsCompany })).toBeTruthy();
    // Operations holds Staff alone, drawn for those it allows: no one is given here, so no heading
    expect(screen.queryByRole('heading', { name: words.groupsOperations })).toBeNull();
    // Staff keeps its own record and is drawn for those it allows: no one is given here
    expect(cards().map((card) => card.getAttribute('href'))).toEqual([
      settingsAddress('branding'),
      settingsAddress('languages'),
      settingsAddress('file'),
    ]);
    expect(cards().map((card) => card.textContent)).toEqual([
      `${words.group.branding.name}${said(words.summaryBranding, { name: 'Minh Phát', colour: '#2f7d6d' })}`,
      `${words.group.languages.name}${said(words.summaryDefault, { name: 'Tiếng Việt' })}, English`,
      `${words.group.file.name}${words.group.file.purpose}`,
    ]);
    // the four still to come: no card, one muted list after the live ones, each a link
    const coming = screen
      .getByRole('heading', { level: 3, name: words.coming })
      .closest('section')!;
    expect(
      within(coming)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual(
      (['orders', 'deliveries', 'customers', 'products'] as const).map((id) => [
        words.group[id].name,
        settingsAddress(id),
      ]),
    );
    unmount();

    page({ group: null }, 'vi');
    expect(cards()[0].textContent).toBe(
      `${wordsVi.group.branding.name}${said(wordsVi.summaryBranding, { name: 'Minh Phát', colour: '#2f7d6d' })}`,
    );
    expect(cards()[2].textContent).toBe(`${wordsVi.group.file.name}${wordsVi.group.file.purpose}`);
    expect(screen.getByRole('heading', { level: 3, name: wordsVi.coming })).toBeTruthy();
  });

  it('draws the settings file’s card after Languages with its purpose and no summary, for the root and for a person allowed to change the settings', () => {
    const { unmount } = page({ group: null, apart: pageProps(ROOT) });
    const hrefs = () => cards().map((card) => card.getAttribute('href'));
    expect(hrefs()).toEqual([
      '/settings/branding',
      '/settings/languages',
      '/settings/file',
      '/settings/staff',
    ]);
    unmount();

    page({
      group: null,
      apart: pageProps({ name: 'Hạnh', root: false, permissions: { 'settings.canEdit': true } }),
    });
    expect(hrefs()).toEqual(['/settings/branding', '/settings/languages', '/settings/file']);
  });

  it('names a palette’s colour by the palette', () => {
    page({ group: null, config: { ...config, colour: '#3e618c' } });

    expect(cards()[0].textContent).toBe(
      `${words.group.branding.name}${said(words.summaryBranding, { name: 'Minh Phát', colour: words.palettes.steel })}`,
    );
  });

  it('a bare /settings is the landing, not a group: no form and no back link', () => {
    page({ group: null });

    expect(screen.queryByLabelText(new RegExp(words.name))).toBeNull();
    expect(screen.queryByRole('link', { name: words.title })).toBeNull();
  });

  it('marks a ready card whose group holds an unsaved change, and no other', () => {
    page({ group: null, typed: { ...config, name: 'Typed name' } });

    expect(cards().map((card) => card.textContent?.includes(words.unsaved))).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('a click on a card goes to the group at once, a coming one too', async () => {
    page({ group: null });

    await userEvent.click(screen.getByRole('link', { name: new RegExp(words.group.orders.name) }));

    expect(where()).toBe('/settings/orders');
  });

  it('draws the Staff card for the root alone, with its purpose and no summary and no Coming mark', () => {
    const { unmount } = page({ group: null, apart: pageProps(ROOT) });

    const card = cards().find((one) => one.getAttribute('href') === '/settings/staff')!;
    expect(card.textContent).toBe(`${words.group.staff.name}${words.group.staff.purpose}`);
    unmount();

    // an office person who may edit the settings is given no Staff card
    page({
      group: null,
      apart: pageProps({ name: 'Hạnh', root: false, permissions: { 'settings.canEdit': true } }),
    });
    expect(cards().some((one) => one.getAttribute('href') === '/settings/staff')).toBe(false);
  });
});

describe('a group that keeps its own record', () => {
  it('draws its own page, which draws its own way back, for the one it allows', () => {
    page({ group: 'staff', apart: pageProps(ROOT) });

    expect(screen.queryByRole('link', { name: words.title })).toBeNull();
    expect(screen.getByText('the staff page')).toBeTruthy();
  });

  it('says it is forbidden to anyone else, and to a page given no one', () => {
    const { unmount } = page({
      group: 'staff',
      apart: pageProps({ name: 'Hạnh', root: false, permissions: { 'settings.canEdit': true } }),
    });
    expect(
      screen.getByRole('heading', { level: 2, name: DICTIONARIES.en.forbidden.title }),
    ).toBeTruthy();
    expect(screen.queryByText('the staff page')).toBeNull();
    expect(screen.getByRole('link', { name: words.title }).getAttribute('href')).toBe('/settings');
    unmount();

    page({ group: 'staff' });
    expect(
      screen.getByRole('heading', { level: 2, name: DICTIONARIES.en.forbidden.title }),
    ).toBeTruthy();
  });
});

describe('a group’s page', () => {
  it('has a link back to the landing, by the word Settings, and its name as the title', () => {
    page({ group: 'languages' });

    expect(screen.getByRole('link', { name: words.title }).getAttribute('href')).toBe('/settings');
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: words.group.languages.name,
      }),
    ).toBeTruthy();
  });

  it('says nothing at rest of how its changes are saved: the bar says it at the first change', () => {
    const { unmount } = page({ group: 'languages' });
    expect(screen.queryByText(new RegExp(words.savesWithBar.slice(0, 20)))).toBeNull();
    expect(screen.queryByTestId('save-bar')).toBeNull();
    unmount();
    page({ group: 'branding' }, 'vi');
    expect(screen.queryByText(new RegExp(wordsVi.savesWithBar.slice(0, 20)))).toBeNull();
    expect(screen.queryByTestId('save-bar')).toBeNull();
  });

  it('names the company’s own colour by a tag where it is none of the six, and none where it is one', () => {
    const { unmount } = page({ group: 'branding' });
    expect(screen.getByText(said(words.colourOwn, { colour: '#2f7d6d' }))).toBeTruthy();
    unmount();
    page({ group: 'branding', config: { ...config, colour: PALETTES[0].shades[7] } });
    expect(screen.queryByText(/^Own color/)).toBeNull();
  });

  it('draws each switch with its label alone: no state and no explanation under it', () => {
    page({ group: 'branding', config: { ...config, whiteMenu: true } });
    const menu = screen.getByRole('switch', { name: words.whiteMenu });
    expect(menu.getAttribute('aria-describedby')).toBeNull();
    expect(screen.getByRole('switch', { name: words.whiteHeader })).toBeTruthy();
    expect(screen.getByRole('switch', { name: words.menuIcons })).toBeTruthy();
  });

  it('a group still to come says so with its name, an empty state and a way back, in both languages', () => {
    const { unmount } = page({ group: 'orders' });

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: words.group.orders.name,
      }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        words.comingText.replace('{{group}}', words.group.orders.name.toLowerCase()),
      ),
    ).toBeTruthy();
    expect(screen.getAllByRole('link', { name: words.title })).toHaveLength(1);
    expect(screen.queryByTestId('save-bar')).toBeNull();
    unmount();

    page({ group: 'orders' }, 'vi');
    expect(
      screen.getByText(
        wordsVi.comingText.replace('{{group}}', wordsVi.group.orders.name.toLocaleLowerCase()),
      ),
    ).toBeTruthy();
  });

  it('the “Saved” mark sits by the title of the group that was saved', () => {
    page({ group: 'languages', outcome: 'saved' });

    expect(statuses().map((status) => status.textContent)).toEqual([words.savedMark]);
  });
});

describe('the save bar', () => {
  it('appears on a change with the group named, and Undo takes the change back', async () => {
    page();
    expect(screen.queryByTestId('save-bar')).toBeNull();

    await typeName('x');
    expect(
      within(screen.getByTestId('save-bar')).getByText(
        words.dirty
          .replace('{{count}}', '1')
          .replace('{{group}}', words.group.branding.name)
          .replace('{{fields}}', words.name),
      ),
    ).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.undo }));

    expect(screen.queryByTestId('save-bar')).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>(new RegExp(words.name)).value).toBe('Minh Phát');
  });

  it('starts from what the mock drew typed in, over the stored settings, with the bar shown', () => {
    page({ typed: { ...config, name: 'Typed name' } });

    expect(screen.getByLabelText<HTMLInputElement>(new RegExp(words.name)).value).toBe(
      'Typed name',
    );
    expect(screen.getByTestId('save-bar')).toBeTruthy();
  });

  it('says why a group cannot be saved yet: a name, or a colour that is not #rrggbb', async () => {
    page();
    await userEvent.clear(screen.getByLabelText(new RegExp(words.name)));
    expect(within(screen.getByTestId('save-bar')).getByText(words.nameRequired)).toBeTruthy();
    expect(screen.getByRole('button', { name: words.save }).hasAttribute('disabled')).toBe(true);

    await user.type(screen.getByLabelText(new RegExp(words.name)), 'Name');
    await userEvent.clear(screen.getByLabelText(words.colour));
    expect(within(screen.getByTestId('save-bar')).getByText(words.colourRequired)).toBeTruthy();
  });

  it('Save sends the stored settings with only this group’s change, though another group was edited', async () => {
    const onSave = vi.fn();
    const { rerender } = draw(<Settings {...props({ onSave })} />);
    await typeName('x');

    rerender(<Settings {...props({ onSave, group: 'languages' })} />);
    await choose(
      userEvent,
      screen.getByRole('combobox', { name: words.defaultLanguage }),
      LANGUAGE_NAMES.en,
    );
    await userEvent.click(screen.getByRole('button', { name: words.save }));

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ ...config, defaultLanguage: 'en' });
  });

  it('a failed save keeps the bar and says so', async () => {
    const p = props({ outcome: 'failed' });
    draw(<Settings {...p} />);
    await typeName('x');

    expect(screen.getByRole('alert').textContent).toBe(words.saveFailed);
    expect(screen.getByTestId('save-bar')).toBeTruthy();
  });
});
