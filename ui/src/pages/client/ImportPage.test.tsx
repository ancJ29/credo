import { employeesOf } from '../../../tests/staff';
import {
  colourSlotOfName,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  type Employee,
  type StaffCopy,
} from '@credo/shared';
import { DEMO_STAFF_SETUP, demoId } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeSetup, openApp, type Spied } from '../../../tests/open';
import { warmFirstDraw } from '../../../tests/warm';
import { type Api, ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { demoImportFile } from '../../importDemo';
import { readFirstSheet, writeWorkbook } from '../../importFile';
import { columnsOf, headingOf } from '../../importSheet';

const words = DICTIONARIES.en;
const wordsVi = DICTIONARIES.vi;
/** A word at the start of a label, the star of a required field allowed after it. */
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const starting = (word: string) => new RegExp(`^${escaped(word)}`);
/** A word with a count in it, the count any number. */
const withCount = (word: string) =>
  new RegExp(`^${escaped(word).replace('\\{\\{count\\}\\}', '\\d+')}$`);
/** A word that begins with a count, the count any number. */
const counted = (word: string) => new RegExp(`^\\d+${escaped(word.split('{{count}}')[1] ?? '')}$`);
const summary = (held: number, total: number, refused: number) =>
  words.import.summary
    .replace('{{held}}', String(held))
    .replace('{{total}}', String(total))
    .replace('{{refused}}', String(refused));

/** The file field's input. */
const field = () => {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('no file field');
  return input;
};

/** A file of staff in English: the company's headings, then these rows by column key. */
async function staffFile(rows: Record<string, string>[], name = 'staff.xlsx') {
  const columns = columnsOf(DEMO_STAFF_SETUP);
  const blob = await writeWorkbook([
    {
      name: 'Staff',
      rows: [
        columns.map((column) => headingOf(column, 'en')),
        ...rows.map((row) => columns.map((column) => row[column.key] ?? '')),
      ],
    },
  ]);
  return new File([blob], name);
}

/** Rows as the text of a CSV file, every cell quoted. */
const csvOf = (rows: string[][]) =>
  rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\r\n');

/** Chooses the file and presses “Read the file”. */
async function chooseAndRead(file: File) {
  await userEvent.upload(await waitFor(field), file);
  await userEvent.click(screen.getByRole('button', { name: words.import.read }));
}

const saved: { blob: Blob; name: string }[] = [];

beforeAll(() => warmFirstDraw('/staff/import', words.import.template));

beforeEach(() => {
  saved.length = 0;
  // jsdom has no object URLs and does not follow a link: the template is caught as it is handed over
  URL.createObjectURL = vi.fn((blob: Blob) => {
    saved.push({ blob, name: '' });
    return 'blob:template';
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const last = saved.at(-1);
    if (last) last.name = this.download;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the import page', () => {
  it('The app gives a template in Vietnamese or English with the columns the form shows, the company’s own fields included, and sample rows with its real departments and positions', async () => {
    for (const language of ['en', 'vi'] as const) {
      saved.length = 0;
      const drawn = openApp('/staff/import', { language });
      const button = await screen.findByRole('button', {
        name: language === 'en' ? words.import.template : wordsVi.import.template,
      });
      await userEvent.click(button);

      // The template is made after its two libraries load, so it is handed over a moment later.
      await waitFor(() => expect(saved).toHaveLength(1));
      expect(saved[0]?.name).toBe(`staff-${language}.xlsx`);
      const table = await readFirstSheet(saved[0].blob);
      expect(table[0]).toEqual(columnsOf(DEMO_STAFF_SETUP).map((c) => headingOf(c, language)));
      expect(table).toHaveLength(3);
      expect(table[1]).toContain('Kho');
      drawn.unmount();
    }
  });

  it('Before anything is saved, the root sees each row read and the reason for any refused, and only then sends the rows that hold, each added without a sign-in', async () => {
    const { api } = openApp('/staff/import');
    await chooseAndRead(await demoImportFile('en', 'import'));

    expect(
      await screen.findByRole('heading', { level: 2, name: words.import.previewTitle }),
    ).toBeTruthy();
    expect(screen.getByText(summary(3, 8, 5))).toBeTruthy();
    expect(api.importEmployees).not.toHaveBeenCalled();
    const text = screen.getByRole('table').textContent ?? '';
    for (const reason of [
      words.import.refusedCodeTaken.replace('{{code}}', 'EMP-0002'),
      words.import.refusedName,
      words.import.refusedDepartment.replace('{{name}}', 'Kế toán'),
      words.import.refusedCodeTwice.replace('{{code}}', 'EMP-0100'),
      words.import.refusedField
        .replace('{{field}}', 'Dependants')
        .replace('{{why}}', words.fields.invalidNumber),
    ]) {
      expect(text).toContain(reason);
    }
    expect(text).toContain(words.import.numbered);

    await userEvent.click(
      screen.getByRole('button', { name: words.import.add.replace('{{count}}', '3') }),
    );

    expect(
      await screen.findByRole('heading', { level: 2, name: words.import.doneTitle }),
    ).toBeTruthy();
    expect(screen.getByText(words.import.doneAdded.replace('{{count}}', '3'))).toBeTruthy();
    expect(screen.queryByText(counted(words.import.doneRefused))).toBeNull();
    expect(screen.queryByText(counted(words.import.doneInvalid))).toBeNull();
    expect(api.importEmployees).toHaveBeenCalledTimes(1);
    expect(vi.mocked(api.importEmployees).mock.calls[0]?.[0].map((row) => row.name)).toEqual([
      'Mai Linh',
      'Ngô Thu Hà',
      'Lý Quang Minh',
    ]);
    expect((await employeesOf(api)).map((person) => person.name)).toContain('Mai Linh');
  });

  it('says why a code that is no code, or a position the company lacks, will not be added', async () => {
    openApp('/staff/import');
    await chooseAndRead(
      await staffFile([
        { name: 'Một', code: 'a b' },
        { name: 'Hai', position: 'Sếp' },
      ]),
    );

    const text = (await screen.findByRole('table')).textContent ?? '';
    expect(text).toContain(words.import.refusedCodeInvalid.replace('{{code}}', 'a b'));
    expect(text).toContain(words.import.refusedPosition.replace('{{name}}', 'Sếp'));
    expect(
      screen
        .getByRole('button', { name: words.import.add.replace('{{count}}', '0') })
        .hasAttribute('disabled'),
    ).toBe(true);
  });

  it('the preview writes a row’s department and position as the list’s words, and a row with none says so', async () => {
    const [department] = DEMO_STAFF_SETUP.departments;
    const [position] = DEMO_STAFF_SETUP.positions;
    openApp('/staff/import');
    await chooseAndRead(
      await staffFile([
        { name: 'Một', department: department.name, position: position.name },
        { name: 'Hai' },
      ]),
    );

    await screen.findByRole('table');
    expect(screen.getByText(department.name).parentElement!.parentElement!.textContent).toBe(
      `${department.name} · ${position.name}`,
    );
    expect(screen.getByText(position.name).closest('.mantine-Badge-root')).toBeNull();
    const cells = [...screen.getAllByRole('row')[2].querySelectorAll('td')];
    expect(cells.at(-1)!.textContent).toBe(words.staff.noDepartment);
  });

  it('the preview draws a department the setup holds in its slot’s colour, and a name it does not hold in none', async () => {
    const office = DEMO_STAFF_SETUP.departments.find((unit) => unit.name === 'Văn phòng')!;
    openApp('/staff/import');
    await chooseAndRead(
      await staffFile([
        { name: 'Một', department: ' văn PHÒNG ' },
        { name: 'Hai', department: 'Phòng mới' },
      ]),
    );

    await screen.findByRole('table');
    const words = (text: string) => screen.getByText(text);
    expect(words('văn PHÒNG').getAttribute('style')).toContain(
      `var(--credo-dept-${office.colourSlot})`,
    );
    expect(words('Phòng mới').getAttribute('style')).toBeNull();
  });

  it('a department kept in a slot that is not its name’s hash is drawn in the stored slot, never the hashed one', async () => {
    const store = DEMO_STAFF_SETUP.departments.find((unit) => unit.name === 'Kho')!;
    // renamed, it keeps its slot 1; the new name hashes to 9
    expect(colourSlotOfName('Kho lớn')).not.toBe(store.colourSlot);
    openApp('/staff/import', {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          departments: setup.departments.map((unit) =>
            unit.id === store.id ? { ...unit, name: 'Kho lớn' } : unit,
          ),
        })),
    });
    await chooseAndRead(await staffFile([{ name: 'Một', department: ' kho LỚN ' }]));

    await screen.findByRole('table');
    const style = screen.getByText('kho LỚN').getAttribute('style');
    expect(style).toContain(`var(--credo-dept-${store.colourSlot})`);
    expect(style).not.toContain(`var(--credo-dept-${colourSlotOfName('Kho lớn')})`);
  });

  it('the preview of a company with no department and no position has no column for them', async () => {
    openApp('/staff/import', {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({ ...setup, departments: [], positions: [] })),
    });
    await chooseAndRead(await staffFile([{ name: 'Một' }]));

    const headings = (await screen.findAllByRole('columnheader')).map((one) => one.textContent);
    expect(headings).toEqual([
      words.import.colResult,
      words.import.colRow,
      words.staff.colName,
      words.staff.colCode,
    ]);
  });

  it('a way back to the staff list stands above the title while a file is to be chosen, and stays in the preview', async () => {
    openApp('/staff/import');
    // below a PC's width the stylesheet shows the note instead; the page itself is what is read here
    const onPage = within(await screen.findByTestId('pc-only-page'));
    const back = await onPage.findByRole('link', { name: words.staff.title });
    expect(back.getAttribute('href')).toBe('/staff');
    expect(back.textContent).toBe(words.nav.staff);

    await chooseAndRead(await demoImportFile('en', 'import'));
    await screen.findByRole('heading', { level: 2, name: words.import.previewTitle });
    expect(onPage.getByRole('link', { name: words.staff.title }).getAttribute('href')).toBe(
      '/staff',
    );
    // the preview is in the page's frame, as the step before is
    expect(
      onPage.getAllByText(words.import.willAdd)[0].closest('[data-with-border]'),
    ).not.toBeNull();
  });

  it('the preview’s verdict leads each row, a valid one as a tag, and the buttons read Choose another file, then the add', async () => {
    openApp('/staff/import');
    await chooseAndRead(await demoImportFile('en', 'import'));
    await screen.findByRole('heading', { level: 2, name: words.import.previewTitle });

    const heads = screen.getAllByRole('columnheader').map((head) => head.textContent);
    expect(heads[0]).toBe(words.import.colResult);
    const tag = screen.getAllByText(words.import.willAdd)[0];
    expect(tag.closest('td')?.previousElementSibling).toBeNull();
    const buttons = screen.getAllByRole('button').map((button) => button.textContent);
    expect(buttons.indexOf(words.import.another)).toBeLessThan(
      buttons.findIndex((name) => name?.startsWith(words.import.add.split('{{')[0].trim())),
    );
  });

  it('A file taken back out of the field leaves nothing chosen', async () => {
    openApp('/staff/import');
    await userEvent.upload(await waitFor(field), await demoImportFile('en', 'import'));
    expect(screen.getByText('import.xlsx')).toBeTruthy();

    await userEvent.upload(field(), []);

    expect(screen.getByText(words.import.pickFile)).toBeTruthy();
    expect(screen.getByRole('button', { name: words.import.read }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('sends a file’s rows a call’s worth at a time, and says how many were added and how many were refused meanwhile', async () => {
    const { api } = openApp('/staff/import', {
      override: (spied) => {
        spied.importEmployees.mockImplementation((rows) =>
          Promise.resolve({
            results: rows.map((row, at) =>
              at === 0 && rows.length === 100
                ? { kind: 'refused' as const, reason: 'taken' as const }
                : { kind: 'added' as const, employee: employee(row.name) },
            ),
          }),
        );
      },
    });
    const many = Array.from({ length: 150 }, (_, at) => ({ name: `Người ${at}` }));
    await chooseAndRead(await staffFile(many));
    await userEvent.click(
      await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '150') }),
    );

    expect(
      await screen.findByText(words.import.doneAdded.replace('{{count}}', '149')),
    ).toBeTruthy();
    expect(screen.getByText(words.import.doneRefused.replace('{{count}}', '1'))).toBeTruthy();
    expect(vi.mocked(api.importEmployees).mock.calls.map((call) => call[0].length)).toEqual([
      100, 50,
    ]);
  });

  it('says which rows the system was busy on, by their row in the file, with what to do, and counts them apart from the rows refused', async () => {
    openApp('/staff/import', {
      override: (spied) => {
        spied.importEmployees.mockImplementation((rows) =>
          Promise.resolve({
            results: rows.map((row, at) =>
              at === 1
                ? { kind: 'refused' as const, reason: 'busy' as const }
                : at === 2
                  ? { kind: 'refused' as const, reason: 'taken' as const }
                  : { kind: 'added' as const, employee: employee(row.name) },
            ),
          }),
        );
      },
    });
    await chooseAndRead(
      await staffFile([{ name: 'Một' }, { name: 'Hai' }, { name: 'Ba' }, { name: 'Bốn' }]),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '4') }),
    );

    expect(await screen.findByText(words.import.doneAdded.replace('{{count}}', '2'))).toBeTruthy();
    expect(screen.getByText(words.import.doneRefused.replace('{{count}}', '1'))).toBeTruthy();
    const busy = within(screen.getByRole('table'));
    expect(busy.getByText('Hai')).toBeTruthy();
    expect(busy.getByText('3')).toBeTruthy();
    expect(busy.getByText(words.import.busy)).toBeTruthy();
    expect(busy.queryByText('Một')).toBeNull();
    // a row refused for good stands there too, with why
    expect(busy.getByText('Ba')).toBeTruthy();
    expect(busy.getByText(words.import.whyTaken)).toBeTruthy();
  });

  it('counts the rows the system was busy on among the rest, which Add the rest sends again: each then has its last answer alone, and one busy again is offered again', async () => {
    const busy = { kind: 'refused' as const, reason: 'busy' as const };
    const answers: ((name: string) => boolean)[] = [
      // every row of a first call whose names a stopped add still holds, then two, one, and none of them
      () => true,
      (name) => name !== 'Một',
      (name) => name === 'Ba',
      () => false,
    ];
    const { api } = openApp('/staff/import', {
      override: (spied) => {
        spied.importEmployees.mockImplementation((rows) => {
          const isBusy = answers.shift()!;
          const results = rows.map((row) =>
            isBusy(row.name) ? busy : { kind: 'added' as const, employee: employee(row.name) },
          );
          return Promise.resolve({ results });
        });
      },
    });
    await chooseAndRead(await staffFile([{ name: 'Một' }, { name: 'Hai' }, { name: 'Ba' }]));
    await userEvent.click(
      await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '3') }),
    );

    for (const left of [3, 2, 1]) {
      const rest = words.import.addRest.replace('{{count}}', `${left}`);
      const press = await screen.findByRole('button', { name: rest });
      expect(
        screen.getByText(words.import.doneAdded.replace('{{count}}', `${3 - left}`)),
      ).toBeTruthy();
      expect(screen.getAllByText(words.import.busy)).toHaveLength(left);
      // nothing failed: the rows say themselves what to do
      expect(screen.queryByText(words.import.failedPart)).toBeNull();
      await userEvent.click(press);
    }

    expect(await screen.findByText(words.import.doneAdded.replace('{{count}}', '3'))).toBeTruthy();
    expect(screen.queryByText(words.import.busy)).toBeNull();
    expect(screen.queryByRole('button', { name: withCount(words.import.addRest) })).toBeNull();
    const sent = vi
      .mocked(api.importEmployees)
      .mock.calls.map(([rows]) => rows.map(({ name }) => name));
    expect(sent).toEqual([['Một', 'Hai', 'Ba'], ['Một', 'Hai', 'Ba'], ['Hai', 'Ba'], ['Ba']]);
  });

  it('names a busy row by its place in the file when a refused row sits before it and it is answered by the second call', async () => {
    openApp('/staff/import', {
      override: (spied) => {
        spied.importEmployees.mockImplementation((rows) =>
          Promise.resolve({
            results: rows.map((row) =>
              row.name === 'Người 105'
                ? { kind: 'refused' as const, reason: 'busy' as const }
                : { kind: 'added' as const, employee: employee(row.name) },
            ),
          }),
        );
      },
    });
    // The first row never holds, so a row's place among those held is not its line in the file.
    const rows = [
      { name: 'Hỏng', code: 'a b' },
      ...Array.from({ length: 150 }, (_, at) => ({ name: `Người ${at}` })),
    ];
    await chooseAndRead(await staffFile(rows));
    await userEvent.click(
      await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '150') }),
    );

    expect(
      await screen.findByText(words.import.doneAdded.replace('{{count}}', '149')),
    ).toBeTruthy();
    const busy = within(screen.getByRole('table'));
    expect(busy.getByText('Người 105')).toBeTruthy();
    expect(busy.getByText('108')).toBeTruthy();
    expect(busy.getAllByRole('row')).toHaveLength(2);
  });

  it('keeps the results of the calls answered when a later call fails, and sends only the rows not answered when the root adds the rest', async () => {
    let calls = 0;
    const { api } = openApp('/staff/import', {
      override: (spied) => {
        spied.importEmployees.mockImplementation((rows) => {
          if (++calls === 2) return Promise.reject(new ApiError(503));
          return Promise.resolve({
            results: rows.map((row) => ({ kind: 'added' as const, employee: employee(row.name) })),
          });
        });
      },
    });
    await chooseAndRead(
      await staffFile(Array.from({ length: 150 }, (_, at) => ({ name: `Người ${at}` }))),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '150') }),
    );

    expect(
      await screen.findByText(words.import.doneAdded.replace('{{count}}', '100')),
    ).toBeTruthy();
    expect(screen.getByText(words.import.failedPart)).toBeTruthy();
    expect(screen.queryByRole('button', { name: withCount(words.import.add) })).toBeNull();

    await userEvent.click(
      screen.getByRole('button', { name: words.import.addRest.replace('{{count}}', '50') }),
    );

    expect(
      await screen.findByText(words.import.doneAdded.replace('{{count}}', '150')),
    ).toBeTruthy();
    expect(screen.queryByText(words.import.failedPart)).toBeNull();
    expect(screen.queryByRole('button', { name: withCount(words.import.addRest) })).toBeNull();
    const sent = vi.mocked(api.importEmployees).mock.calls.map((call) => call[0]);
    expect(sent.map((rows) => rows.length)).toEqual([100, 50, 50]);
    expect(sent[2]?.[0]?.name).toBe('Người 100');
  });

  it.each([true, false])(
    'When a call gets no answer, the staff is read again and the rows it already holds, by code or, with none, by name, are counted added and not offered again; a read that fails changes nothing (read again: %s)',
    async (readsAgain) => {
      let reads = 0;
      const { api } = openApp('/staff/import', {
        override: (spied, original) => {
          spied.staffCopy.mockImplementation(async (version) => {
            const copy = await original.staffCopy(version);
            if (++reads === 1) return copy;
            if (!readsAgain) throw new ApiError(null);
            return holding(copy, [{ ...employee('Hai'), code: 'NV-77' }, employee('Ba')]);
          });
          spied.importEmployees.mockImplementation(() => Promise.reject(new ApiError(null)));
        },
      });
      await chooseAndRead(
        await staffFile([{ name: 'Một' }, { name: 'Hai', code: 'NV-77' }, { name: 'Ba' }]),
      );
      await userEvent.click(
        await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '3') }),
      );

      if (readsAgain) {
        expect(await screen.findByText(words.import.failedPart)).toBeTruthy();
        expect(screen.getByText(words.import.doneAdded.replace('{{count}}', '2'))).toBeTruthy();
        expect(
          screen.getByRole('button', { name: words.import.addRest.replace('{{count}}', '1') }),
        ).toBeTruthy();
      } else {
        // Nothing is known to have landed: the preview stays, with the whole file to send again.
        expect(await screen.findByText(words.import.failed)).toBeTruthy();
        expect(
          screen.getByRole('button', { name: words.import.add.replace('{{count}}', '3') }),
        ).toBeTruthy();
      }
      expect(api.importEmployees).toHaveBeenCalledTimes(1);
    },
  );

  it('When a call is cut, a row with no code is not counted added by a same-name person an earlier call added, so the retry sends it', async () => {
    let calls = 0;
    let reads = 0;
    openApp('/staff/import', {
      override: (spied, original) => {
        spied.staffCopy.mockImplementation(async (version) => {
          const copy = await original.staffCopy(version);
          return ++reads === 1 ? copy : holding(copy, [employee('Anh')]);
        });
        spied.importEmployees.mockImplementation((rows) => {
          if (++calls === 2) return Promise.reject(new ApiError(null));
          return Promise.resolve({
            results: rows.map((row) =>
              row.name === 'Người 0'
                ? { kind: 'refused' as const, reason: 'invalid' as const }
                : { kind: 'added' as const, employee: employee(row.name) },
            ),
          });
        });
      },
    });
    await chooseAndRead(
      await staffFile(
        Array.from({ length: 150 }, (_, at) => ({
          name: at === 40 || at === 140 ? 'Anh' : `Người ${at}`,
        })),
      ),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '150') }),
    );

    expect(await screen.findByText(words.import.failedPart)).toBeTruthy();
    expect(screen.getByText(words.import.doneAdded.replace('{{count}}', '99'))).toBeTruthy();
    expect(
      screen.getByRole('button', { name: words.import.addRest.replace('{{count}}', '50') }),
    ).toBeTruthy();
  });

  it('When a call is refused as a sign-out, the staff is not read again', async () => {
    const { api } = openApp('/staff/import', {
      override: (spied) => {
        spied.importEmployees.mockImplementation(() => Promise.reject(new ApiError(401)));
      },
    });
    await chooseAndRead(await staffFile([{ name: 'Một' }]));
    await userEvent.click(
      await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '1') }),
    );

    await waitFor(() => expect(api.importEmployees).toHaveBeenCalledTimes(1));
    expect(api.staffCopy).toHaveBeenCalledTimes(1);
  });

  it('refuses in the preview a code that is the root’s own sign-in name, as a code already given', async () => {
    openApp('/staff/import');
    await chooseAndRead(await staffFile([{ name: 'Một', code: 'root' }, { name: 'Hai' }]));

    const text = (await screen.findByRole('table')).textContent ?? '';
    expect(text).toContain(words.import.refusedCodeTaken.replace('{{code}}', 'ROOT'));
    expect(
      screen.getByRole('button', { name: words.import.add.replace('{{count}}', '1') }),
    ).toBeTruthy();
  });

  it('Choose another file is disabled while a send runs', async () => {
    const send = pendingSend();
    openApp('/staff/import', { override: send.override });
    await chooseAndRead(await staffFile([{ name: 'Một' }, { name: 'Hai' }]));
    await userEvent.click(
      await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '2') }),
    );
    await waitFor(() => expect(send.calls).toHaveLength(1));

    expect(
      screen.getByRole('button', { name: words.import.another }).hasAttribute('disabled'),
    ).toBe(true);
    send.answer(0);
    await screen.findByText(words.import.doneAdded.replace('{{count}}', '2'));
  });

  it('the way back to the staff list leaves the preview when no send runs', async () => {
    openApp('/staff/import');
    await chooseAndRead(await staffFile([{ name: 'Một' }]));
    await screen.findByRole('heading', { level: 2, name: words.import.previewTitle });

    await userEvent.click(
      within(screen.getByTestId('pc-only-page')).getByRole('link', { name: words.staff.title }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { level: 2, name: words.import.previewTitle }),
      ).toBeNull(),
    );
  });

  it('the way back to the staff list does nothing while a send runs, and works again after it', async () => {
    const send = pendingSend();
    openApp('/staff/import', { override: send.override });
    await chooseAndRead(await staffFile([{ name: 'Một' }, { name: 'Hai' }]));
    await userEvent.click(
      await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '2') }),
    );
    await waitFor(() => expect(send.calls).toHaveLength(1));

    await userEvent.click(
      screen
        .getAllByRole('link', { name: words.staff.title })
        .find((link) => link.classList.contains('mantine-Anchor-root'))!,
    );
    expect(screen.queryByText(words.import.doneAdded.replace('{{count}}', '2'))).toBeNull();
    expect(screen.getByRole('button', { name: words.import.another })).toBeDefined();

    send.answer(0);
    await screen.findByText(words.import.doneAdded.replace('{{count}}', '2'));
  });

  it('The file input has a name of its own, the file field’s words, for a person who hears the page and for the walks that look it up', async () => {
    openApp('/staff/import');

    expect((await waitFor(field)).getAttribute('aria-label')).toBe(words.import.file);
  });

  it('A press on Choose another file while a send runs leaves the file held on screen, and the results are read against the rows sent', async () => {
    const send = pendingSend((row) => row.name === 'Hai');
    openApp('/staff/import', { override: send.override });
    await chooseAndRead(await staffFile([{ name: 'Một' }, { name: 'Hai' }, { name: 'Ba' }]));
    await userEvent.click(
      await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '3') }),
    );
    await waitFor(() => expect(send.calls).toHaveLength(1));

    // A disabled button takes no click; the click is sent so that an enabled one would be pressed.
    fireEvent.click(screen.getByRole('button', { name: words.import.another }));

    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4);
    expect(screen.queryByLabelText(starting(words.import.file))).toBeNull();
    send.answer(0);
    expect(await screen.findByText(words.import.doneAdded.replace('{{count}}', '2'))).toBeTruthy();
    const busy = within(screen.getByRole('table'));
    expect(busy.getByText('Hai')).toBeTruthy();
    expect(busy.getByText('3')).toBeTruthy();
    expect(busy.getAllByRole('row')).toHaveLength(2);
  });

  it('A double click on Add the rest sends the rest once', async () => {
    const send = await failedAfterFirstCall();

    await userEvent.dblClick(
      screen.getByRole('button', { name: words.import.addRest.replace('{{count}}', '50') }),
    );

    expect(send.calls.map((rows) => rows.length)).toEqual([100, 50, 50]);
    send.answer(2);
    expect(
      await screen.findByText(words.import.doneAdded.replace('{{count}}', '150')),
    ).toBeTruthy();
  });

  it('The results stay on screen while the rest is sent', async () => {
    const send = await failedAfterFirstCall();

    await userEvent.click(
      screen.getByRole('button', { name: words.import.addRest.replace('{{count}}', '50') }),
    );

    expect(screen.getByRole('heading', { level: 2, name: words.import.doneTitle })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: words.import.previewTitle })).toBeNull();
    send.answer(2);
    expect(
      await screen.findByText(words.import.doneAdded.replace('{{count}}', '150')),
    ).toBeTruthy();
  });

  it('The warning that the system stopped partway is not shown while the rest is sent', async () => {
    const send = await failedAfterFirstCall();
    expect(screen.getByText(words.import.failedPart)).toBeTruthy();

    await userEvent.click(
      screen.getByRole('button', { name: words.import.addRest.replace('{{count}}', '50') }),
    );

    expect(screen.queryByText(words.import.failedPart)).toBeNull();
    send.answer(2);
    expect(
      await screen.findByText(words.import.doneAdded.replace('{{count}}', '150')),
    ).toBeTruthy();
  });

  it('says a row the add refused as invalid apart from one whose code was taken', async () => {
    openApp('/staff/import', {
      override: (spied) => {
        spied.importEmployees.mockImplementation((rows) =>
          Promise.resolve({
            results: rows.map((row, at) =>
              at === 0
                ? { kind: 'refused' as const, reason: 'invalid' as const }
                : at === 1
                  ? { kind: 'refused' as const, reason: 'taken' as const }
                  : { kind: 'added' as const, employee: employee(row.name) },
            ),
          }),
        );
      },
    });
    await chooseAndRead(await staffFile([{ name: 'Một' }, { name: 'Hai' }, { name: 'Ba' }]));
    await userEvent.click(
      await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '3') }),
    );

    expect(await screen.findByText(words.import.doneAdded.replace('{{count}}', '1'))).toBeTruthy();
    expect(screen.getByText(words.import.doneRefused.replace('{{count}}', '1'))).toBeTruthy();
    expect(screen.getByText(words.import.doneInvalid.replace('{{count}}', '1'))).toBeTruthy();
  });

  it('refuses in the preview a personal item that is not valid, naming its column, and adds the rows that hold', async () => {
    openApp('/staff/import');
    await chooseAndRead(await staffFile([{ name: 'Một', idCard: '123' }, { name: 'Hai' }]));

    expect(await screen.findByText(summary(1, 2, 1))).toBeTruthy();
    expect(
      screen.getByText(words.import.refusedPersonal.replace('{{field}}', words.addPerson.idCard)),
    ).toBeTruthy();
  });

  it('refuses in the preview a phone that is still not a phone after the one rule has read it, naming its column, and reads +84 and dashes as the phone they are', async () => {
    openApp('/staff/import');
    await chooseAndRead(
      await staffFile([
        { name: 'Một', phone: '0909 12' },
        { name: 'Hai', phone: '+84 909-123-456' },
      ]),
    );

    expect(await screen.findByText(summary(1, 2, 1))).toBeTruthy();
    expect(
      screen.getByText(words.import.refusedPhone.replace('{{field}}', words.addPerson.phone)),
    ).toBeTruthy();
  });

  it('refuses in the preview a row whose details together are too long, as the add would', async () => {
    openApp('/staff/import');
    await chooseAndRead(
      await staffFile([{ name: 'Một', note: 'x'.repeat(9000) }, { name: 'Hai' }]),
    );

    expect(await screen.findByText(summary(1, 2, 1))).toBeTruthy();
    expect(screen.getByText(words.import.refusedRow)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: words.import.add.replace('{{count}}', '1') }),
    ).toBeTruthy();
  });

  it('A save that fails says the people may not all have been added, and offers the file again', async () => {
    openApp('/staff/import', {
      override: (spied) => {
        spied.importEmployees.mockRejectedValue(new ApiError(503));
      },
    });
    await chooseAndRead(await demoImportFile('en', 'import'));
    await userEvent.click(
      await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '3') }),
    );

    expect((await screen.findByRole('alert')).textContent).toContain(words.import.failed);
    expect(
      screen.getByRole('button', { name: words.import.add.replace('{{count}}', '3') }),
    ).toBeTruthy();
  });

  it('A file the root chooses again starts the page over', async () => {
    openApp('/staff/import');
    await chooseAndRead(await demoImportFile('en', 'import'));
    await userEvent.click(await screen.findByRole('button', { name: words.import.another }));

    expect(
      await within(await screen.findByTestId('pc-only-page')).findByRole('heading', {
        level: 2,
        name: words.import.title,
      }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: words.import.read }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(screen.getByText(words.import.pickFile)).toBeTruthy();
  });

  it('A CSV file previews like its Excel twin, and one that is not UTF-8 says to save it as CSV UTF-8', async () => {
    openApp('/staff/import');
    const columns = columnsOf(DEMO_STAFF_SETUP);
    const heading = columns.map((column) => headingOf(column, 'en'));
    const row = columns.map((column) => (column.key === 'name' ? 'Ngô Thu Hà' : ''));

    await chooseAndRead(
      new File(['\uFEFF' + csvOf([heading, row])], 'staff.csv', { type: 'text/csv' }),
    );
    expect(await screen.findByText(summary(1, 1, 0))).toBeTruthy();
    expect(screen.getByRole('table').textContent).toContain('Ngô Thu Hà');

    await userEvent.click(screen.getByRole('button', { name: words.import.another }));
    await chooseAndRead(new File([new Uint8Array([0x4e, 0x67, 0xf4])], 'old.csv'));
    await waitFor(async () =>
      expect((await screen.findByRole('alert')).textContent).toBe(words.import.notUtf8),
    );
  });

  it('A file over 2 MB or 500 rows is refused before reading, and one that is not an Excel file or has no name column or no row says what to fix', async () => {
    openApp('/staff/import');
    const alertText = async () => (await screen.findByRole('alert')).textContent;

    expect(IMPORT_MAX_BYTES).toBe(2 * 1024 * 1024);
    await chooseAndRead(new File([new Uint8Array(IMPORT_MAX_BYTES + 1)], 'big.xlsx'));
    expect(await alertText()).toBe(words.import.tooBig);

    await chooseAndRead(new File(['not a workbook'], 'text.xlsx'));
    await waitFor(async () => expect(await alertText()).toBe(words.import.unreadable));

    await chooseAndRead(await demoImportFile('en', 'import-no-name'));
    await waitFor(async () =>
      expect(await alertText()).toBe(
        words.import.noName.replace('{{name}}', headingOf(columnsOf(DEMO_STAFF_SETUP)[0], 'en')),
      ),
    );

    const headingsOnly = await staffFile([]);
    await chooseAndRead(headingsOnly);
    await waitFor(async () => expect(await alertText()).toBe(words.import.noRows));

    const crowd = Array.from({ length: IMPORT_MAX_ROWS + 1 }, (_, at) => ({ name: `Người ${at}` }));
    await chooseAndRead(await staffFile(crowd));
    await waitFor(async () => expect(await alertText()).toBe(words.import.tooMany));
  });

  it('A page whose data cannot be read offers another try', async () => {
    openApp('/staff/import', {
      override: (spied) => {
        spied.staffCopy.mockRejectedValueOnce(new ApiError(503));
      },
    });

    await userEvent.click(await screen.findByRole('button', { name: words.common.retry }));

    expect(await screen.findByRole('button', { name: words.import.template })).toBeTruthy();
  });

  it('Only the root imports: someone allowed every staff right is shown the page that says they may not open it, and nothing is asked', async () => {
    const { api } = openApp('/staff/import', { as: 'EMP-0001' });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.forbidden.title }),
    ).toBeTruthy();
    expect(api.getStaffSetup).not.toHaveBeenCalled();
    // told so at every width: never that the page wants a computer
    expect(screen.queryByTestId('pc-only-page')).toBeNull();
    expect(screen.queryByText(words.import.title)).toBeNull();
  });
});

