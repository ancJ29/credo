import {
  NO_PICTURES,
  SHOWN_GROUPS,
  type TenantConfig,
  type UserView,
  ALL_SHOWN,
} from '@credo/shared';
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
  openGroups,
  SECTIONS,
  withGroup,
} from '../settingsGroups';
import { settingsAddress } from '../settingsAddress';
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
/** The landing's cards: every link. */
const cards = () => screen.getAllByRole('link');
const typeName = (text: string) => user.type(screen.getByLabelText(new RegExp(words.name)), text);

describe('the one list of groups', () => {
  it('holds the eleven groups in the human’s order and four headings, Branding, Languages, Reconciliation, Prices and Stock ready and the six others keeping their own records', () => {
    expect(GROUPS.map((group) => [group.id, group.section, group.status])).toEqual([
      ['branding', 'company', 'ready'],
      ['languages', 'company', 'ready'],
      ['staff', 'people', 'apart'],
      ['customers', 'people', 'apart'],
      ['orders', 'orders', 'apart'],
      ['deliveries', 'orders', 'apart'],
      ['reconcile', 'orders', 'ready'],
      ['flow', 'orders', 'apart'],
      ['products', 'products', 'apart'],
      ['prices', 'products', 'ready'],
      ['stock', 'products', 'ready'],
    ]);
    expect(SECTIONS.map(({ section }) => section)).toEqual([
      'company',
      'people',
      'orders',
      'products',
    ]);
  });

  it('holds the same eleven sections as shared’s ticks, so one added there without its entry fails here', () => {
    expect(GROUPS.map((group) => group.id).sort()).toEqual([...SHOWN_GROUPS].sort());
  });

  it('opens for a person the sections the ticks leave on, the apart ones for those allowed, in the list’s order', () => {
    const ids = (shown?: Parameters<typeof openGroups>[0], who?: UserView) =>
      openGroups(shown, who).map((group) => group.id);
    const closed = Object.fromEntries(SHOWN_GROUPS.map((id) => [id, false])) as Record<
      (typeof SHOWN_GROUPS)[number],
      boolean
    >;

    // no one signed in: the five that save the settings
    expect(ids()).toEqual(['branding', 'languages', 'reconcile', 'prices', 'stock']);
    expect(ids(undefined, ROOT)).toEqual(GROUPS.map((group) => group.id));
    // a person who may edit the settings and is not the root: the five, where ticked
    expect(
      ids(
        { ...closed, branding: true, stock: true },
        {
          name: 'Hạnh',
          root: false,
          permissions: { 'settings.canEdit': true },
        },
      ),
    ).toEqual(['branding', 'stock']);
    expect(ids({ ...closed, flow: true, orders: true }, ROOT)).toEqual(['orders', 'flow']);
    expect(ids(closed, ROOT)).toEqual([]);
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
  /** The four that save the settings, Đối soát closed by credo. */
  const four = { ...ALL_SHOWN, reconcile: false };

  it('has one group of rows with no heading where four of the sections no one signed in is given are open, in order, each a link to its address, in both languages', () => {
    const { unmount } = page({ group: null, shown: four });

    expect(screen.getByRole('heading', { level: 2, name: words.title })).toBeTruthy();
    // four are open: one plain group, the headings come with five
    expect(screen.queryAllByRole('heading', { level: 3 })).toEqual([]);
    expect(cards().map((card) => card.getAttribute('href'))).toEqual([
      settingsAddress('branding'),
      settingsAddress('languages'),
      settingsAddress('prices'),
      settingsAddress('stock'),
    ]);
    expect(cards().map((card) => card.textContent)).toEqual([
      `${words.group.branding.name}${said(words.summaryBranding, { name: 'Minh Phát', colour: '#2f7d6d' })}`,
      `${words.group.languages.name}${said(words.summaryDefault, { name: 'Tiếng Việt' })}, English`,
      `${words.group.prices.name}${words.prices.unset}`,
      `${words.group.stock.name}${words.stock.on}`,
    ]);
    // no group is still to come: the landing has no such heading
    expect(screen.queryByRole('heading', { level: 3, name: /Coming soon|Sắp ra mắt/ })).toBeNull();
    unmount();

    page({ group: null, shown: four }, 'vi');
    expect(cards()[0].textContent).toBe(
      `${wordsVi.group.branding.name}${said(wordsVi.summaryBranding, { name: 'Minh Phát', colour: '#2f7d6d' })}`,
    );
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
    page({ group: null, shown: four, typed: { ...config, name: 'Typed name' } });

    expect(cards().map((card) => card.textContent?.includes(words.unsaved))).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });

  it('a click on a card goes to the group at once', async () => {
    page({ group: null });

    await userEvent.click(
      screen.getByRole('link', { name: new RegExp(words.group.branding.name) }),
    );

    expect(where()).toBe('/settings/branding');
  });

  it('draws the Staff, Customers and Products cards for the root alone, each with its name alone and no summary and no Coming mark', () => {
    const { unmount } = page({ group: null, apart: pageProps(ROOT) });

    const card = cards().find((one) => one.getAttribute('href') === '/settings/staff')!;
    expect(card.textContent).toBe(words.group.staff.name);
    const customers = cards().find((one) => one.getAttribute('href') === '/settings/customers')!;
    expect(customers.textContent).toBe(words.group.customers.name);
    const products = cards().find((one) => one.getAttribute('href') === '/settings/products')!;
    expect(products.textContent).toBe(words.group.products.name);
    const flow = cards().find((one) => one.getAttribute('href') === '/settings/flow')!;
    expect(flow.textContent).toBe(words.group.flow.name);
    unmount();

    // an office person who may edit the settings is given no Staff card
    page({
      group: null,
      apart: pageProps({ name: 'Hạnh', root: false, permissions: { 'settings.canEdit': true } }),
    });
    expect(cards().some((one) => one.getAttribute('href') === '/settings/staff')).toBe(false);
    expect(cards().some((one) => one.getAttribute('href') === '/settings/customers')).toBe(false);
    expect(cards().some((one) => one.getAttribute('href') === '/settings/products')).toBe(false);
    expect(cards().some((one) => one.getAttribute('href') === '/settings/flow')).toBe(false);
  });

  it('draws the statuses’, the two codes’ and the prices’ cards for the root only where credo opens them, each by its own tick', () => {
    page({
      group: null,
      apart: pageProps(ROOT),
      shown: {
        branding: false,
        languages: false,
        staff: false,
        customers: false,
        orders: false,
        deliveries: false,
        reconcile: false,
        products: false,
        prices: false,
        stock: false,
        flow: false,
      },
    });

    expect(screen.queryAllByRole('link')).toEqual([]);
  });

  it('draws those cards again for the root where credo opens them', () => {
    page({
      group: null,
      apart: pageProps(ROOT),
      shown: {
        branding: false,
        languages: false,
        staff: false,
        customers: false,
        orders: true,
        deliveries: true,
        reconcile: true,
        products: false,
        prices: true,
        stock: true,
        flow: true,
      },
    });

    expect(cards().map((one) => one.getAttribute('href'))).toEqual([
      '/settings/orders',
      '/settings/deliveries',
      '/settings/reconcile',
      '/settings/flow',
      '/settings/prices',
      '/settings/stock',
    ]);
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
    expect(screen.queryByTestId('save-bar')).toBeNull();
    unmount();
    page({ group: 'branding' }, 'vi');
    expect(screen.queryByTestId('save-bar')).toBeNull();
  });

  it('names the company’s own colour by a tag where it is none of the six, and none where it is one', () => {
    const { unmount } = page({ group: 'branding' });
    const tag = screen.getByText(words.colourOwn);
    // the colour is drawn beside the words, apart from them, since it is data and keeps its case
    expect(tag.textContent).toBe(`${words.colourOwn} #2f7d6d`);
    expect(within(tag).getByText('#2f7d6d')).toBeTruthy();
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

  it('the page of a group that keeps its own record, opened by no one it allows, says forbidden with a way back, in both languages', () => {
    const { unmount } = page({ group: 'orders' });

    expect(
      screen.getByRole('heading', { level: 2, name: DICTIONARIES.en.forbidden.title }),
    ).toBeTruthy();
    expect(screen.getByText(DICTIONARIES.en.forbidden.text)).toBeTruthy();
    expect(screen.getAllByRole('link', { name: words.title })).toHaveLength(1);
    expect(screen.queryByTestId('save-bar')).toBeNull();
    unmount();

    page({ group: 'orders' }, 'vi');
    expect(screen.getByText(DICTIONARIES.vi.forbidden.text)).toBeTruthy();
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
      within(screen.getByTestId('save-bar')).getByText(words.dirty.replace('{{count}}', '1')),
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
