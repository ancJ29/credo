import { type ConfigDoc, settingsFileOf } from '@credo/shared';
import { DEMO_CODE, DEMO_CONFIG } from '@credo/shared/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp } from '../../../tests/open';
import { ApiError } from '../../api';
import { paletteOfColour } from '../../design-system/palettes';
import { demoImportFile } from '../../importDemo';
import { DICTIONARIES } from '../../i18n';
import { saveAs } from '../../saveAs';
import { SAVED_SHOWN_MS } from '../../settingsGroups';

vi.mock('../../saveAs', () => ({ saveAs: vi.fn() }));

const words = DICTIONARIES.en;
const file = words.settings.file;
const NAME = 'Minh Phát';
const PATH = `/operator/clients/${DEMO_CODE}/settings-file`;
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp(PATH, { operator: true, ...options });

/** The settings as the page read them, the file's text made from them. */
const storedText = async (api: ReturnType<typeof open>['api']) => {
  const doc = (await api.getClientSettings.mock.results[0]?.value) as ConfigDoc;
  return settingsFileOf(doc.config, DEMO_CODE);
};

describe('a client’s settings as a file, for the operator', () => {
  beforeEach(() => {
    vi.mocked(saveAs).mockClear();
  });

  it('names the client in its title, says what it is for, and leads back to the client’s page', async () => {
    open();

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.operator.settingsFileTitle.replace('{{name}}', NAME),
      }),
    ).toBeTruthy();
    expect(
      screen.getByText(words.operator.settingsFileIntro.replaceAll('{{name}}', NAME)),
    ).toBeTruthy();
    expect(screen.queryByText(words.settings.savesWithBar, { exact: false })).toBeNull();
    expect(
      screen
        .getAllByRole('link', { name: NAME })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toEqual([`/operator/clients/${DEMO_CODE}`]);
    expect(screen.getByText(words.settings.file.copyLine)).toBeTruthy();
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
    expect(screen.getByRole('link', { name: words.operator.back }).getAttribute('href')).toBe(
      '/operator/clients',
    );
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
    textFile(settingsFileOf({ ...DEMO_CONFIG, ...changes }, company));

  describe('the import', () => {
    it('A file over 64 KB is refused unread, saying so', async () => {
      open();

      await choose(textFile('x'.repeat(64 * 1024 + 1), 'big.json'));

      expect(await screen.findByText(file.problems)).toBeTruthy();
      expect(screen.getByText(file.tooBig.replace('{{max}}', '64'))).toBeTruthy();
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
        settingsFileOf({ ...DEMO_CONFIG, name: 'Minh PhAt' }, DEMO_CODE),
      );
      bytes[new TextDecoder().decode(bytes).indexOf('PhAt') + 3] = 0xe1;

      await choose(new File([bytes], 'latin1.json'));

      expect(await screen.findByText(file.notJson)).toBeTruthy();
      expect(screen.queryByRole('table')).toBeNull();
      expect(screen.queryByText(file.same)).toBeNull();
    });

    it('A copy saved with a byte-order mark before it reads as the copy', async () => {
      open();

      await choose(textFile(`\uFEFF${settingsFileOf(DEMO_CONFIG, DEMO_CODE)}`));

      expect(await screen.findByText(file.same)).toBeTruthy();
      expect(screen.queryByText(file.notJson)).toBeNull();
    });

    it('A formatted name or a description that is no text, and a name that is none, are told so, not as too long or empty', async () => {
      open();

      await choose(
        textFile(
          JSON.stringify({
            format: 'credo-settings',
            version: 1,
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
      const first = slow(settingsFileOf({ ...DEMO_CONFIG, colour: '#123456' }, DEMO_CODE));
      const second = slow(settingsFileOf({ ...DEMO_CONFIG, colour: '#9e2d20' }, DEMO_CODE));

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
        file.unknown.replace('{{key}}', 'logo'),
      ]);
      expect(screen.queryByRole('table')).toBeNull();
    });

    it('names a setting left out, a rule of each kind and the formatted name’s bound', async () => {
      open();
      const wrong = {
        format: 'credo-settings',
        version: 1,
        company: 'hoa-sen',
        settings: {
          colour: '#2f7d6d',
          whiteHeader: 'x',
          languages: ['vi'],
          defaultLanguage: 'fr',
          formattedName: 'y'.repeat(1001),
          description: '',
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
    });

    it('A file of another version, or not a settings file, stands alone', async () => {
      open();

      await choose(
        textFile('{"format":"credo-settings","version":3,"company":"hoa-sen","settings":{}}'),
      );
      expect(await screen.findByText(file.version.replace('{{version}}', '3'))).toBeTruthy();

      await choose(textFile('[]'));
      expect(await screen.findByText(file.notSettings)).toBeTruthy();
      expect(screen.queryByText(file.version.replace('{{version}}', '3'))).toBeNull();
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
      ).toEqual([file.colSetting, file.colNow, file.colFile]);
      const rows = within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) =>
          within(row)
            .getAllByRole('cell')
            .map((cell) => cell.textContent),
        );
      const now = paletteOfColour(DEMO_CONFIG.colour);
      expect(rows).toEqual([
        [words.settings.name, 'Minh Phát', 'Hoa Sen'],
        [words.settings.description, file.blank, 'Vật liệu xây dựng, giao tận công trình'],
        [
          words.settings.colourBrand,
          now ? `${words.settings.palettes[now.name]} (${DEMO_CONFIG.colour})` : DEMO_CONFIG.colour,
          `${words.settings.palettes.brick} (#9e2d20)`,
        ],
      ]);
      expect(screen.getByText(file.blank).tagName).toBe('SPAN');
      expect(screen.getByText(file.blank).style.fontStyle).toBe('italic');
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
            return [cells[0].textContent, [cells[1].textContent, cells[2].textContent]];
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
      expect(screen.getByText(file.importLine) && screen.getByText(file.importTitle)).toBeTruthy();
    });
  });

  describe('the save', () => {
    afterEach(() => vi.useRealTimers());
    const bar = () => screen.queryByTestId('save-bar');
    const save = () => screen.getByRole('button', { name: words.settings.save });
    const undo = () => within(bar()!).getByRole('button', { name: words.settings.undo });

    it('A file read shows the save bar naming the settings that differ, in the settings’ order', async () => {
      open();
      expect(bar()).toBeNull();

      await choose(await demoImportFile('en', 'settings'));

      expect(
        within(await screen.findByTestId('save-bar')).getByText(
          words.settings.dirtyMany
            .replace('{{count}}', '3')
            .replace(
              '{{fields}}',
              `${words.settings.name}, ${words.settings.description}, ${words.settings.colourBrand}`,
            ),
        ),
      ).toBeTruthy();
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

    it('A save over newer settings says so, the table compares the file with them, and the next Save sends their version', async () => {
      const newer = { ...DEMO_CONFIG, colour: '#123456' };
      const { api } = open({
        override: (spied) =>
          spied.setClientSettings.mockResolvedValueOnce({
            kind: 'conflict',
            current: { config: newer, version: 'v9', pictures: {} } as unknown as ConfigDoc,
          }),
      });
      await choose(demoFile({ colour: '#9e2d20' }));
      await screen.findByTestId('save-bar');

      await userEvent.click(save());

      expect(await screen.findByText(file.conflict)).toBeTruthy();
      const row = within(screen.getByRole('table')).getAllByRole('row')[1];
      expect(within(row).getAllByRole('cell')[1]?.textContent).toContain('#123456');
      expect(bar()).not.toBeNull();

      await userEvent.click(save());

      await waitFor(() => expect(api.setClientSettings).toHaveBeenCalledTimes(2));
      expect(api.setClientSettings.mock.calls[1]?.[1].version).toBe('v9');
    });

    it('A failed save says so and keeps the file, a 400 included; a 401 opens the prompt', async () => {
      const { api } = open({
        override: (spied) =>
          spied.setClientSettings
            .mockRejectedValueOnce(new ApiError(400))
            .mockRejectedValueOnce(new ApiError(401)),
      });
      await choose(demoFile({ colour: '#9e2d20' }));
      await screen.findByTestId('save-bar');

      await userEvent.click(save());
      expect(await screen.findByText(file.saveFailed)).toBeTruthy();
      expect(bar()).not.toBeNull();
      expect(screen.getByRole('table')).toBeTruthy();

      await userEvent.click(save());
      expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
      expect(api.setClientSettings).toHaveBeenCalledTimes(2);
    });

    it('After a failed save, Undo and a new choice leave no “couldn’t save” over no file or another one', async () => {
      open({
        override: (spied) =>
          spied.setClientSettings
            .mockRejectedValueOnce(new ApiError(500))
            .mockRejectedValueOnce(new ApiError(500)),
      });
      await choose(demoFile({ colour: '#9e2d20' }));
      await screen.findByTestId('save-bar');
      await userEvent.click(save());
      expect(await screen.findByText(file.saveFailed)).toBeTruthy();

      await userEvent.click(undo());

      expect(screen.queryByText(file.saveFailed)).toBeNull();

      await choose(demoFile({ colour: '#9e2d20' }));
      await screen.findByTestId('save-bar');
      await userEvent.click(save());
      expect(await screen.findByText(file.saveFailed)).toBeTruthy();

      await choose(demoFile({ colour: '#123456' }));

      await screen.findByRole('table');
      expect(screen.queryByText(file.saveFailed)).toBeNull();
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