describe('the walk spec’s steps for the import, replayed on the real router', () => {
  it('walk each language through the template, the file, the preview, the add and the file without the name column, by the whole labels the spec uses', async () => {
    for (const language of ['vi', 'en'] as const) {
      const words = DICTIONARIES[language];
      const whole = (text: string) =>
        new RegExp(`^${text.replace(/[(){}.*+?^$|[\]\\]/g, '\\$&')}$`);

      // 19. the template handed over, the file chosen
      const first = openApp('/staff/import', { language });
      // the title stands while the data is read: the button comes with it
      await userEvent.click(
        await screen.findByRole('button', { name: whole(words.import.template) }),
      );
      // The template is made after its two libraries load, so it is handed over a moment later.
      await waitFor(() => expect(saved.at(-1)?.name).toBe(`staff-${language}.xlsx`));
      const picked = await demoImportFile(language, 'import');
      await userEvent.upload(field(), picked);
      expect(await screen.findByText(picked.name)).toBeTruthy();

      // 20. the rows read
      await userEvent.click(screen.getByRole('button', { name: whole(words.import.read) }));
      await screen.findByRole('heading', { level: 2, name: words.import.previewTitle });
      expect(screen.getAllByText(whole(words.import.willAdd))).toHaveLength(3);

      // 21. the people added
      await userEvent.click(
        screen.getByRole('button', { name: whole(words.import.add.replace('{{count}}', '3')) }),
      );
      await screen.findByRole('heading', { level: 2, name: words.import.doneTitle });
      expect(screen.getByText(words.import.doneAdded.replace('{{count}}', '3'))).toBeTruthy();
      first.unmount();

      // 22. the file without the name column
      const second = openApp('/staff/import', { language });
      const lacking = await demoImportFile(language, 'import-no-name');
      await userEvent.upload(await waitFor(field), lacking);
      await userEvent.click(screen.getByRole('button', { name: whole(words.import.read) }));
      expect((await screen.findByRole('alert')).textContent).toBe(
        words.import.noName.replaceAll('{{name}}', words.addPerson.name),
      );
      second.unmount();
    }
  });
});

