import {
  pictureAddress,
  picturesOf,
  type ClientFlowReply,
  type ClientSettingsShownReply,
  type ClientSignInMethodsReply,
  type ConfigDoc,
  type CustomField,
  DEFAULT_LINE,
  type ListSetupDoc,
  type ClientStaffSetupReply,
  MAX_CUSTOM_FIELDS,
  mergeStaff,
  phoneShown,
  PICKED_FIELDS_MAX,
  settingsFileOf,
  staffPartsOf,
  type StaffSwitchesReply,
} from '@credo/shared';
import {
  DEMO_CODE,
  DEMO_CONFIG,
  DEMO_CUSTOMER_FIELDS,
  DEMO_MADE_TAG,
  DEMO_OWN_LINE,
  DEMO_STAFF_SETUP,
} from '@credo/shared/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newId } from '../../ids';
import { openApp } from '../../../tests/open';
import { wayBack } from '../../../tests/wayBack';
import { atWidth } from '../../../tests/width';
import { ApiError } from '../../api';
import { paletteOfColour } from '../../design-system/palettes';
import { WIDTHS } from '../../design-system/tokens';
import { demoImportFile } from '../../importDemo';
import { DICTIONARIES } from '../../i18n';
import { saveAs } from '../../saveAs';
import { SAVED_SHOWN_MS } from '../../settingsGroups';

vi.mock('../../saveAs', () => ({ saveAs: vi.fn() }));

const words = DICTIONARIES.en;
const file = words.settings.file;
const NAME = 'Minh Phát';
/** The settings part's name: every group a setting is on. */
const settingsName = (
  ['branding', 'languages', 'prices', 'stock', 'reconcile', 'deliveries', 'orders'] as const
)
  .map((group) => words.settings.group[group].name)
  .join(', ');
const PATH = `/operator/clients/${DEMO_CODE}/settings-file`;
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp(PATH, { operator: true, ...options });

/** The four parts as the page read them, the file's text made from them. */
const storedText = async (api: ReturnType<typeof open>['api']) => {
  const doc = (await api.getClientSettings.mock.results[0]?.value) as ConfigDoc;
  const shown = (await api.getSettingsShown.mock.results[0]?.value) as ClientSettingsShownReply;
  const methods = (await api.getClientSignInMethods.mock.results[0]
    ?.value) as ClientSignInMethodsReply;
  const switches = (await api.getStaffSwitches.mock.results[0]?.value) as StaffSwitchesReply;
  const staff = (await api.getClientStaffSetup.mock.results[0]?.value) as ClientStaffSetupReply;
  const customers = (await api.getClientCustomerSetup.mock.results[0]?.value) as ListSetupDoc;
  const products = (await api.getClientProductSetup.mock.results[0]?.value) as ListSetupDoc;
  const flow = (await api.getFlow.mock.results[0]?.value) as ClientFlowReply;
  return settingsFileOf(
    {
      line: flow.line,
      ...staffPartsOf(staff.setup),
      customerFields: customers.setup.customFields,
      productFields: products.setup.customFields,
      pictures: picturesOf(doc, DEMO_CODE),
      settings: doc.config,
      shown: shown.shown,
      signInMethods: methods.methods,
      staffSwitches: switches.switches,
    },
    DEMO_CODE,
  );
};

/** What the demo's warehouse is allowed, as a file lists it, its rights in their keys' order. */
const WAREHOUSE_SEES = [
  words.permissions.deliveries_canView,
  words.permissions.orders_canView,
  words.permissions.products_canView,
  words.permissions.staff_canView,
].join(', ');

