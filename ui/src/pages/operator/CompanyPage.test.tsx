import { DEMO_CODE, DEMO_CONFIG, DEMO_MADE_TAG } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { ApiError } from '../../api';
import { DICTIONARIES, LANGUAGE_NAMES } from '../../i18n';

const words = DICTIONARIES.en;
const PATH = `/operator/clients/${DEMO_CODE}`;
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp(PATH, { operator: true, ...options });
const NAME = 'Minh Phát';

/** A card by its name: the link that holds it. */
const card = async (name: string) =>
  (await screen.findByText(name, { selector: 'p' })).closest('a') as HTMLAnchorElement;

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

  it('draws six headings in order, “Brand and languages” first holding the groups shown, Branding, Languages and the settings file, and seventeen cards, the four more of Orders, Delivery requests, Prices and Stock, “Departments and positions” first under Staff, each linking to its page', async () => {
    open();
    await card(words.operator.methodsButton);

    expect(screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent)).toEqual([
      words.operator.sectionBrand,
      words.operator.sectionSignIn,
      words.operator.sectionStaff,
      words.operator.sectionLists,
      words.operator.sectionStorage,
      words.operator.sectionDanger,
    ]);
    const base = `/operator/clients/${DEMO_CODE}`;
    // a card has a purpose line only where an act is destroyed
    for (const [name, purpose, path] of [
      [words.operator.shown, null, 'settings-shown'],
      [words.settings.group.branding.name, null, 'branding'],
      [words.settings.group.languages.name, null, 'languages'],
      [words.operator.settingsFile, null, 'settings-file'],
      [words.settings.group.flow.name, null, 'flow'],
      [words.settings.group.orders.name, null, 'order-setup'],
      [words.settings.group.deliveries.name, null, 'delivery-setup'],
      [words.operator.methodsButton, null, 'sign-in-methods'],
      [words.operator.rootPassword, null, 'root-password'],
      [words.operator.staffSetup, null, 'staff-setup'],
      [words.operator.staffSwitches, null, 'staff'],
      [words.settings.group.customers.name, null, 'customer-setup'],
      [words.settings.group.products.name, null, 'product-setup'],
      [words.settings.group.prices.name, null, 'prices'],
      [words.settings.group.stock.name, null, 'stock'],
      [words.operator.box, null, 'move'],
      [words.operator.deleteCompany, words.operator.deletePurpose, 'delete'],
    ] as const) {
      const link = await card(name);
      expect(link.getAttribute('href')).toBe(`${base}/${path}`);
      if (purpose !== null) expect(within(link).getByText(purpose)).toBeTruthy();
      else expect(within(link).getAllByText(/./, { selector: 'p' })).toHaveLength(1);
    }
  });

  it('says on the brand’s card the company’s name and colour beside the colour’s dot, and on the languages’ card the languages with the default', async () => {
    open();

    const branding = await card(words.settings.group.branding.name);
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
    expect((await card(words.settings.group.languages.name)).textContent).toContain(
      `${words.settings.summaryDefault.replace('{{name}}', LANGUAGE_NAMES.vi)}, ${LANGUAGE_NAMES.en}`,
    );
  });

  it('says on the groups-shown card the groups the company is shown, or none', async () => {
    const first = open();
    const all = await card(words.operator.shown);
    expect(all.textContent).toContain(
      [
        words.settings.group.branding.name,
        words.settings.group.languages.name,
        words.settings.group.staff.name,
      ]
        .map((name) => name.replaceAll(' ', '\u00a0'))
        .join(', '),
    );
    first.unmount();

    open({
      override: (api) =>
        api.getSettingsShown.mockResolvedValue({
          shown: {
            branding: false,
            languages: false,
            staff: false,
            customers: false,
            orders: false,
            deliveries: false,
            products: false,
            prices: false,
            stock: false,
            flow: false,
          },
          version: null,
        }),
    });
    expect((await card(words.operator.shown)).textContent).toContain(words.operator.shownNone);
  });

  it('says on each card what is set now: the methods on, the items on, the server', async () => {
    open({
      override: (api) => {
        api.getClientSignInMethods.mockResolvedValue({
          methods: { code: true, email: false, qr: true, passkey: false },
          version: DEMO_MADE_TAG,
        });
        api.getStaffSwitches.mockResolvedValue({
          switches: {
            avatar: true,
            personalPhone: false,
            shortName: false,
            idCard: false,
            licence: false,
            birthDate: false,
            startDate: false,
            address: false,
          },
          version: DEMO_MADE_TAG,
        });
      },
    });

    expect((await card(words.operator.methodsButton)).textContent).toContain(
      `${words.operator.methodCode.replaceAll(' ', ' ')}, ${words.operator.methodQr.replaceAll(' ', ' ')}`,
    );
    expect((await card(words.operator.staffSwitches)).textContent).toContain(
      words.setup.fieldPhoto.replaceAll(' ', '\u00a0'),
    );
    expect((await card(words.operator.box)).textContent).toContain('home');
    // a card with nothing live says only its name
    expect((await card(words.operator.rootPassword)).textContent).toBe(words.operator.rootPassword);
  });

  it('says none of the items is on, and a move under way beside the server', async () => {
    open({
      override: (api, original) => {
        api.getStaffSwitches.mockImplementation(async (code) => ({
          ...(await original.getStaffSwitches(code)),
          switches: {
            avatar: false,
            personalPhone: false,
            shortName: false,
            idCard: false,
            licence: false,
            birthDate: false,
            startDate: false,
            address: false,
          },
        }));
        api.listClients.mockImplementation(async () =>
          (await original.listClients()).map((client) => ({
            ...client,
            move: { form: 'copying' as const, box: 'b2' },
          })),
        );
      },
    });

    expect((await card(words.operator.staffSwitches)).textContent).toContain(
      words.operator.switchesNone,
    );
    expect((await card(words.operator.box)).textContent).toContain(
      words.operator.boxCopying.replace('{{box}}', 'home').replace('{{to}}', 'b2'),
    );
  });

  it('leaves a line out where its record did not read, and the card still opens its page', async () => {
    open({
      override: (api) => {
        api.getClientSignInMethods.mockRejectedValue(new ApiError(503));
        api.getStaffSwitches.mockRejectedValue(new ApiError(503));
        api.getClientSettings.mockRejectedValue(new ApiError(503));
        api.getSettingsShown.mockRejectedValue(new ApiError(503));
      },
    });

    const shown = await card(words.operator.shown);
    expect(shown.textContent).toBe(words.operator.shown);
    expect(shown.getAttribute('href')).toBe(`${PATH}/settings-shown`);
    const methods = await card(words.operator.methodsButton);
    expect(methods.textContent).toBe(words.operator.methodsButton);
    expect(methods.getAttribute('href')).toBe(`${PATH}/sign-in-methods`);
    expect((await card(words.operator.staffSwitches)).textContent).toBe(
      words.operator.staffSwitches,
    );
    const branding = await card(words.settings.group.branding.name);
    expect(branding.textContent).toBe(words.settings.group.branding.name);
    expect(branding.querySelector('span[aria-hidden][style]')).toBeNull();
    expect((await card(words.settings.group.languages.name)).textContent).toBe(
      words.settings.group.languages.name,
    );
  });

  it('says a code that is not in the list is not found, with the way back', async () => {
    openApp('/operator/clients/nobody', { operator: true });

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
    expect(screen.getByRole('link', { name: words.operator.back }).getAttribute('href')).toBe(
      '/operator/clients',
    );
  });

  it('A 401 on a record opens the prompt over the page', async () => {
    open({ override: (api) => api.getStaffSwitches.mockRejectedValue(new ApiError(401)) });

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
  });

  it('speaks Vietnamese with the company’s name in the title', async () => {
    open({ language: 'vi' });

    expect(
      await screen.findByRole('heading', { level: 2, name: `${NAME} · ${DEMO_CODE}` }),
    ).toBeTruthy();
  });
});