type Rows = Parameters<Api['importEmployees']>[0];

/** A stubbed import whose calls stay pending until `answer(n)` answers the n-th call (from 0) with
 * one result for each row sent: added, or busy where `busy` says so. The call numbered `failing` is
 * rejected with a 503 at once. */
function pendingSend(busy: (row: Rows[number]) => boolean = () => false, failing = -1) {
  const calls: Rows[] = [];
  const answers: (() => void)[] = [];
  return {
    calls,
    answer: (at: number) => answers[at]?.(),
    override: (spied: Spied) => {
      spied.importEmployees.mockImplementation((rows) => {
        const at = calls.push(rows) - 1;
        if (at === failing) return Promise.reject(new ApiError(503));
        return new Promise((resolve) => {
          answers[at] = () =>
            resolve({
              results: rows.map((row) =>
                busy(row)
                  ? { kind: 'refused' as const, reason: 'busy' as const }
                  : { kind: 'added' as const, employee: employee(row.name) },
              ),
            });
        });
      });
    },
  };
}

/** The page after 150 rows were sent: the first call answered, the second failed, so the results of
 * the first stand and 50 rows are left to add. */
async function failedAfterFirstCall() {
  const send = pendingSend(() => false, 1);
  openApp('/staff/import', { override: send.override });
  await chooseAndRead(
    await staffFile(Array.from({ length: 150 }, (_, at) => ({ name: `Người ${at}` }))),
  );
  await userEvent.click(
    await screen.findByRole('button', { name: words.import.add.replace('{{count}}', '150') }),
  );
  await waitFor(() => expect(send.calls).toHaveLength(1));
  send.answer(0);
  await screen.findByText(words.import.doneAdded.replace('{{count}}', '100'));
  return send;
}