describe('a client’s settings as a file, for the operator', () => {
  beforeEach(() => {
    vi.mocked(saveAs).mockClear();
  });

  it('is titled by its row’s name, has no intro under it, and leads back to the client’s page', async () => {
    open();

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.operator.settingsFile,
      }),
    ).toBeTruthy();
    expect(
      screen
        .getAllByRole('link', { name: NAME })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toEqual([`/operator/clients/${DEMO_CODE}`]);
  });

  it('“Download .json” hands the browser the copy of the client’s stored settings, named for the client', async () => {
    const { api } = open();

    await userEvent.click(
      await screen.findByRole('button', { name: words.settings.file.download }),
    );

    expect(saveAs).toHaveBeenCalledOnce();
    const [blob, name] = vi.mocked(saveAs).mock.calls[0];
    expect(name).toBe(`${DEMO_CODE}-settings.json`);
    expect(blob.type).toBe('application/json');
    expect(await blob.text()).toBe(await storedText(api));
  });

  it('own-stock#S16: a held line the check refuses, with a field this version does not know, opens, the file carries both, and an import of it is refused, dropping nothing', async () => {
    const odd = {
      ...DEMO_OWN_LINE,
      next: 'later',
      stock: { hold: 'sold', out: 'delivered' as const },
    };
    const { api } = open({
      override: (spied) => {
        spied.getFlow.mockResolvedValue({
          line: odd,
          version: 'v1',
          problem: 'hold at sold',
        });
      },
    });

    await userEvent.click(
      await screen.findByRole('button', { name: words.settings.file.download }),
    );

    expect(saveAs).toHaveBeenCalledOnce();
    const [blob] = vi.mocked(saveAs).mock.calls[0];
    const written = await blob.text();
    expect(written).toBe(await storedText(api));
    expect((JSON.parse(written) as { line: unknown }).line).toEqual(odd);

    await choose(textFile(written));

    expect(
      await screen.findByText(
        file.flow.replace('{{why}}', file.flowWhy.shape).replace('{{at}}', ''),
      ),
    ).toBeTruthy();
    expect(api.setFlow).not.toHaveBeenCalled();
  });

  it('on a phone folds the copy, the file’s name as its line, and says the import is a PC’s', async () => {
    atWidth('phone');
    open();

    const copy = await screen.findByRole('button', { name: words.settings.file.copyTitle });
    expect(copy.textContent).toContain(`${DEMO_CODE}-settings.json`);
    // the import is a PC's: no fold on a phone, its note standing in the open
    expect(
      screen.getByRole('heading', { level: 3, name: words.settings.file.importTitle }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.settings.file.importTitle })).toBeNull();
    expect(screen.getByText(words.settings.file.pcOnly)).toBeTruthy();
    expect(copy.getAttribute('aria-expanded')).toBe('false');
  });

  it('“Copy” puts the same text on the clipboard and says “Copied!”', async () => {
    const { api } = open();
    const user = userEvent.setup();
    const copied = vi.spyOn(navigator.clipboard, 'writeText');

    await user.click(
      await screen.findByRole('button', {
        name: `${words.settings.file.copy}: ${words.settings.file.copyAbout}`,
      }),
    );

    expect(copied).toHaveBeenCalledWith(await storedText(api));
    expect(
      screen.getByRole('button', {
        name: `${words.operator.copied}: ${words.settings.file.copyAbout}`,
      }),
    ).toBeDefined();
  });

  it('A code not in the list is said so, with the way back', async () => {
    openApp('/operator/clients/nobody/settings-file', { operator: true });

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
    expect(wayBack(words.operator.back).getAttribute('href')).toBe('/operator/clients');
  });

  it('A 401 on the read opens the prompt over the page', async () => {
    open({ override: (spied) => spied.getClientSettings.mockRejectedValue(new ApiError(401)) });

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
  });

  /** The file field's input, where a file is chosen. */
  const field = () => {
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('no file field');
    return input;
  };
  const choose = async (chosen: File) => {
    await screen.findByRole('heading', { level: 2 });
    await userEvent.upload(field(), chosen);
  };
  const textFile = (text: string, name = 'settings.json') => new File([text], name);
  /** The demo company's own settings as a file, with these changes. */
  const demoFile = (changes: Record<string, unknown>, company = DEMO_CODE) =>
    textFile(settingsFileOf({ settings: { ...DEMO_CONFIG, ...changes } }, company));

  describe('the import', () => {
    it('A file over 256 KB is refused unread, saying so', async () => {
      open();

      await choose(textFile('x'.repeat(256 * 1024 + 1), 'big.json'));

      expect(await screen.findByText(file.problems)).toBeTruthy();
      expect(screen.getByText(file.tooBig.replace('{{max}}', '256'))).toBeTruthy();
    });

    it('A text that is not JSON says the file can’t be read as JSON, and so does a file that is not UTF-8', async () => {
      open();

      await choose(textFile('{ not json'));
      expect(await screen.findByText(file.notJson)).toBeTruthy();

      await choose(textFile('{ not json again'));
      expect(await screen.findAllByText(file.notJson)).toHaveLength(1);
      expect(screen.getByText(file.problems)).toBeTruthy();
    });

    it('A whole settings file that is not UTF-8 (a name with one Latin-1 byte) is not read as a changed name', async () => {
      open();
      const bytes = new TextEncoder().encode(
        settingsFileOf({ settings: { ...DEMO_CONFIG, name: 'Minh PhAt' } }, DEMO_CODE),
      );
      bytes[new TextDecoder().decode(bytes).indexOf('PhAt') + 3] = 0xe1;

      await choose(new File([bytes], 'latin1.json'));

      expect(await screen.findByText(file.notJson)).toBeTruthy();
      expect(screen.queryByRole('table')).toBeNull();
      expect(screen.queryByText(file.same)).toBeNull();
    });

    it('A copy saved with a byte-order mark before it reads as the copy', async () => {
      open();

      await choose(textFile(`\uFEFF${settingsFileOf({ settings: DEMO_CONFIG }, DEMO_CODE)}`));

      expect(await screen.findByText(file.same)).toBeTruthy();
      expect(screen.queryByText(file.notJson)).toBeNull();
    });

    it('A formatted name or a description that is no text, and a name that is none, are told so, not as too long or empty', async () => {
      open();

      await choose(
        textFile(
          JSON.stringify({
            format: 'credo-settings',
            version: 3,
            company: DEMO_CODE,
            settings: { ...DEMO_CONFIG, name: 5, formattedName: null, description: 7 },
          }),
        ),
      );

      for (const setting of [
        words.settings.name,
        words.settings.formattedName,
        words.settings.description,
      ]) {
        expect(await screen.findByText(file.text.replace('{{setting}}', setting))).toBeTruthy();
      }
      expect(screen.queryByText(file.empty.replace('{{setting}}', words.settings.name))).toBeNull();
    });

    it('A read that ends after another file was chosen, or the field cleared, is dropped', async () => {
      open();
      await screen.findByRole('heading', { level: 2 });
      const slow = (text: string) => {
        let release = () => {};
        const held = new Promise<void>((resolve) => (release = resolve));
        const chosen = textFile(text);
        const bytes = chosen.arrayBuffer.bind(chosen);
        chosen.arrayBuffer = async () => {
          await held;
          return bytes();
        };
        return { chosen, release };
      };
      const first = slow(
        settingsFileOf({ settings: { ...DEMO_CONFIG, colour: '#123456' } }, DEMO_CODE),
      );
      const second = slow(
        settingsFileOf({ settings: { ...DEMO_CONFIG, colour: '#9e2d20' } }, DEMO_CODE),
      );

      await userEvent.upload(field(), first.chosen);
      await userEvent.upload(field(), second.chosen);
      second.release();
      expect(await screen.findByRole('table')).toBeTruthy();
      first.release();
      await act(async () => {});
      expect(screen.queryByText('#123456', { exact: false })).toBeNull();
      expect(screen.getByText('#9e2d20', { exact: false })).toBeTruthy();

      const third = slow('{ late');
      await userEvent.upload(field(), third.chosen);
      await userEvent.upload(field(), []);
      third.release();
      await act(async () => {});
      expect(screen.queryByText(file.notJson)).toBeNull();
      expect(screen.queryByRole('table')).toBeNull();
    });

    it('A chosen file is read at once; a refused one lists its problems, one a line, in the settings’ own words', async () => {
      open();

      await choose(await demoImportFile('en', 'settings-wrong'));

      const box = (await screen.findByText(file.problems)).closest('[role="alert"]') as HTMLElement;
      expect(
        within(box)
          .getAllByText(/./)
          .map((one) => one.textContent)
          .filter((text) => text !== file.problems),
      ).toEqual([
        file.colour.replace('{{setting}}', words.settings.colourBrand),
        file.languages.replace('{{setting}}', words.settings.languages),
        file.unknownIn.replace('{{part}}', settingsName).replace('{{key}}', 'logo'),
        file.methodsNone,
        file.twice.replace('{{part}}', words.setup.departments).replace('{{name}}', 'Kho'),
        file.picture.replace('{{picture}}', words.settings.logo),
      ]);
      expect(screen.queryByRole('table')).toBeNull();
    });

    it('names a key beside the parts as no setting, and a key inside a part by its part', async () => {
      open();

      await choose(
        textFile(
          JSON.stringify({ format: 'credo-settings', version: 3, company: DEMO_CODE, banner: 1 }),
        ),
      );

      expect(await screen.findByText(file.unknown.replace('{{key}}', 'banner'))).toBeTruthy();

      await choose(
        textFile(
          JSON.stringify({
            format: 'credo-settings',
            version: 3,
            company: DEMO_CODE,
            pictures: { banner: null },
          }),
        ),
      );

      expect(
        await screen.findByText(
          file.unknownIn.replace('{{part}}', words.settings.pictures).replace('{{key}}', 'banner'),
        ),
      ).toBeTruthy();
    });

    it('names a setting left out, a rule of each kind and the formatted name’s and the description’s bounds', async () => {
      open();
      const wrong = {
        format: 'credo-settings',
        version: 3,
        company: 'hoa-sen',
        settings: {
          colour: '#2f7d6d',
          whiteHeader: 'x',
          languages: ['vi'],
          defaultLanguage: 'fr',
          formattedName: 'y'.repeat(1001),
          description: 'z'.repeat(201),
          name: '',
        },
      };
      delete (wrong.settings as Partial<typeof wrong.settings>).colour;

      await choose(textFile(JSON.stringify(wrong)));

      expect(
        await screen.findByText(file.missing.replace('{{setting}}', words.settings.colourBrand)),
      ).toBeTruthy();
      expect(screen.getByText(file.empty.replace('{{setting}}', words.settings.name))).toBeTruthy();
      expect(
        screen.getByText(file.switch.replace('{{setting}}', words.settings.whiteHeader)),
      ).toBeTruthy();
      expect(
        screen.getByText(file.language.replace('{{setting}}', words.settings.defaultLanguage)),
      ).toBeTruthy();
      expect(
        screen.getByText(
          file.tooLong
            .replace('{{setting}}', words.settings.formattedName)
            .replace('{{max}}', '1000'),
        ),
      ).toBeTruthy();
      expect(
        screen.getByText(
          file.tooLong.replace('{{setting}}', words.settings.description).replace('{{max}}', '200'),
        ),
      ).toBeTruthy();
    });

    it('A file of another version, or not a settings file, stands alone', async () => {
      open();

      await choose(
        textFile('{"format":"credo-settings","version":6,"company":"hoa-sen","settings":{}}'),
      );
      expect(await screen.findByText(file.version.replace('{{version}}', '6'))).toBeTruthy();

      await choose(textFile('[]'));
      expect(await screen.findByText(file.notSettings)).toBeTruthy();
      expect(screen.queryByText(file.version.replace('{{version}}', '5'))).toBeNull();
    });

    it('A file copied from another client says so, naming it, and shows only the settings that differ, now beside the file’s, its name too', async () => {
      open();

      await choose(await demoImportFile('en', 'settings'));

      expect(
        await screen.findByText(file.otherCompany.replace('{{company}}', 'hoa-sen')),
      ).toBeTruthy();
      const table = screen.getByRole('table');
      expect(
        within(table)
          .getAllByRole('columnheader')
          .map((one) => one.textContent),
      ).toEqual([file.colPart, file.colSetting, file.colNow, file.colFile]);
      const rows = within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) =>
          within(row)
            .getAllByRole('cell')
            .map((cell) => cell.textContent),
        );
      const now = paletteOfColour(DEMO_CONFIG.colour);
      const branding = words.settings.group.branding.name;
      expect(rows).toEqual([
        [branding, words.settings.name, 'Minh Phát', 'Hoa Sen'],
        [
          branding,
          words.settings.description,
          file.blank,
          'Vật liệu xây dựng, giao tận công trình',
        ],
        [
          branding,
          words.settings.colourBrand,
          now ? `${words.settings.palettes[now.name]} (${DEMO_CONFIG.colour})` : DEMO_CONFIG.colour,
          `${words.settings.palettes.brick} (#9e2d20)`,
        ],
        [words.operator.shown, words.settings.group.staff.name, words.lists.yes, words.lists.no],
        [
          words.setup.departments,
          'Kho',
          file.allowed.replace('{{items}}', WAREHOUSE_SEES),
          file.allowed.replace(
            '{{items}}',
            `${words.permissions.customers_canView}, ${WAREHOUSE_SEES}`,
          ),
        ],
        [words.setup.positions, 'Thủ kho', file.absent, file.blank],
      ]);
      expect(screen.getAllByText(file.blank)[0].tagName).toBe('SPAN');
      expect(screen.getAllByText(file.blank)[0].style.fontStyle).toBe('italic');
    });

    it('A changed setting is filed under the group of Settings that saves it', async () => {
      open();

      await choose(
        demoFile({
          prices: !DEMO_CONFIG.prices,
          stock: !DEMO_CONFIG.stock,
          reconcile: !DEMO_CONFIG.reconcile,
        }),
      );

      const rows = within(await screen.findByRole('table'))
        .getAllByRole('row')
        .slice(1);
      expect(rows.map((row) => within(row).getAllByRole('cell')[0]?.textContent)).toEqual([
        words.settings.group.prices.name,
        words.settings.group.stock.name,
        words.settings.group.reconcile.name,
      ]);
    });

    it('A switch is Yes or No, the languages are named, a formatted name is shown as its text and a colour that is no palette’s is its code', async () => {
      open();

      await choose(
        demoFile({
          whiteHeader: true,
          languages: ['en'],
          defaultLanguage: 'en',
          formattedName: '<b>Minh</b>',
          colour: '#123456',
        }),
      );

      const table = await screen.findByRole('table');
      const rows = Object.fromEntries(
        within(table)
          .getAllByRole('row')
          .slice(1)
          .map((row) => {
            const cells = within(row).getAllByRole('cell');
            return [cells[1].textContent, [cells[2].textContent, cells[3].textContent]];
          }),
      );
      expect(Object.keys(rows)).toEqual([
        words.settings.formattedName,
        words.settings.colourBrand,
        words.settings.whiteHeader,
        words.settings.languages,
        words.settings.defaultLanguage,
      ]);
      expect(rows[words.settings.formattedName]).toEqual([file.blank, '<b>Minh</b>']);
      expect(rows[words.settings.colourBrand][1]).toBe('#123456');
      expect(rows[words.settings.whiteHeader]).toEqual([words.lists.no, words.lists.yes]);
      expect(rows[words.settings.languages]).toEqual(['Tiếng Việt, English', 'English']);
      expect(rows[words.settings.defaultLanguage]).toEqual(['Tiếng Việt', 'English']);
      expect(screen.queryByText(file.otherCompany.replace('{{company}}', DEMO_CODE))).toBeNull();
    });

    it('A file that holds this client’s settings as they are, the languages in another order, says nothing changes', async () => {
      open();

      await choose(demoFile({ languages: ['en', 'vi'] }));

      expect(await screen.findByText(file.same)).toBeTruthy();
      expect(screen.queryByRole('table')).toBeNull();
      expect(screen.queryByText(file.otherCompany.replace('{{company}}', DEMO_CODE))).toBeNull();
    });

    it('Clearing the field drops the file and what it would change; choosing another reads it anew', async () => {
      open();
      await choose(await demoImportFile('en', 'settings'));
      expect(await screen.findByRole('table')).toBeTruthy();

      await userEvent.upload(field(), []);

      expect(screen.queryByRole('table')).toBeNull();
      expect(screen.queryByText(file.otherCompany.replace('{{company}}', 'hoa-sen'))).toBeNull();

      await userEvent.upload(field(), textFile('nope'));
      expect(await screen.findByText(file.notJson)).toBeTruthy();
    });

    it('holds its acts and its file box to the width of a field', async () => {
      open();
      await screen.findByRole('heading', { level: 2 });

      const narrow = `${WIDTHS.field / 16}rem`;
      const of = (el: HTMLElement) =>
        el.closest<HTMLElement>('[style*="max-width"]')?.style.maxWidth;
      expect(of(screen.getByRole('button', { name: file.download }))).toContain(`${narrow} `);
      expect(of(screen.getByTestId('settings-file-field'))).toContain(`${narrow} `);
      expect(of(screen.getByTestId('settings-file-note'))).toContain(`${narrow} `);
    });

    it('The import’s field sits in the box a PC’s width shows, its note in the box below it, and the copy in neither', async () => {
      open();
      await screen.findByRole('heading', { level: 2 });

      expect(screen.getByTestId('settings-file-field').className).toContain(
        'mantine-visible-from-lg',
      );
      expect(screen.getByTestId('settings-file-field').contains(field())).toBe(true);
      const note = screen.getByTestId('settings-file-note');
      expect(note.className).toContain('mantine-hidden-from-lg');
      expect(note.textContent).toBe(file.pcOnly);
      const download = screen.getByRole('button', { name: file.download });
      expect(download.closest('[data-testid="settings-file-field"]')).toBeNull();
      expect(download.closest('[data-testid="settings-file-note"]')).toBeNull();
      expect(screen.getByText(file.importTitle)).toBeTruthy();
    });
  });

  describe('the save', () => {
    afterEach(() => vi.useRealTimers());

    const kho = DEMO_STAFF_SETUP.departments.find((one) => one.name === 'Kho')!.id;
    /** The company with one list, which names a person. */
    const limited = () =>
      open({
        override: (spied) => {
          spied.getClientPresses.mockResolvedValue({
            presses: {
              'order/confirmed': { departments: [], people: 1, without: 1 },
            },
            version: null,
          });
        },
      });
    const presses = (of: Record<string, string[]>) =>
      textFile(settingsFileOf({ presses: of }, 'hoa-sen'));

    it('who presses is saved by the company’s department ids, with no person sent', async () => {
      const { api } = limited();
      expect(await screen.findByText(file.peopleNotHeld)).toBeTruthy();
      await choose(presses({ 'order/confirmed': ['Kho'], 'order/cancelled': [] }));

      const table = await screen.findByRole('table');
      expect(table.textContent).toContain(words.flow.who.everybody);
      expect(table.textContent).toContain(file.noDepartment);
      // the status's word beside its key
      const confirmed = 'New (order/confirmed)';
      expect(table.textContent).toContain(confirmed);
      expect(bar()?.textContent).toContain('2');
      await userEvent.click(save());

      await waitFor(() => expect(api.setClientPresses).toHaveBeenCalledOnce());
      expect(api.setClientPresses.mock.calls[0]).toEqual([
        DEMO_CODE,
        {
          presses: {
            'order/confirmed': { departments: [kho] },
            'order/cancelled': { departments: [] },
          },
          version: null,
        },
      ]);
    });

    it('the own fields of orders and of delivery notes are compared and saved, each over its own version', async () => {
      const of = (key: string, onNote?: true) => ({
        key,
        label: { vi: key, en: key },
        kind: 'text' as const,
        options: [],
        inList: false,
        ...(onNote ? { onNote } : {}),
      });
      const { api } = open();
      await choose(
        textFile(
          settingsFileOf(
            { orderFields: [of('channel', true)], deliveryFields: [of('packs')] },
            DEMO_CODE,
          ),
        ),
      );

      const table = await screen.findByRole('table');
      expect(table.textContent).toContain(words.setup.ownOnNote);
      await userEvent.click(save());

      await waitFor(() => expect(api.setClientDocumentFields).toHaveBeenCalledTimes(2));
      expect(api.setClientDocumentFields.mock.calls.map((call) => call[1])).toEqual([
        'orders',
        'deliveries',
      ]);
    });

    it('the reasons, the ready numbers, the slip, the steps and a field’s options are each said, now beside the file’s', async () => {
      const size = {
        key: 'size',
        label: { vi: 'Cỡ', en: 'Size' },
        kind: 'choices' as const,
        options: [{ value: 's', label: { vi: 'Nhỏ', en: 'Small' } }],
        inList: false,
        pickedOnOrder: true as const,
      };
      const { api } = open({
        override: (spied, original) =>
          spied.getClientProductSetup.mockImplementation(async (code) => {
            const doc = await original.getClientProductSetup(code);
            return { ...doc, setup: { ...doc.setup, customFields: [size] } };
          }),
      });
      const renamed = { ...size, options: [{ value: 's', label: { vi: 'Bé', en: 'Little' } }] };
      const slip = { on: true, phone: '0901234567' };

      await choose(
        textFile(
          settingsFileOf(
            {
              settings: {
                ...DEMO_CONFIG,
                cancelReasons: ['Hết hàng', 'Đổi ý'],
                quantityPicks: [10, 20],
                photoYears: 1,
                deliverySlip: slip,
                customerTracking: { on: true, phone: '0907500001' },
              },
              productFields: [renamed],
              line: { ...DEFAULT_LINE, confirmed: { word: { vi: 'Đã nhận', en: 'Taken' } } },
            },
            DEMO_CODE,
          ),
        ),
      );

      const table = await screen.findByRole('table');
      expect(table.textContent).toContain('Hết hàng, Đổi ý');
      expect(table.textContent).toContain('10, 20');
      expect(table.textContent).toContain(words.photoYears.yearsOne);
      expect(table.textContent).toContain(`${words.lists.yes}, ${phoneShown(slip.phone)}`);
      expect(table.textContent).toContain(`${words.lists.yes}, ${phoneShown('0907500001')}`);
      expect(table.textContent).toContain('size › s');
      // a step renamed alone is said by itself, with no line for the rest
      expect(table.textContent).toContain('Taken');
      expect(table.textContent).not.toContain(file.flowRest);
      expect(api.setClientSettings).not.toHaveBeenCalled();
    });

    it('a step renamed, an option added and a slip turned off are said', async () => {
      const size = {
        key: 'size',
        label: { vi: 'Cỡ', en: 'Size' },
        kind: 'choice' as const,
        options: [{ value: 's', label: { vi: 'Nhỏ', en: 'Small' } }],
        inList: false,
      };
      open({
        override: (spied, original) =>
          spied.getClientProductSetup.mockImplementation(async (code) => {
            const doc = await original.getClientProductSetup(code);
            return { ...doc, setup: { ...doc.setup, customFields: [size] } };
          }),
      });
      const more = {
        ...size,
        options: [...size.options, { value: 'xl', label: { vi: 'Rất lớn', en: 'Extra' } }],
      };

      await choose(
        textFile(
          settingsFileOf(
            {
              settings: { ...DEMO_CONFIG, deliverySlip: { on: false } },
              productFields: [more],
              line: {
                ...DEFAULT_LINE,
                confirmed: { word: { vi: 'Đã nhận', en: 'Taken' } },
                stock: { hold: 'confirmed', out: 'delivered' },
              },
            },
            DEMO_CODE,
          ),
        ),
      );

      const table = await screen.findByRole('table');
      expect(table.textContent).toContain('Taken');
      expect(table.textContent).toContain(file.flowRest);
      expect(table.textContent).toContain(`size › xl${file.absent}`);
      expect(within(table).getByRole('cell', { name: words.lists.no })).toBeTruthy();
    });

    it('an own field picked on orders is said so', async () => {
      open();

      await choose(
        textFile(
          settingsFileOf(
            {
              productFields: [
                {
                  key: 'shade',
                  label: { vi: 'Màu', en: 'Shade' },
                  kind: 'words',
                  options: [],
                  inList: false,
                  pickedOnOrder: true,
                },
              ],
            },
            DEMO_CODE,
          ),
        ),
      );

      expect((await screen.findByRole('table')).textContent).toContain(words.setup.ownPicked);
    });

    it('departments listed in another order are no change', async () => {
      const units = DEMO_STAFF_SETUP.departments.slice(0, 2);
      open({
        override: (spied) => {
          spied.getClientPresses.mockResolvedValue({
            presses: {
              'order/confirmed': {
                departments: units.map(({ id }) => id),
                people: 0,
                without: 0,
              },
            },
            version: null,
          });
        },
      });
      await choose(presses({ 'order/confirmed': units.map(({ name }) => name).reverse() }));

      expect(await screen.findByText(file.same)).toBeTruthy();
      expect(bar()).toBeNull();
    });

    it('a list for the step the file’s statuses give orders into is told, and nothing is saved', async () => {
      open();
      await choose(
        textFile(
          settingsFileOf(
            {
              line: {
                ...DEMO_OWN_LINE,
                given: { order: { word: { vi: 'Đã giao cho tài xế', en: 'Given' } } },
              },
              presses: { 'order/given': ['Kho'] },
            },
            'hoa-sen',
          ),
        ),
      );

      expect(
        await screen.findByText(
          /Given \(order\/given\) is where a given order goes\. List .*\(request\/waiting\)\.$/,
        ),
      ).toBeTruthy();
      expect(bar()).toBeNull();
    });

    it('a list for the step the goods left on is asked for on the note’s own step, and nothing is saved', async () => {
      open();
      await choose(presses({ 'order/left': ['Kho'] }));

      expect(
        await screen.findByText(/order\/left.* is where a given order goes\. List .*request\/left/),
      ).toBeTruthy();
      expect(bar()).toBeNull();
    });

    it('a department nobody holds and a step the statuses lack are told, and nothing is saved', async () => {
      open();
      await choose(presses({ 'order/confirmed': ['Kế toán'], 'order/packed': ['Kho'] }));

      expect(
        await screen.findByText(
          file.pressDepartment
            .replace('{{name}}', 'Kế toán')
            .replace('{{step}}', 'New (order/confirmed)'),
        ),
      ).toBeTruthy();
      expect(screen.getByText(file.pressStep.replace('{{step}}', 'order/packed'))).toBeTruthy();
      expect(screen.queryByText(file.peopleNotHeld)).toBeNull();
      expect(bar()).toBeNull();
    });
    const bar = () => screen.queryByTestId('save-bar');
    const save = () => screen.getByRole('button', { name: words.settings.save });
    const undo = () => within(bar()!).getByRole('button', { name: words.settings.undo });

    it('A file read shows the save bar naming the items that differ, part by part in the file’s order', async () => {
      open();
      expect(bar()).toBeNull();

      await choose(await demoImportFile('en', 'settings'));

      expect(
        within(await screen.findByTestId('save-bar')).getByText(
          words.settings.dirtyMany
            .replace('{{count}}', '6')
            .replace(
              '{{fields}}',
              `${words.settings.name}, ${words.settings.description}, ${words.settings.colourBrand}, ${words.operator.shown} › ${words.settings.group.staff.name}, ${words.setup.departments} › Kho, ${file.newItem.replace('{{item}}', `${words.setup.positions} › Thủ kho`)}`,
            ),
        ),
      ).toBeTruthy();
    });

    it('A file that names no choice about prices leaves the company’s own: the save sends it as it is held', async () => {
      const { api } = open();
      const noChoice = { ...DEMO_CONFIG, name: 'Hoa Sen Mới' } as Partial<typeof DEMO_CONFIG>;
      delete noChoice.prices;
      await choose(
        textFile(settingsFileOf({ settings: noChoice as typeof DEMO_CONFIG }, DEMO_CODE)),
      );
      await screen.findByTestId('save-bar');

      await userEvent.click(save());

      await waitFor(() => expect(api.setClientSettings).toHaveBeenCalledOnce());
      expect(api.setClientSettings.mock.calls[0][1].config).toEqual({
        ...DEMO_CONFIG,
        name: 'Hoa Sen Mới',
      });
    });

    it('A file that names a choice about prices sets it, and the table says it by its word, the company’s own “yes” or “no”', async () => {
      const { api } = open();
      await choose(demoFile({ prices: false }));

      expect(await screen.findByText(words.settings.prices.switch)).toBeTruthy();
      await userEvent.click(save());

      await waitFor(() => expect(api.setClientSettings).toHaveBeenCalledOnce());
      expect(api.setClientSettings.mock.calls[0][1].config.prices).toBe(false);
    });

    it('A company that has chosen nothing about prices shows a blank beside the file’s choice', async () => {
      open({
        override: (spied, original) =>
          spied.getClientSettings.mockImplementation(async (code) => {
            const doc = await original.getClientSettings(code);
            const { prices: _none, ...config } = doc.config;
            return { ...doc, config };
          }),
      });
      await choose(demoFile({ prices: false }));

      const row = (await screen.findByText(words.settings.prices.switch)).closest('tr')!;
      expect(within(row).getByText(file.blank)).toBeTruthy();
    });

    it('Save sends the file’s settings whole, once, with the version read; saved, “Saved” stands by the title, the file is cleared and the mark fades', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const { api } = open();
      await choose(demoFile({ name: 'Hoa Sen Mới' }));
      await screen.findByTestId('save-bar');
      const doc = (await api.getClientSettings.mock.results[0]?.value) as ConfigDoc;

      await userEvent.click(save());

      expect((await screen.findByRole('status')).textContent).toBe(words.settings.savedMark);
      expect(api.setClientSettings).toHaveBeenCalledOnce();
      expect(api.setClientSettings).toHaveBeenCalledWith(DEMO_CODE, {
        config: { ...DEMO_CONFIG, name: 'Hoa Sen Mới' },
        version: doc.version,
      });
      expect(bar()).toBeNull();
      expect(screen.queryByRole('table')).toBeNull();
      // The file field starts empty again, and the client's settings are the saved ones.
      expect(field().files).toHaveLength(0);
      expect((await api.getClientSettings(DEMO_CODE)).config.name).toBe('Hoa Sen Mới');
      act(() => void vi.advanceTimersByTime(SAVED_SHOWN_MS + 100));
      await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    });

    it('Undo drops the file and what it would change, saving nothing; the copy’s acts never submit the form', async () => {
      const { api } = open();
      await choose(await demoImportFile('en', 'settings'));
      await screen.findByTestId('save-bar');
      await userEvent.click(screen.getByRole('button', { name: file.download }));
      await userEvent.click(
        screen.getByRole('button', { name: `${file.copy}: ${file.copyAbout}` }),
      );
      expect(api.setClientSettings).not.toHaveBeenCalled();

      await userEvent.click(undo());

      expect(bar()).toBeNull();
      expect(screen.queryByRole('table')).toBeNull();
      expect(field().files).toHaveLength(0);
      expect(api.setClientSettings).not.toHaveBeenCalled();
    });

    /** The settings doc as a read gives it, with this version. */
    const settingsDoc = (config: typeof DEMO_CONFIG, version: string) =>
      ({ config, version, pictures: {} }) as unknown as ConfigDoc;
    /** Hoa Sen’s whole file changes the settings, the sign-in methods and the groups shown: three parts to save. */
    const wholeFile = () =>
      textFile(
        settingsFileOf(
          {
            settings: { ...DEMO_CONFIG, name: 'Hoa Sen' },
            shown: {
              branding: true,
              languages: true,
              staff: false,
              customers: true,
              orders: true,
              deliveries: true,
              reconcile: true,
              products: true,
              prices: true,
              stock: true,
              flow: true,
            },
            signInMethods: { code: true, email: true, qr: false, passkey: false },
          },
          'hoa-sen',
        ),
      );
    const names = (...parts: string[]) => parts.join(', ');

    it('Save sends each changed part over the version read, in order: the settings, the sign-in methods, the groups shown; a part already as the file is not sent; saved, the parts are the ones now and the file is cleared', async () => {
      const { api } = open();
      await choose(wholeFile());
      await screen.findByTestId('save-bar');
      const settings = (await api.getClientSettings.mock.results[0]?.value) as ConfigDoc;

      await userEvent.click(save());

      expect((await screen.findByRole('status')).textContent).toBe(words.settings.savedMark);
      expect(api.setClientSettings).toHaveBeenCalledExactlyOnceWith(DEMO_CODE, {
        config: { ...DEMO_CONFIG, name: 'Hoa Sen' },
        version: settings.version,
      });
      expect(api.setClientSignInMethods).toHaveBeenCalledExactlyOnceWith(DEMO_CODE, {
        methods: { code: true, email: true, qr: false, passkey: false },
        version: DEMO_MADE_TAG,
      });
      expect(api.setSettingsShown).toHaveBeenCalledExactlyOnceWith(DEMO_CODE, {
        shown: {
          branding: true,
          languages: true,
          staff: false,
          customers: true,
          orders: true,
          deliveries: true,
          reconcile: true,
          products: true,
          prices: true,
          stock: true,
          flow: true,
        },
        version: null,
      });
      expect(api.setStaffSwitches).not.toHaveBeenCalled();
      const at = (call: { mock: { invocationCallOrder: number[] } }) =>
        call.mock.invocationCallOrder[0];
      expect(at(api.setClientSettings)).toBeLessThan(at(api.setClientSignInMethods));
      expect(at(api.setClientSignInMethods)).toBeLessThan(at(api.setSettingsShown));
      expect(bar()).toBeNull();
      expect(field().files).toHaveLength(0);
      expect((await api.getSettingsShown(DEMO_CODE)).shown.staff).toBe(false);
    });

    it('The page reads the four parts, copies them whole, and names the parts a file does not hold', async () => {
      const { api } = open();
      await screen.findByRole('heading', { level: 2 });
      expect(api.getClientSettings).toHaveBeenCalledOnce();
      expect(api.getSettingsShown).toHaveBeenCalledOnce();
      expect(api.getClientSignInMethods).toHaveBeenCalledOnce();
      expect(api.getStaffSwitches).toHaveBeenCalledOnce();

      await choose(demoFile({ name: 'Hoa Sen Mới' }));

      expect(
        await screen.findByText(
          file.notHeld.replace(
            '{{parts}}',
            names(
              words.operator.shown,
              words.operator.methodsButton,
              words.operator.staffSwitches,
              words.setup.departments,
              words.setup.positions,
              words.setup.ownTitle,
              words.setup.numberingTitle,
              `${words.settings.group.customers.name} › ${words.lists.ownTitle}`,
              `${words.settings.group.products.name} › ${words.lists.ownTitle}`,
              words.operator.flow,
              words.settings.pictures,
            ),
          ),
        ),
      ).toBeTruthy();
    });

    describe('the statuses and rules', () => {
      const rows = async () =>
        within(await screen.findByRole('table'))
          .getAllByRole('row')
          .slice(1)
          .map((row) =>
            within(row)
              .getAllByRole('cell')
              .map((cell) => cell.textContent),
          );

      it('own-statuses#17: a file with the second config shows one row, the counts now beside the file’s, saves it over the version read, and the page then reads as the file', async () => {
        const { api } = open();
        await screen.findByRole('heading', { level: 2 });
        await choose(textFile(settingsFileOf({ line: DEMO_OWN_LINE }, 'hoa-sen')));

        // the counts first, then each step that reads otherwise, a row each
        const [counts, ...steps] = await rows();
        expect(counts).toEqual([
          words.operator.flow,
          words.operator.flow,
          words.settings.file.flowSummary.replace('{{steps}}', '2'),
          words.settings.file.flowSummary.replace('{{steps}}', '0'),
        ]);
        expect(steps).toContainEqual([
          words.operator.flow,
          'Confirmed (order/accepted)',
          'Đã xác nhận / Confirmed · Confirm',
          words.settings.file.absent,
        ]);
        await userEvent.click(save());

        expect((await screen.findByRole('status')).textContent).toBe(words.settings.savedMark);
        expect(api.setFlow).toHaveBeenCalledExactlyOnceWith(DEMO_CODE, {
          line: DEMO_OWN_LINE,
          version: null,
        });
        expect((await api.getFlow(DEMO_CODE)).line).toEqual(DEMO_OWN_LINE);
        await choose(textFile(settingsFileOf({ line: DEMO_OWN_LINE }, 'hoa-sen')));
        expect(await screen.findByText(file.same)).toBeTruthy();
      });

      it('own-statuses#17: a file whose config is refused says why and where, and sends nothing', async () => {
        const { api } = open();
        await screen.findByRole('heading', { level: 2 });
        const sent = JSON.parse(settingsFileOf({ line: DEMO_OWN_LINE }, 'hoa-sen')) as {
          line: { stock: { hold: string } };
        };
        sent.line.stock.hold = 'packed';
        await choose(textFile(JSON.stringify(sent)));

        expect(
          await screen.findByText(
            file.flow.replace('{{why}}', file.flowWhy.hold).replace('{{at}}', 'packed'),
          ),
        ).toBeTruthy();
        expect(screen.queryByTestId('save-bar')).toBeNull();
        expect(api.setFlow).not.toHaveBeenCalled();
      });

      it('own-statuses#17: a file with the default says nothing changes', async () => {
        open();
        await screen.findByRole('heading', { level: 2 });

        await choose(textFile(settingsFileOf({ line: DEFAULT_LINE }, 'hoa-sen')));
        expect(await screen.findByText(file.same)).toBeTruthy();
      });
    });

    describe('the customers’ and the products’ own fields', () => {
      const CUSTOMERS = `${words.settings.group.customers.name} › ${words.lists.ownTitle}`;
      const PRODUCTS = `${words.settings.group.products.name} › ${words.lists.ownTitle}`;
      const NEW_FIELD: CustomField = {
        key: 'vat',
        label: { vi: 'Thuế', en: 'VAT' },
        kind: 'text',
        options: [],
        inList: false,
      };
      const ordered = (call: { mock: { invocationCallOrder: number[] } }) =>
        call.mock.invocationCallOrder[0];

      it('a file with both parts shows each changed field under its list, saves one step a list after the staff setup, replacing by key and removing none, and the page then reads as the file', async () => {
        const { api } = open();
        await screen.findByRole('heading', { level: 2 });
        const customers = await api.getClientCustomerSetup(DEMO_CODE);
        const products = await api.getClientProductSetup(DEMO_CODE);
        const first = customers.setup.customFields[0];
        const changed = { ...first, inList: !first.inList };
        await choose(
          textFile(
            settingsFileOf(
              {
                positions: [{ name: 'Thủ kho', permissions: {} }],
                customerFields: [changed, NEW_FIELD],
                productFields: [NEW_FIELD],
              },
              'hoa-sen',
            ),
          ),
        );

        const rows = within(await screen.findByRole('table'))
          .getAllByRole('row')
          .slice(1)
          .map((row) => within(row).getAllByRole('cell')[0]?.textContent);
        const names = within(await screen.findByRole('table'))
          .getAllByRole('row')
          .slice(1)
          .map((row) => within(row).getAllByRole('cell')[1]?.textContent);
        expect(rows).toEqual([words.setup.positions, CUSTOMERS, CUSTOMERS, PRODUCTS]);
        expect(names).toEqual(['Thủ kho', first.key, 'vat', 'vat']);
        await userEvent.click(save());

        expect((await screen.findByRole('status')).textContent).toBe(words.settings.savedMark);
        expect(api.setClientCustomerSetup).toHaveBeenCalledExactlyOnceWith(
          DEMO_CODE,
          { customFields: [changed, ...customers.setup.customFields.slice(1), NEW_FIELD] },
          customers.version,
        );
        expect(api.setClientProductSetup).toHaveBeenCalledExactlyOnceWith(
          DEMO_CODE,
          { customFields: [...products.setup.customFields, NEW_FIELD] },
          products.version,
        );
        expect(ordered(api.setClientStaffSetup)).toBeLessThan(ordered(api.setClientCustomerSetup));
        expect(ordered(api.setClientCustomerSetup)).toBeLessThan(
          ordered(api.setClientProductSetup),
        );
      });

      it('a file written before these parts changes no custom field and sends neither step', async () => {
        const { api } = open();
        await screen.findByRole('heading', { level: 2 });
        await choose(
          textFile(
            settingsFileOf({ positions: [{ name: 'Thủ kho', permissions: {} }] }, 'hoa-sen'),
          ),
        );
        await screen.findByTestId('save-bar');

        await userEvent.click(save());

        expect((await screen.findByRole('status')).textContent).toBe(words.settings.savedMark);
        expect(api.setClientCustomerSetup).not.toHaveBeenCalled();
        expect(api.setClientProductSetup).not.toHaveBeenCalled();
      });

      it('a conflict on the customers’ step leaves the staff setup saved and the products’ step unsent, and says which saved', async () => {
        const { api } = open({
          override: (spied) => {
            spied.setClientCustomerSetup.mockResolvedValueOnce({ kind: 'conflict' });
          },
        });
        await screen.findByRole('heading', { level: 2 });
        await choose(
          textFile(
            settingsFileOf(
              {
                positions: [{ name: 'Thủ kho', permissions: {} }],
                customerFields: [NEW_FIELD],
                productFields: [NEW_FIELD],
              },
              'hoa-sen',
            ),
          ),
        );
        await screen.findByTestId('save-bar');

        await userEvent.click(save());

        expect(
          await screen.findByText(
            `${file.savedParts.replace('{{saved}}', `${words.setup.positions}`)} ${file.stoppedConflict.replace('{{part}}', CUSTOMERS)}`,
          ),
        ).toBeTruthy();
        expect(api.setClientProductSetup).not.toHaveBeenCalled();
      });

      it('a refused key and too many name their list', async () => {
        open();
        await screen.findByRole('heading', { level: 2 });
        await choose(
          textFile(
            JSON.stringify({
              format: 'credo-settings',
              version: 3,
              company: 'hoa-sen',
              productFields: [{ ...NEW_FIELD, key: 'note' }],
            }),
          ),
        );

        expect(
          await screen.findByText(`${PRODUCTS}: ${file.fieldKey.replace('{{key}}', 'note')}`),
        ).toBeTruthy();

        const many = Array.from({ length: MAX_CUSTOM_FIELDS }, (_, at) => ({
          ...NEW_FIELD,
          key: `n${at}`,
        }));
        await choose(textFile(settingsFileOf({ customerFields: many }, 'hoa-sen')));

        expect(
          await screen.findByText(
            file.fieldsMostIn
              .replace('{{part}}', CUSTOMERS)
              .replace('{{count}}', String(MAX_CUSTOM_FIELDS + DEMO_CUSTOMER_FIELDS.length))
              .replace('{{max}}', String(MAX_CUSTOM_FIELDS)),
          ),
        ).toBeTruthy();
        expect(bar()).toBeNull();
      });

      it('a file from before these groups (three named) read into a company where credo hid Customers neither lists them as a change nor shows them again on a save', async () => {
        const { api } = open({
          override: (spied, original) => {
            spied.getSettingsShown.mockImplementation(async (code) => {
              const read = await original.getSettingsShown(code);
              return { ...read, shown: { ...read.shown, customers: false } };
            });
          },
        });
        await screen.findByRole('heading', { level: 2 });
        const old = { branding: true, languages: true, staff: true };
        const named = (shown: object) =>
          textFile(
            JSON.stringify({ format: 'credo-settings', version: 3, company: DEMO_CODE, shown }),
          );

        await choose(named(old));

        expect(await screen.findByText(file.same)).toBeTruthy();
        expect(bar()).toBeNull();

        await choose(named({ ...old, staff: false }));
        await screen.findByTestId('save-bar');
        await userEvent.click(save());

        await waitFor(() => expect(api.setSettingsShown).toHaveBeenCalledOnce());
        expect(vi.mocked(api.setSettingsShown).mock.calls[0][1].shown).toEqual({
          branding: true,
          languages: true,
          staff: false,
          customers: false,
          orders: true,
          deliveries: true,
          reconcile: true,
          products: true,
          prices: true,
          stock: true,
          flow: true,
        });
      });

      it('a customers part that is no list is told as a list', async () => {
        open();
        await screen.findByRole('heading', { level: 2 });
        await choose(
          textFile(
            JSON.stringify({
              format: 'credo-settings',
              version: 3,
              company: 'hoa-sen',
              customerFields: 'x',
            }),
          ),
        );

        expect(await screen.findByText(file.partList.replace('{{part}}', CUSTOMERS))).toBeTruthy();
      });
    });

    describe('the pictures', () => {
      const png = 'data:image/png;base64,iVBORw0KGgo=';
      /** Hoa Sen stores a logo; its address as a file names it, and the file of the pictures alone. */
      async function hoaSenLogo(api: ReturnType<typeof open>['api'], kind: 'logo' = 'logo') {
        const now = await api.getClientSettings('hoa-sen');
        const saved = await api.setClientPicture('hoa-sen', kind, png, now.pictures[kind]!.version);
        const version = saved.kind === 'saved' ? saved.doc.pictures[kind]!.version : '';
        const named = (address: string | null) =>
          textFile(settingsFileOf({ pictures: { [kind]: address } }, 'hoa-sen'));
        return { version, named, address: pictureAddress('hoa-sen', kind, version) };
      }

      it('A file naming another client’s logo shows both small, Save copies it over the tag read, and nothing is left to compare', async () => {
        const { api } = open();
        await screen.findByRole('heading', { level: 2 });
        const { version, named, address } = await hoaSenLogo(api);
        const before = (await api.getClientSettings(DEMO_CODE)).pictures.logo!.version;

        await choose(named(address));

        const row = within(await screen.findByRole('table')).getAllByRole('row')[1];
        const cells = within(row).getAllByRole('cell');
        expect(cells[0]?.textContent).toBe(words.settings.group.branding.name);
        expect(cells[1]?.textContent).toBe(words.settings.logo);
        expect(within(cells[2]).getByRole('img').getAttribute('src')).toContain('data:image');
        expect(within(cells[3]).getByRole('img').getAttribute('src')).toBe(png);
        expect(
          within(screen.getByTestId('save-bar')).getByText(
            words.settings.dirty
              .replace('{{count}}', '1')
              .replace('{{fields}}', `${words.settings.pictures} › ${words.settings.logo}`),
          ),
        ).toBeTruthy();

        await userEvent.click(save());

        expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
        expect(api.copyClientPicture).toHaveBeenCalledExactlyOnceWith(
          DEMO_CODE,
          'logo',
          { code: 'hoa-sen', version },
          before,
        );
        expect((await api.getClientSettings(DEMO_CODE)).pictures.logo?.address).toBe(png);
        expect(bar()).toBeNull();
      });

      it('A null line, a picture the client holds already and a kind left out change nothing and read no other client', async () => {
        const { api } = open();
        await screen.findByRole('heading', { level: 2 });
        const own = (await api.getClientSettings(DEMO_CODE)).pictures.logo!.version;
        const calls = api.getClientSettings.mock.calls.length;

        await choose(
          textFile(
            settingsFileOf(
              { pictures: { logo: pictureAddress('hoa-sen', 'logo', own), 'app-icon': null } },
              'hoa-sen',
            ),
          ),
        );

        expect(await screen.findByText(file.same)).toBeTruthy();
        expect(api.getClientSettings).toHaveBeenCalledTimes(calls);
      });

      it('A picture changed or removed since the file was taken refuses the file, naming the picture and the client; a client that is gone or moving the same', async () => {
        const { api } = open();
        await screen.findByRole('heading', { level: 2 });
        const { named, address } = await hoaSenLogo(api);
        const later = await api.getClientSettings('hoa-sen');
        await api.setClientPicture('hoa-sen', 'logo', null, later.pictures.logo!.version);

        await choose(named(address));

        const said = file.pictureGone
          .replace('{{picture}}', words.settings.logo)
          .replace('{{company}}', 'hoa-sen');
        expect(await screen.findByText(said)).toBeTruthy();
        expect(screen.queryByRole('table')).toBeNull();
        expect(screen.queryByTestId('save-bar')).toBeNull();

        await choose(
          textFile(
            settingsFileOf(
              {
                pictures: { logo: pictureAddress('gone-co', 'logo', '00000000000000000000000004') },
              },
              'gone-co',
            ),
          ),
        );

        expect(
          await screen.findByText(
            file.pictureGone
              .replace('{{picture}}', words.settings.logo)
              .replace('{{company}}', 'gone-co'),
          ),
        ).toBeTruthy();
      });

      it('A client whose read moves (409) is a problem too, and a read that fails otherwise says so with no table', async () => {
        const { api } = open({
          override: (spied, original) => {
            spied.getClientSettings.mockImplementation((code) =>
              code === 'moving-co'
                ? Promise.reject(new ApiError(409))
                : code === 'down-co'
                  ? Promise.reject(new ApiError(500))
                  : original.getClientSettings(code),
            );
          },
        });
        await screen.findByRole('heading', { level: 2 });

        await choose(
          textFile(
            settingsFileOf(
              {
                pictures: {
                  logo: pictureAddress('moving-co', 'logo', '00000000000000000000000004'),
                },
              },
              'moving-co',
            ),
          ),
        );
        expect(
          await screen.findByText(
            file.pictureGone
              .replace('{{picture}}', words.settings.logo)
              .replace('{{company}}', 'moving-co'),
          ),
        ).toBeTruthy();

        await choose(
          textFile(
            settingsFileOf(
              {
                pictures: { logo: pictureAddress('down-co', 'logo', '00000000000000000000000004') },
              },
              'down-co',
            ),
          ),
        );
        expect(await screen.findByText(words.common.loadFailed)).toBeTruthy();
        expect(screen.queryByRole('table')).toBeNull();
        expect(api.getClientSettings).toHaveBeenCalled();
      });

      it('A picture copied over a client that stores none, and over a drawn icon, is sent over no tag', async () => {
        const { api } = open();
        await screen.findByRole('heading', { level: 2 });
        const hoaSen = await api.getClientSettings('hoa-sen');
        const light = await api.setClientPicture('hoa-sen', 'logo-on-colour', png, null);
        const icon = await api.setClientPicture(
          'hoa-sen',
          'app-icon',
          png,
          hoaSen.pictures['app-icon']!.version || null,
        );
        const addressOf = (done: typeof light, kind: 'logo-on-colour' | 'app-icon') =>
          pictureAddress(
            'hoa-sen',
            kind,
            done.kind === 'saved' ? done.doc.pictures[kind]!.version : '',
          );

        await choose(
          textFile(
            settingsFileOf(
              {
                pictures: {
                  'logo-on-colour': addressOf(light, 'logo-on-colour'),
                  'app-icon': addressOf(icon, 'app-icon'),
                },
              },
              'hoa-sen',
            ),
          ),
        );
        const rows = within(await screen.findByRole('table'))
          .getAllByRole('row')
          .slice(1);
        expect(within(rows[0]).getAllByRole('cell')[2]?.textContent).toBe(file.absent);
        await userEvent.click(save());

        expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
        expect(api.copyClientPicture.mock.calls.map((call) => [call[1], call[3]])).toEqual([
          ['logo-on-colour', null],
          ['app-icon', null],
        ]);
      });

      it('A failed read of a file chosen before is dropped as a newer one is', async () => {
        let fail: (error: unknown) => void = () => undefined;
        open({
          override: (spied, original) => {
            spied.getClientSettings.mockImplementation((code) =>
              code === 'slow-co'
                ? new Promise<ConfigDoc>((_, reject) => {
                    fail = reject;
                  })
                : original.getClientSettings(code),
            );
          },
        });
        await screen.findByRole('heading', { level: 2 });
        await choose(
          textFile(
            settingsFileOf(
              {
                pictures: { logo: pictureAddress('slow-co', 'logo', '00000000000000000000000004') },
              },
              'slow-co',
            ),
          ),
        );
        await choose(demoFile({ name: 'Hoa Sen Mới' }));
        expect(await screen.findByRole('table')).toBeTruthy();

        fail(new ApiError(500));

        await waitFor(() => expect(screen.queryByText(words.common.loadFailed)).toBeNull());
        expect(screen.getByRole('table')).toBeTruthy();
      });

      it('A 401 on a client’s read opens the prompt', async () => {
        open({
          override: (spied, original) => {
            spied.getClientSettings.mockImplementation((code) =>
              code === 'moving-co'
                ? Promise.reject(new ApiError(401))
                : original.getClientSettings(code),
            );
          },
        });
        await screen.findByRole('heading', { level: 2 });

        await choose(
          textFile(
            settingsFileOf(
              {
                pictures: {
                  logo: pictureAddress('moving-co', 'logo', '00000000000000000000000004'),
                },
              },
              'moving-co',
            ),
          ),
        );

        expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
      });

      it('A newer choice wins over a read of the clients still coming', async () => {
        let release: (doc: ConfigDoc) => void = () => undefined;
        const { api } = open({
          override: (spied, original) => {
            spied.getClientSettings.mockImplementation((code) =>
              code === 'slow-co'
                ? new Promise<ConfigDoc>((resolve) => {
                    release = resolve;
                  })
                : original.getClientSettings(code),
            );
          },
        });
        await screen.findByRole('heading', { level: 2 });
        const logo = pictureAddress('slow-co', 'logo', '00000000000000000000000004');

        await choose(textFile(settingsFileOf({ pictures: { logo } }, 'slow-co')));
        await choose(demoFile({ name: 'Hoa Sen Mới' }));
        expect(await screen.findByRole('table')).toBeTruthy();
        release(await api.getClientSettings('hoa-sen'));

        await waitFor(() => expect(screen.getAllByRole('row').length).toBeGreaterThan(1));
        // The late read of the first file's client would draw this problem line; the newer choice drops it.
        expect(
          screen.queryByText(
            file.pictureGone
              .replace('{{picture}}', words.settings.logo)
              .replace('{{company}}', 'slow-co'),
          ),
        ).toBeNull();
      });

      it('A 400 at the copy stops there as the server’s refusal, reads the clients again and names the picture that is gone; the file is kept', async () => {
        const { api } = open({
          override: (spied) => {
            spied.copyClientPicture.mockRejectedValueOnce(new ApiError(400));
          },
        });
        await screen.findByRole('heading', { level: 2 });
        const { named, address } = await hoaSenLogo(api);
        await choose(named(address));
        await screen.findByTestId('save-bar');
        const later = await api.getClientSettings('hoa-sen');
        await api.setClientPicture('hoa-sen', 'logo', null, later.pictures.logo!.version);

        await userEvent.click(save());

        expect(
          await screen.findByText(file.stoppedRefused.replace('{{part}}', words.settings.pictures)),
        ).toBeTruthy();
        expect(
          await screen.findByText(
            file.pictureGone
              .replace('{{picture}}', words.settings.logo)
              .replace('{{company}}', 'hoa-sen'),
          ),
        ).toBeTruthy();
      });

      it('A conflict at a copy stops there, saying the pictures were not saved, and sends nothing after them', async () => {
        const { api } = open({
          override: (spied, original) => {
            spied.copyClientPicture.mockImplementationOnce(async (code, kind, from, version) => {
              await original.setClientPicture(code, kind, png.replace('Kg', 'KgAA'), version);
              return original.copyClientPicture(code, kind, from, version);
            });
          },
        });
        await screen.findByRole('heading', { level: 2 });
        const { address } = await hoaSenLogo(api);
        await choose(
          textFile(
            settingsFileOf(
              {
                settings: { ...DEMO_CONFIG, name: 'Hoa Sen Mới' },
                pictures: { logo: address },
                departments: [{ name: 'Xe', permissions: {} }],
              },
              'hoa-sen',
            ),
          ),
        );
        await screen.findByTestId('save-bar');

        await userEvent.click(save());

        expect(
          await screen.findByText(
            `${file.savedParts.replace('{{saved}}', settingsName)} ${file.stoppedConflict.replace('{{part}}', words.settings.pictures)}`,
          ),
        ).toBeTruthy();
        expect(api.setClientSettings).toHaveBeenCalledOnce();
        expect(api.setClientStaffSetup).not.toHaveBeenCalled();
      });

      it('The pictures are copied after the settings and before the staff setup', async () => {
        const { api } = open();
        await screen.findByRole('heading', { level: 2 });
        const { address } = await hoaSenLogo(api);
        await choose(
          textFile(
            settingsFileOf(
              {
                settings: { ...DEMO_CONFIG, name: 'Hoa Sen Mới' },
                pictures: { logo: address },
                departments: [{ name: 'Xe', permissions: {} }],
              },
              'hoa-sen',
            ),
          ),
        );
        await screen.findByTestId('save-bar');

        await userEvent.click(save());

        expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
        const at = (call: { mock: { invocationCallOrder: number[] } }) =>
          call.mock.invocationCallOrder[0];
        expect(at(api.setClientSettings)).toBeLessThan(at(api.copyClientPicture));
        expect(at(api.copyClientPicture)).toBeLessThan(at(api.setClientStaffSetup));
      });

      it('A stop at the second copy names the first picture as saved, not the pictures as a whole, and the table no longer shows it', async () => {
        let copies = 0;
        const { api } = open({
          override: (spied, original) => {
            spied.copyClientPicture.mockImplementation((code, kind, from, version) =>
              ++copies === 1
                ? original.copyClientPicture(code, kind, from, version)
                : Promise.resolve({ kind: 'conflict' as const, doc: null }),
            );
          },
        });
        await screen.findByRole('heading', { level: 2 });
        const { address } = await hoaSenLogo(api);
        const icon = await api.getClientSettings('hoa-sen');
        const made = await api.setClientPicture(
          'hoa-sen',
          'tab-icon',
          png,
          icon.pictures['tab-icon']?.version || null,
        );
        const iconAddress = pictureAddress(
          'hoa-sen',
          'tab-icon',
          made.kind === 'saved' ? made.doc.pictures['tab-icon']!.version : '',
        );
        await choose(
          textFile(
            settingsFileOf({ pictures: { logo: address, 'tab-icon': iconAddress } }, 'hoa-sen'),
          ),
        );
        await screen.findByTestId('save-bar');

        await userEvent.click(save());

        expect(
          await screen.findByText(
            `${file.savedParts.replace('{{saved}}', `${words.settings.pictures} › ${words.settings.logo}`)} ${file.stoppedConflict.replace('{{part}}', words.settings.pictures)}`,
          ),
        ).toBeTruthy();
        const cells = within(await screen.findByRole('table'))
          .getAllByRole('cell')
          .map((cell) => cell.textContent);
        expect(cells).toContain(words.settings.tabIcon);
        expect(cells).not.toContain(words.settings.logo);
      });

      it('A file chosen while a save runs is compared as it was chosen, though the save copied a picture and stopped', async () => {
        let stop = () => undefined as void;
        const { api } = open({
          override: (spied) => {
            spied.setClientStaffSetup.mockImplementationOnce(
              () =>
                new Promise((resolve) => {
                  stop = () => resolve({ kind: 'conflict' });
                }),
            );
          },
        });
        await screen.findByRole('heading', { level: 2 });
        const { named, address } = await hoaSenLogo(api);
        const departments = [{ name: 'Xe', permissions: {} }];
        await choose(
          textFile(settingsFileOf({ pictures: { logo: address }, departments }, 'hoa-sen')),
        );
        await screen.findByTestId('save-bar');
        await userEvent.click(save());
        await waitFor(() => expect(api.setClientStaffSetup).toHaveBeenCalledOnce());

        await choose(named(address));
        stop();

        await screen.findByText(file.stoppedConflict.split('{{part}}')[0], { exact: false });
        const row = within(await screen.findByRole('table')).getAllByRole('row')[1];
        expect(within(row).getAllByRole('cell')[1]?.textContent).toBe(words.settings.logo);
      });
    });

    it('A file that holds one part alone shows that part’s rows, a tick as Yes or No', async () => {
      open();

      await choose(
        textFile(
          settingsFileOf(
            {
              staffSwitches: {
                avatar: true,
                personalPhone: false,
                shortName: false,
                idCard: false,
                licence: false,
                birthDate: false,
                startDate: false,
                address: false,
              },
            },
            DEMO_CODE,
          ),
        ),
      );

      const row = within(await screen.findByRole('table')).getAllByRole('row')[1];
      expect(
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent),
      ).toEqual([
        words.operator.staffSwitches,
        words.setup.fieldShortName,
        words.lists.yes,
        words.lists.no,
      ]);
    });

    it('A save over newer settings stops at the first part, says so, compares the file with them, keeps it, and the next Save sends their version', async () => {
      const newer = { ...DEMO_CONFIG, colour: '#123456' };
      const { api } = open({
        override: (spied) => {
          spied.getClientSettings
            .mockResolvedValueOnce(settingsDoc(DEMO_CONFIG, 'v1'))
            .mockResolvedValueOnce(settingsDoc(newer, 'v9'));
          spied.setClientSettings.mockResolvedValueOnce({
            kind: 'conflict',
            current: settingsDoc(newer, 'v9'),
          });
        },
      });
      await choose(demoFile({ colour: '#9e2d20' }));
      await screen.findByTestId('save-bar');

      await userEvent.click(save());

      expect(
        await screen.findByText(file.stoppedConflict.replace('{{part}}', settingsName)),
      ).toBeTruthy();
      const row = within(screen.getByRole('table')).getAllByRole('row')[1];
      expect(within(row).getAllByRole('cell')[2]?.textContent).toContain('#123456');
      expect(bar()).not.toBeNull();

      await userEvent.click(save());

      await waitFor(() => expect(api.setClientSettings).toHaveBeenCalledTimes(2));
      expect(api.setClientSettings.mock.calls[1]?.[1].version).toBe('v9');
    });

    it('A conflict at the third part leaves the first two saved, says so, compares anew, keeps the file, and Save sends the rest', async () => {
      const newer = {
        shown: {
          branding: false,
          languages: true,
          staff: true,
          customers: true,
          orders: true,
          deliveries: true,
          reconcile: true,
          products: true,
          prices: true,
          stock: true,
          flow: true,
        },
        version: 'v9',
      };
      const { api } = open({
        override: (spied) => {
          spied.getSettingsShown
            .mockResolvedValueOnce({
              shown: {
                branding: true,
                languages: true,
                staff: true,
                customers: true,
                orders: true,
                deliveries: true,
                reconcile: true,
                products: true,
                prices: true,
                stock: true,
                flow: true,
              },
              version: null,
            })
            .mockResolvedValueOnce(newer);
          spied.setSettingsShown
            .mockResolvedValueOnce({ kind: 'conflict', current: newer })
            .mockResolvedValueOnce({
              kind: 'saved',
              doc: {
                shown: {
                  branding: true,
                  languages: true,
                  staff: false,
                  customers: true,
                  orders: true,
                  deliveries: true,
                  reconcile: true,
                  products: true,
                  prices: true,
                  stock: true,
                  flow: true,
                },
                version: 'v10',
              },
            });
        },
      });
      await choose(wholeFile());
      await screen.findByTestId('save-bar');

      await userEvent.click(save());

      const said = `${file.savedParts.replace(
        '{{saved}}',
        names(settingsName, words.operator.methodsButton),
      )} ${file.stoppedConflict.replace('{{part}}', words.operator.shown)}`;
      expect(await screen.findByText(said)).toBeTruthy();
      expect(api.setClientSettings).toHaveBeenCalledOnce();
      expect(api.setClientSignInMethods).toHaveBeenCalledOnce();
      // Compared anew: the table holds what still differs, the groups shown, now beside the file's.
      const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
      expect(rows.map((row) => within(row).getAllByRole('cell')[1]?.textContent)).toEqual([
        words.settings.group.branding.name,
        words.settings.group.staff.name,
      ]);
      expect(screen.queryByText(words.settings.savedMark)).toBeNull();

      await userEvent.click(save());

      await waitFor(() => expect(api.setSettingsShown).toHaveBeenCalledTimes(2));
      expect(api.setSettingsShown.mock.calls[1]?.[1]).toEqual({
        shown: {
          branding: true,
          languages: true,
          staff: false,
          customers: true,
          orders: true,
          deliveries: true,
          reconcile: true,
          products: true,
          prices: true,
          stock: true,
          flow: true,
        },
        version: 'v9',
      });
      expect(api.setClientSettings).toHaveBeenCalledOnce();
      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    });

    it('The staff record’s items are sent after the settings and before the sign-in methods', async () => {
      const { api } = open();
      const off = {
        avatar: false,
        personalPhone: false,
        shortName: false,
        idCard: false,
        licence: false,
        birthDate: false,
        startDate: false,
        address: false,
      };
      await choose(
        textFile(
          settingsFileOf(
            {
              settings: { ...DEMO_CONFIG, name: 'Hoa Sen' },
              signInMethods: { code: true, email: true, qr: false, passkey: false },
              staffSwitches: off,
            },
            'hoa-sen',
          ),
        ),
      );
      await screen.findByTestId('save-bar');

      await userEvent.click(save());

      await screen.findByText(words.settings.savedMark);
      expect(api.setStaffSwitches).toHaveBeenCalledExactlyOnceWith(DEMO_CODE, {
        switches: off,
        version: DEMO_MADE_TAG,
      });
      const at = (call: { mock: { invocationCallOrder: number[] } }) =>
        call.mock.invocationCallOrder[0];
      expect(at(api.setClientSettings)).toBeLessThan(at(api.setStaffSwitches));
      expect(at(api.setStaffSwitches)).toBeLessThan(at(api.setClientSignInMethods));
    });

    /** The demo company's staff parts as its page read them, with these changes. */
    const staffFile = async (
      api: ReturnType<typeof open>['api'],
      change: (parts: ReturnType<typeof staffPartsOf>) => Partial<ReturnType<typeof staffPartsOf>>,
    ) => {
      const reply = (await api.getClientStaffSetup.mock.results[0]?.value) as ClientStaffSetupReply;
      return textFile(settingsFileOf(change(staffPartsOf(reply.setup)), DEMO_CODE));
    };
    const SIZE = {
      key: 'size',
      label: { vi: 'Cỡ', en: 'Size' },
      kind: 'choice' as const,
      options: [
        { value: 's', label: { vi: 'Nhỏ', en: 'Small' } },
        { value: 'l', label: { vi: 'Lớn', en: 'Large' } },
      ],
      inList: true,
    };

    it('The staff parts show what they change: a unit new or with other permissions, an own field new or changed, the numbering’s items, each now beside the file’s', async () => {
      const { api } = open();
      await screen.findByRole('heading', { level: 2 });

      await choose(
        await staffFile(api, (parts) => ({
          departments: [
            { name: 'Kho', permissions: { 'staff.canView': false, 'orders.canView': true } },
            { name: 'Xe', permissions: { 'staff.canView': true } },
          ],
          positions: [{ name: 'Thực tập', permissions: {} }],
          customFields: [
            { ...parts.customFields[0], inList: !parts.customFields[0].inList },
            SIZE,
            {
              key: 'badge',
              label: { vi: 'Thẻ', en: 'Badge' },
              kind: 'text',
              options: [],
              inList: false,
            },
          ],
          numbering: { prefix: '', digits: 4 },
        })),
      );

      const rows = within(await screen.findByRole('table'))
        .getAllByRole('row')
        .slice(1)
        .map((row) =>
          within(row)
            .getAllByRole('cell')
            .map((cell) => cell.textContent),
        );
      const first = DEMO_STAFF_SETUP.customFields![0];
      expect(rows).toEqual([
        [
          words.setup.departments,
          'Kho',
          file.allowed.replace('{{items}}', WAREHOUSE_SEES),
          `${file.allowed.replace('{{items}}', words.permissions.orders_canView)}; ${file.denied.replace('{{items}}', words.permissions.staff_canView)}`,
        ],
        [
          words.setup.departments,
          'Xe',
          file.absent,
          file.allowed.replace('{{items}}', words.permissions.staff_canView),
        ],
        [
          words.setup.positions,
          'Thực tập',
          file.denied.replace('{{items}}', words.permissions.staff_canEdit),
          file.blank,
        ],
        [
          words.setup.ownTitle,
          first.key,
          expect.stringContaining(first.label.en),
          expect.stringContaining(first.label.en),
        ],
        [
          words.setup.ownTitle,
          'size',
          file.absent,
          `Cỡ / Size · ${words.setup.ownKindChoice} · ${file.options.replace('{{count}}', '2')} · ${file.inList}`,
        ],
        [words.setup.ownTitle, 'badge', file.absent, `Thẻ / Badge · ${words.setup.ownKindText}`],
        [words.setup.numberingTitle, words.setup.numberingPrefix, 'EMP-', file.blank],
      ]);
    });

    it('Save sends the merged setup once over the version read, after the settings and before the staff record’s items; the people’s units keep their ids, the setup’s extra and its record items stay, nothing is removed', async () => {
      const { api } = open();
      await screen.findByRole('heading', { level: 2 });
      const read = (await api.getClientStaffSetup.mock.results[0]?.value) as ClientStaffSetupReply;
      await choose(
        textFile(
          settingsFileOf(
            {
              settings: { ...DEMO_CONFIG, name: 'Hoa Sen' },
              departments: [{ name: 'Kho', permissions: { 'orders.canView': true } }],
              positions: [{ name: 'Thủ kho', permissions: {} }],
              customFields: [SIZE],
              numbering: { prefix: 'NV-', digits: 4 },
              staffSwitches: {
                avatar: false,
                personalPhone: false,
                shortName: false,
                idCard: false,
                licence: false,
                birthDate: false,
                startDate: false,
                address: false,
              },
            },
            'hoa-sen',
          ),
        ),
      );
      await screen.findByTestId('save-bar');

      await userEvent.click(save());

      expect((await screen.findByRole('status')).textContent).toBe(words.settings.savedMark);
      const { setup } = mergeStaff(
        {
          departments: [{ name: 'Kho', permissions: { 'orders.canView': true } }],
          positions: [{ name: 'Thủ kho', permissions: {} }],
          customFields: [SIZE],
          numbering: { prefix: 'NV-', digits: 4 },
        },
        read.setup,
      );
      expect(api.setClientStaffSetup).toHaveBeenCalledExactlyOnceWith(
        DEMO_CODE,
        setup,
        read.version,
      );
      expect(setup.departments.map((unit) => unit.name)).toEqual(
        read.setup.departments.map((unit) => unit.name),
      );
      expect(setup.positions.at(-1)).toEqual({ name: 'Thủ kho', permissions: {}, extra: {} });
      expect(setup.customFields).toEqual([...(read.setup.customFields ?? []), SIZE]);
      const at = (call: { mock: { invocationCallOrder: number[] } }) =>
        call.mock.invocationCallOrder[0];
      expect(at(api.setClientSettings)).toBeLessThan(at(api.setClientStaffSetup));
      expect(at(api.setClientStaffSetup)).toBeLessThan(at(api.setStaffSwitches));
      expect(
        (await api.getClientStaffSetup(DEMO_CODE)).setup.departments.map((unit) => unit.id),
      ).toEqual(read.setup.departments.map((unit) => unit.id));
    });

    it('A file whose staff parts match the client’s changes nothing and sends nothing', async () => {
      const { api } = open();
      await screen.findByRole('heading', { level: 2 });

      await choose(await staffFile(api, (parts) => parts));

      expect(await screen.findByText(file.same)).toBeTruthy();
      expect(bar()).toBeNull();
    });

    it('A conflict on the staff setup leaves the settings saved, names the first changed staff part, compares anew and keeps the file', async () => {
      const { api } = open({
        override: (spied) => {
          spied.setClientStaffSetup.mockResolvedValueOnce({ kind: 'conflict' });
        },
      });
      await screen.findByRole('heading', { level: 2 });
      await choose(
        textFile(
          settingsFileOf(
            {
              settings: { ...DEMO_CONFIG, name: 'Hoa Sen' },
              positions: [{ name: 'Thủ kho', permissions: {} }],
              numbering: { prefix: 'NV-', digits: 4 },
            },
            'hoa-sen',
          ),
        ),
      );
      await screen.findByTestId('save-bar');

      await userEvent.click(save());

      expect(
        await screen.findByText(
          `${file.savedParts.replace('{{saved}}', settingsName)} ${file.stoppedConflict.replace('{{part}}', words.setup.positions)}`,
        ),
      ).toBeTruthy();
      expect(api.setStaffSwitches).not.toHaveBeenCalled();
      expect(api.getClientStaffSetup).toHaveBeenCalledTimes(2);
      expect(bar()).not.toBeNull();
    });

    it('A refusal of the staff setup says so, naming its part, the file kept', async () => {
      open({
        override: (spied) => {
          spied.setClientStaffSetup.mockRejectedValueOnce(new ApiError(400));
        },
      });
      await screen.findByRole('heading', { level: 2 });
      await choose(
        textFile(settingsFileOf({ numbering: { prefix: 'NV-', digits: 4 } }, 'hoa-sen')),
      );
      await screen.findByTestId('save-bar');

      await userEvent.click(save());

      expect(
        await screen.findByText(
          file.stoppedRefused.replace('{{part}}', words.setup.numberingTitle),
        ),
      ).toBeTruthy();
      expect(bar()).not.toBeNull();
    });

    it('The staff parts’ problems are told in words: a list that is none, an entry, a name twice, a numbering, an own field’s key a new field may not take', async () => {
      open();
      await screen.findByRole('heading', { level: 2 });
      const refusedWith = async (parts: Record<string, unknown>) => {
        await choose(
          textFile(
            JSON.stringify({ format: 'credo-settings', version: 3, company: DEMO_CODE, ...parts }),
          ),
        );
        const box = (await screen.findByText(file.problems)).closest(
          '[role="alert"]',
        ) as HTMLElement;
        return within(box)
          .getAllByText(/./)
          .map((one) => one.textContent)
          .filter((text) => text !== file.problems);
      };

      expect(
        await refusedWith({
          departments: 'x',
          positions: [{ name: '' }, { name: 'A', permissions: {} }, { name: 'A', permissions: {} }],
          customFields: [],
          numbering: { prefix: 'a', digits: 1 },
        }),
      ).toEqual([
        file.partList.replace('{{part}}', words.setup.departments),
        file.item.replace('{{part}}', words.setup.positions).replace('{{at}}', '1'),
        file.numbering,
      ]);
      expect(
        await refusedWith({
          positions: [
            { name: 'A', permissions: {} },
            { name: 'A', permissions: {} },
          ],
          numbering: 3,
        }),
      ).toEqual([
        file.twice.replace('{{part}}', words.setup.positions).replace('{{name}}', 'A'),
        file.partInvalid.replace('{{part}}', words.setup.numberingTitle),
      ]);
      expect(await refusedWith({ customFields: [{ ...SIZE, key: 'startDate' }] })).toEqual([
        file.fieldKey.replace('{{key}}', 'startDate'),
      ]);
      expect(bar()).toBeNull();
    });

    /** The staff setup read with the setup changed, as the page first reads it. */
    const holding = (
      change: (setup: ClientStaffSetupReply['setup']) => ClientStaffSetupReply['setup'],
    ) =>
      open({
        override: (spied, original) => {
          spied.getClientStaffSetup.mockImplementation(async (code) => {
            const read = await original.getClientStaffSetup(code);
            return { ...read, setup: change(read.setup) };
          });
        },
      });
    const twiceKho = (setup: ClientStaffSetupReply['setup']) => ({
      ...setup,
      departments: [
        ...setup.departments,
        { id: newId(), name: 'Kho', colourSlot: 9, permissions: {}, extra: {} },
      ],
    });
    const ownFields = (count: number) => (setup: ClientStaffSetupReply['setup']) => ({
      ...setup,
      customFields: Array.from({ length: count }, (_, at) => ({ ...SIZE, key: `own${at}` })),
    });

    it('A file whose unit matches a name the client holds twice is refused before Save, naming the part and the name, and one the file does not carry is refused in words that do not say the file names it', async () => {
      holding(twiceKho);
      await screen.findByRole('heading', { level: 2 });

      await choose(
        textFile(
          settingsFileOf(
            { departments: [{ name: 'Kho', permissions: { 'orders.canView': true } }] },
            DEMO_CODE,
          ),
        ),
      );

      expect(
        await screen.findByText(
          file.storedTwice.replace('{{part}}', words.setup.departments).replace('{{name}}', 'Kho'),
        ),
      ).toBeTruthy();
      expect(screen.queryByRole('table')).toBeNull();
      expect(bar()).toBeNull();

      // A file of other departments: the company's duplicate is still a problem before Save, worded without the file naming it.
      await choose(
        textFile(settingsFileOf({ departments: [{ name: 'Xe', permissions: {} }] }, DEMO_CODE)),
      );

      expect(
        await screen.findByText(
          file.heldTwice.replace('{{part}}', words.setup.departments).replace('{{name}}', 'Kho'),
        ),
      ).toBeTruthy();
      expect(
        screen.queryByText(
          file.storedTwice.replace('{{part}}', words.setup.departments).replace('{{name}}', 'Kho'),
        ),
      ).toBeNull();
      expect(screen.queryByRole('table')).toBeNull();
      expect(bar()).toBeNull();
    });

    it('A company with no name held twice saves a file of departments as before', async () => {
      holding((setup) => setup);
      await screen.findByRole('heading', { level: 2 });

      await choose(
        textFile(settingsFileOf({ departments: [{ name: 'Xe', permissions: {} }] }, DEMO_CODE)),
      );

      expect(await screen.findByRole('table')).toBeTruthy();
      expect(screen.queryByText(file.problems)).toBeNull();
    });

    it('A file whose own fields, added to the client’s, pass the most a save takes is refused before Save, naming the count and the most; up to the most passes', async () => {
      holding(ownFields(20));
      await screen.findByRole('heading', { level: 2 });
      const more = (count: number, from: number) =>
        textFile(
          settingsFileOf(
            {
              customFields: Array.from({ length: count }, (_, at) => ({
                ...SIZE,
                key: `new${from + at}`,
              })),
            },
            DEMO_CODE,
          ),
        );

      await choose(more(15, 0));

      expect(
        await screen.findByText(
          file.fieldsMost.replace('{{count}}', '35').replace('{{max}}', String(MAX_CUSTOM_FIELDS)),
        ),
      ).toBeTruthy();
      expect(bar()).toBeNull();

      await choose(more(10, 0));

      expect(await screen.findByTestId('save-bar')).toBeTruthy();
      expect(screen.queryByText(file.problems)).toBeNull();
    });

    it('A file whose picked-on-orders fields, added to the client’s, pass the most a save takes is refused before Save, a list at a time; up to the most passes', async () => {
      const picked = (key: string) => ({
        ...SIZE,
        key,
        kind: 'words' as const,
        options: [],
        pickedOnOrder: true as const,
      });
      const mine = [picked('mine0'), picked('mine1')];
      open({
        override: (spied, original) => {
          spied.getClientStaffSetup.mockImplementation(async (code) => {
            const read = await original.getClientStaffSetup(code);
            return { ...read, setup: { ...read.setup, customFields: mine } };
          });
          spied.getClientProductSetup.mockImplementation(async (code) => {
            const read = await original.getClientProductSetup(code);
            return { ...read, setup: { ...read.setup, customFields: mine } };
          });
        },
      });
      await screen.findByRole('heading', { level: 2 });
      const bringing = (key: string) =>
        textFile(
          settingsFileOf({ customFields: [picked(key)], productFields: [picked(key)] }, DEMO_CODE),
        );
      const said = (part: string) =>
        file.picksMost
          .replace('{{part}}', part)
          .replace('{{count}}', String(PICKED_FIELDS_MAX + 1))
          .replace('{{max}}', String(PICKED_FIELDS_MAX));

      await choose(bringing('theirs'));

      expect(await screen.findByText(said(words.setup.ownTitle))).toBeTruthy();
      expect(
        screen.getByText(said(`${words.settings.group.products.name} › ${words.lists.ownTitle}`)),
      ).toBeTruthy();
      expect(bar()).toBeNull();

      // the client's own two, named again: up to the most
      await choose(bringing('mine0'));

      expect(await screen.findByText(file.same)).toBeTruthy();
      expect(screen.queryByText(file.problems)).toBeNull();
    });

    it('A part that is no object is told as a whole, and a stop whose re-read fails still says what stopped', async () => {
      const { api } = open({
        override: (spied) => {
          spied.setClientSettings.mockRejectedValueOnce(new ApiError(500));
        },
      });
      await choose(
        textFile(
          JSON.stringify({
            format: 'credo-settings',
            version: 3,
            company: DEMO_CODE,
            shown: [],
          }),
        ),
      );
      expect(
        await screen.findByText(file.partInvalid.replace('{{part}}', words.operator.shown)),
      ).toBeTruthy();

      await choose(
        textFile(
          JSON.stringify({
            format: 'credo-settings',
            version: 3,
            company: DEMO_CODE,
            shown: { branding: 'yes' },
          }),
        ),
      );
      expect(
        await screen.findByText(
          file.switch.replace(
            '{{setting}}',
            `${words.operator.shown} › ${words.settings.group.branding.name}`,
          ),
        ),
      ).toBeTruthy();

      api.getClientSettings.mockRejectedValueOnce(new ApiError(500));
      await choose(demoFile({ colour: '#9e2d20' }));
      await screen.findByTestId('save-bar');
      await userEvent.click(save());

      expect(
        await screen.findByText(file.stoppedFailed.replace('{{part}}', settingsName)),
      ).toBeTruthy();
      expect(bar()).not.toBeNull();
    });

    it('A refusal and a failure stop the same way, each naming the part, the file kept; a 400 is the server’s refusal', async () => {
      const { api } = open({
        override: (spied) => {
          spied.setClientSignInMethods
            .mockRejectedValueOnce(new ApiError(400))
            .mockRejectedValueOnce(new ApiError(500));
        },
      });
      await choose(wholeFile());
      await screen.findByTestId('save-bar');

      await userEvent.click(save());
      const saved = file.savedParts.replace('{{saved}}', settingsName);
      expect(
        await screen.findByText(
          `${saved} ${file.stoppedRefused.replace('{{part}}', words.operator.methodsButton)}`,
        ),
      ).toBeTruthy();
      expect(api.setSettingsShown).not.toHaveBeenCalled();
      expect(bar()).not.toBeNull();

      await userEvent.click(save());
      expect(
        await screen.findByText(
          file.stoppedFailed.replace('{{part}}', words.operator.methodsButton),
        ),
      ).toBeTruthy();
      expect(screen.queryByText(saved, { exact: false })).toBeNull();
      expect(api.setSettingsShown).not.toHaveBeenCalled();
      expect(screen.getByRole('table')).toBeTruthy();
    });

    it('A 401 opens the prompt', async () => {
      const { api } = open({
        override: (spied) => spied.setClientSettings.mockRejectedValueOnce(new ApiError(401)),
      });
      await choose(demoFile({ colour: '#9e2d20' }));
      await screen.findByTestId('save-bar');

      await userEvent.click(save());

      expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
      expect(api.setClientSettings).toHaveBeenCalledOnce();
      expect(api.getClientSettings).toHaveBeenCalledOnce();
    });

    it('After a failed save, Undo and a new choice leave no stop over no file or another one', async () => {
      open({
        override: (spied) =>
          spied.setClientSettings
            .mockRejectedValueOnce(new ApiError(500))
            .mockRejectedValueOnce(new ApiError(500)),
      });
      const failed = file.stoppedFailed.replace('{{part}}', settingsName);
      await choose(demoFile({ colour: '#9e2d20' }));
      await screen.findByTestId('save-bar');
      await userEvent.click(save());
      expect(await screen.findByText(failed)).toBeTruthy();

      await userEvent.click(undo());

      expect(screen.queryByText(failed)).toBeNull();

      await choose(demoFile({ colour: '#9e2d20' }));
      await screen.findByTestId('save-bar');
      await userEvent.click(save());
      expect(await screen.findByText(failed)).toBeTruthy();

      await choose(demoFile({ colour: '#123456' }));

      await screen.findByRole('table');
      expect(screen.queryByText(failed)).toBeNull();
    });

    it('A refused file, or one with nothing to change, shows no save bar; a submit with no file sends nothing', async () => {
      const { api } = open();

      await choose(textFile('nope'));
      await screen.findByText(file.notJson);
      expect(bar()).toBeNull();

      await choose(demoFile({}));
      await screen.findByText(file.same);
      expect(bar()).toBeNull();

      await choose(textFile('nope'));
      await screen.findByText(file.notJson);
      fireEvent.submit(field().closest('form')!);
      expect(api.setClientSettings).not.toHaveBeenCalled();
    });
  });
});
