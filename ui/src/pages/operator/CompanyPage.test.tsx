import { ALL_SHOWN } from '@credo/shared';
import { DEMO_CODE, DEMO_CONFIG, DEMO_MADE_TAG } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { wayBack } from '../../../tests/wayBack';
import { atWidth } from '../../../tests/width';
import { ApiError } from '../../api';
import { DICTIONARIES, LANGUAGE_NAMES } from '../../i18n';

const words = DICTIONARIES.en;
const PATH = `/operator/clients/${DEMO_CODE}`;
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp(PATH, { operator: true, ...options });
const NAME = 'Minh Phát';
const NO_SHOWN = {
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
};

/** A row by its name: the link that holds it. */
const row = async (name: string) =>
  (await screen.findByText(name, { selector: 'span' })).closest('a') as HTMLAnchorElement;

describe('one company’s settings, for the operator', () => {
  it('names the company and its code, with the way back above and no intro under them', async () => {
    open();

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.operator.companyTitle.replace('{{name}}', NAME).replace('{{code}}', DEMO_CODE),
      }),
    ).toBeTruthy();
    expect(
      screen
        .getAllByRole('link', { name: words.nav.clients })
        .filter((one) => !one.hasAttribute('aria-current'))[0]
        ?.getAttribute('href'),
    ).toBe('/operator/clients');
  });

  it('draws three blocks from 768, each with its head, the eleven sections under their four groups, the operator’s two groups and the delete, every row linking to its page in the order of the list', async () => {
    open();
    await row(words.operator.methodsButton);

    expect(screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent)).toEqual([
      words.operator.sectionBrand,
      words.operator.sectionOperator,
      words.operator.sectionDanger,
    ]);
    expect(screen.getAllByRole('heading', { level: 4 }).map((one) => one.textContent)).toEqual([
      words.settings.groupsCompany,
      words.settings.groupsPeople,
      words.settings.groupsOrders,
      words.settings.groupsProducts,
      words.operator.sectionSignIn,
      words.operator.sectionStorage,
    ]);
    const base = `/operator/clients/${DEMO_CODE}`;
    expect(
      screen
        .getAllByRole('link')
        .map((link) => link.getAttribute('href') ?? '')
        .filter((href) => href.startsWith(`${base}/`)),
    ).toEqual(
      [
        'settings-shown',
        'branding',
        'languages',
        'staff-setup',
        'customer-setup',
        'order-setup',
        'delivery-setup',
        'reconcile',
        'flow',
        'product-setup',
        'prices',
        'stock',
        'sign-in-methods',
        'root-password',
        'settings-file',
        'move',
        'delete',
      ].map((path) => `${base}/${path}`),
    );
    // the staff record's items are no row of the page: Nhân viên opens them
    expect(screen.queryByText(words.operator.staffSwitches)).toBeNull();
  });

  it('draws one list of groups on a phone: the two first blocks’ heads are gone and the danger zone is a group label', async () => {
    atWidth('phone');
    open();
    await row(words.operator.methodsButton);

    expect(screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent)).toEqual([
      words.operator.sectionDanger,
    ]);
    expect(screen.getAllByRole('heading', { level: 4 }).map((one) => one.textContent)).toEqual([
      words.settings.groupsCompany,
      words.settings.groupsPeople,
      words.settings.groupsOrders,
      words.settings.groupsProducts,
      words.operator.sectionSignIn,
      words.operator.sectionStorage,
    ]);
  });

  it('says “Root” on each section the root may set while not all eleven are set, and on none where all eleven are or the read says none', async () => {
    const first = open();
    await row(words.operator.methodsButton);
    expect(screen.queryByText(words.settings.rootTag)).toBeNull();
    first.unmount();

    const most = open({
      override: (api) =>
        api.getSettingsShown.mockResolvedValue({
          shown: { ...ALL_SHOWN, flow: false },
          version: null,
        }),
    });
    await row(words.operator.methodsButton);
    expect(await screen.findAllByText(words.settings.rootTag)).toHaveLength(10);
    most.unmount();

    open({
      override: (api) =>
        api.getSettingsShown.mockResolvedValue({
          shown: { ...NO_SHOWN, languages: true },
          version: null,
        }),
    });
    const tagged = within(await row(words.settings.group.languages.name));
    expect(tagged.getByText(words.settings.rootTag)).toBeTruthy();
    expect(screen.getAllByText(words.settings.rootTag)).toHaveLength(1);
    expect(
      within(await row(words.settings.group.branding.name)).queryByText(words.settings.rootTag),
    ).toBeNull();
  });

  it('says on the brand’s row the company’s name and colour beside the colour’s dot, and on the languages’ row the languages with the default', async () => {
    open();

    const branding = await row(words.settings.group.branding.name);
    expect(branding.textContent).toContain(
      words.settings.summaryBranding
        .replace('{{name}}', NAME)
        .replace('{{colour}}', words.settings.palettes.steel),
    );
    const dot = document.createElement('span');
    dot.style.background = DEMO_CONFIG.colour;
    expect(branding.querySelector<HTMLElement>('span[aria-hidden]')?.style.background).toBe(
      dot.style.background,
    );
    expect((await row(words.settings.group.languages.name)).textContent).toContain(
      `${words.settings.summaryDefault.replace('{{name}}', LANGUAGE_NAMES.vi)}, ${LANGUAGE_NAMES.en}`,
    );
    // the sections that save no settings of their own say their name alone (all eleven set: no tag)
    expect((await row(words.settings.group.staff.name)).textContent).toBe(
      words.settings.group.staff.name,
    );
  });

  it('says on the prices’ and the stock’s rows what is set now', async () => {
    open();

    expect((await row(words.settings.group.prices.name)).textContent).toContain(
      words.settings.prices.required,
    );
    expect((await row(words.settings.group.stock.name)).textContent).toContain(
      words.settings.stock.on,
    );
  });

  it('says on the root row how many of the eleven sections the root may set, with their names while they are one or two, and the count alone from three', async () => {
    const first = open();
    expect((await row(words.operator.shown)).textContent).toContain(
      words.operator.shownCount.replace('{{on}}', '11').replace('{{all}}', '11'),
    );
    first.unmount();

    const second = open({
      override: (api) =>
        api.getSettingsShown.mockResolvedValue({
          shown: { ...NO_SHOWN, branding: true },
          version: null,
        }),
    });
    expect((await row(words.operator.shown)).textContent).toContain(
      `${words.operator.shownCount.replace('{{on}}', '1').replace('{{all}}', '11')} · ${words.settings.group.branding.name}`,
    );
    second.unmount();

    open({
      override: (api) => api.getSettingsShown.mockResolvedValue({ shown: NO_SHOWN, version: null }),
    });
    expect((await row(words.operator.shown)).textContent).toContain(
      words.operator.shownCount.replace('{{on}}', '0').replace('{{all}}', '11'),
    );
  });

  it('says on each operator row what is set now: the methods on and the server; the others say their name alone', async () => {
    open({
      override: (api) =>
        api.getClientSignInMethods.mockResolvedValue({
          methods: { code: true, email: false, qr: true, passkey: false },
          version: DEMO_MADE_TAG,
        }),
    });

    expect((await row(words.operator.methodsButton)).textContent).toContain(
      `${words.operator.methodCode.replaceAll(' ', '\u00a0')}, ${words.operator.methodQr.replaceAll(' ', '\u00a0')}`,
    );
    expect((await row(words.operator.box)).textContent).toContain('home');
    expect((await row(words.operator.rootPassword)).textContent).toBe(words.operator.rootPassword);
    expect((await row(words.operator.settingsFile)).textContent).toBe(words.operator.settingsFile);
  });

  it('says a move under way beside the server', async () => {
    open({
      override: (api, original) =>
        api.listClients.mockImplementation(async () =>
          (await original.listClients()).map((client) => ({
            ...client,
            move: { form: 'copying' as const, box: 'b2' },
          })),
        ),
    });

    expect((await row(words.operator.box)).textContent).toContain(
      words.operator.boxCopying.replace('{{box}}', 'home').replace('{{to}}', 'b2'),
    );
  });

  it('draws the delete last, in the danger tone, with no line under it', async () => {
    open();

    const remove = await row(words.operator.deleteCompany);
    expect(remove.textContent).toBe(words.operator.deleteCompany);
    expect(remove.className).toContain('danger');
    const links = screen.getAllByRole('link').filter((link) => link.className.includes('row'));
    expect(links.at(-1)).toBe(remove);
  });

  it('leaves a line out where its record did not read, and the row still opens its page', async () => {
    open({
      override: (api) => {
        api.getClientSignInMethods.mockRejectedValue(new ApiError(503));
        api.getClientSettings.mockRejectedValue(new ApiError(503));
        api.getSettingsShown.mockRejectedValue(new ApiError(503));
      },
    });

    const shown = await row(words.operator.shown);
    expect(shown.textContent).toBe(words.operator.shown);
    expect(shown.getAttribute('href')).toBe(`${PATH}/settings-shown`);
    const methods = await row(words.operator.methodsButton);
    expect(methods.textContent).toBe(words.operator.methodsButton);
    expect(methods.getAttribute('href')).toBe(`${PATH}/sign-in-methods`);
    const branding = await row(words.settings.group.branding.name);
    expect(branding.textContent).toBe(words.settings.group.branding.name);
    expect(branding.querySelector('span[aria-hidden][style]')).toBeNull();
    expect((await row(words.settings.group.languages.name)).textContent).toBe(
      words.settings.group.languages.name,
    );
    expect(screen.queryByText(words.settings.rootTag)).toBeNull();
  });

  it('says a code that is not in the list is not found, with the way back', async () => {
    openApp('/operator/clients/nobody', { operator: true });

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
    expect(wayBack(words.operator.back).getAttribute('href')).toBe('/operator/clients');
  });

  it('A 401 on a record opens the prompt over the page', async () => {
    open({ override: (api) => api.getClientSignInMethods.mockRejectedValue(new ApiError(401)) });

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
  });

  it('speaks Vietnamese with the company’s name in the title', async () => {
    open({ language: 'vi' });

    expect(
      await screen.findByRole('heading', { level: 2, name: `${NAME} · ${DEMO_CODE}` }),
    ).toBeTruthy();
  });
});