/** An added person as the BFF would answer, for a stubbed call. */
function employee(name: string) {
  return {
    id: demoId(Math.abs(hash(name))),
    code: `X-${hash(name)}`,
    name,
    department: null,
    position: null,
    permissions: {},
    archived: false,
    extra: {},
  };
}
/** The copy with these people alone. */
const holding = (copy: StaffCopy, people: Employee[]): StaffCopy =>
  copy.changed
    ? {
        ...copy,
        data: {
          ...copy.data,
          people: people.map((one) => ({
            employee: one,
            version: demoId(1),
            signIn: { name: one.code, ready: false },
          })),
        },
      }
    : copy;

function hash(text: string) {
  return [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 1_000_000, 7);
}

describe('the import page below a PC’s width', () => {
  it('stands under a note in the page’s frame, which the stylesheet shows below 1200 px: the page’s title, the words that the import is done on a computer, and the way back to the staff list; the page stays mounted', async () => {
    openApp('/staff/import');
    const note = within(await screen.findByTestId('pc-only-note'));
    expect(note.getByRole('heading', { level: 2, name: words.import.title })).toBeTruthy();
    expect(note.getByText(words.import.pcOnly)).toBeTruthy();
    expect(note.getByRole('link', { name: words.staff.title }).getAttribute('href')).toBe('/staff');
    expect(screen.getByTestId('pc-only-note').className).toContain('mantine-hidden-from-lg');
    // the page is not replaced: its file field is in the page, waiting under the note
    await waitFor(() => expect(field()).toBeTruthy());
    expect(screen.getByTestId('pc-only-page').contains(field())).toBe(true);
  });

  it('speaks the note in Vietnamese too', async () => {
    openApp('/staff/import', { language: 'vi' });
    expect(
      within(await screen.findByTestId('pc-only-note')).getByText(wordsVi.import.pcOnly),
    ).toBeTruthy();
  });
});

describe('a file with headings the import does not read', () => {
  const read = async (extra: string[]) => {
    openApp('/staff/import');
    const columns = columnsOf(DEMO_STAFF_SETUP).map((column) => headingOf(column, 'en'));
    const person = columns.map((_, at) => (at === 1 ? 'An' : ''));
    await chooseAndRead(
      new File(
        [
          csvOf([
            [...columns, ...extra],
            [...person, ...extra],
          ]),
        ],
        'staff.csv',
      ),
    );
    await screen.findByRole('heading', { level: 2, name: words.import.previewTitle });
  };
  const unread = (names: string) => words.import.unread.replace('{{names}}', names);

  it('names each of a few', async () => {
    await read(['Shoe size', 'Locker']);
    expect(screen.getByText(unread('Shoe size, Locker'))).toBeTruthy();
  });

  it('names the first ten of more and says how many are left', async () => {
    const extra = Array.from({ length: 12 }, (_, at) => `Extra ${at + 1}`);
    await read(extra);
    const said = [
      extra.slice(0, 10).join(', '),
      words.import.unreadMore.replace('{{count}}', '2'),
    ].join(' ');
    expect(screen.getByText(unread(said))).toBeTruthy();
  });
});
