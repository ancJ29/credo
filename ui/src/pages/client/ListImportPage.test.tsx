import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, LIST_FULL } from '@credo/shared';
import { DEMO_CUSTOMER_FIELDS, DEMO_PRODUCT_FIELDS, demoId } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp } from '../../../tests/open';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { demoImportFile } from '../../importDemo';
import { readFirstSheet, writeWorkbook } from '../../importFile';
import { type Cells, headingOf, type ListKind, LISTS } from '../../listSheet';

const words = DICTIONARIES.en;
const wordsVi = DICTIONARIES.vi;
/** The import page itself: the page's frame draws a note beside it below 1200, which names the same way back. */
const onPage = () => within(screen.getByTestId('pc-only-page'));
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

/** A file of a list in English: the list's headings, then these rows by column key. */
async function listFile(kind: ListKind, rows: Cells[], name = `${kind}.xlsx`) {
  const columns = LISTS[kind].columns;
  const blob = await writeWorkbook([
    {
      name: 'List',
      rows: [
        columns.map((key) => headingOf(key, 'en')),
        ...rows.map((row) => columns.map((key) => row[key] ?? '')),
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

// The app's first draw in a file is cold (its code run for the first time, about 150 ms here and five times that on a
// loaded machine), which the first test's one-second wait met: the app is drawn once, to the page a person sees, before the
// tests, off their clock (the hook's own limit, 10 s, bounds it).
beforeAll(async () => {
  const drawn = openApp('/customers/import', { language: 'en' });
  await screen.findByRole('button', { name: words.import.template }, { timeout: 10_000 });
  drawn.unmount();
});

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

/** An added customer as the BFF would answer, for a stubbed call. */
const customer = (name: string) => ({
  id: demoId(999),
  code: 'X-1',
  name,
  extra: {},
});

/** A call that writes its first two rows, its answer then lost. */
const lostAfterTwo =
  <Row, Reply>(call: (rows: Row[]) => Promise<Reply>) =>
  async (rows: Row[]): Promise<Reply> => {
    await call(rows.slice(0, 2));
    throw new ApiError(null);
  };

describe('the import page for the customers', () => {
  it('For each list the app gives a template in Vietnamese or English, handed over by the page', async () => {
    for (const [kind, language] of [
      ['customers', 'en'],
      ['products', 'vi'],
    ] as const) {
      saved.length = 0;
      const drawn = openApp(`/${kind}/import`, { language });
      const words = DICTIONARIES[language];
      await userEvent.click(await screen.findByRole('button', { name: words.import.template }));

      await waitFor(() => expect(saved).toHaveLength(1));
      expect(saved[0]?.name).toBe(`${kind}-${language}.xlsx`);
      const table = await readFirstSheet(saved[0].blob);
      // the demo company's customers and products each have two own fields, which the template asks for after the fixed columns
      expect(table[0]).toEqual([
        ...LISTS[kind].columns.map((key) => headingOf(key, language)),
        ...(kind === 'customers' ? DEMO_CUSTOMER_FIELDS : DEMO_PRODUCT_FIELDS).map(
          (field) => field.label[language],
        ),
      ]);
      expect(table).toHaveLength(3);
      drawn.unmount();
    }
  });

  it('reads the fields fresh each time the page opens: while the new read is out, the page holds back the last visit’s fields instead of drawing them', async () => {
    const { api } = openApp('/customers/import', { language: 'en' });
    await screen.findByRole('button', { name: words.import.template });
    await userEvent.click(onPage().getByRole('link', { name: words.lists.customers.toList }));
    const link = await screen.findByRole('link', { name: words.lists.import });
    vi.mocked(api.listFieldsCopy).mockImplementation(() => new Promise(() => undefined));
    const reads = vi.mocked(api.listFieldsCopy).mock.calls.length;

    await userEvent.click(link);

    await waitFor(() =>
      expect(vi.mocked(api.listFieldsCopy).mock.calls.length).toBeGreaterThan(reads),
    );
    expect(screen.queryByRole('button', { name: words.import.template })).toBeNull();
  });

  it('Before anything is saved, the root sees each row read and the reason for any refused; Add adds only the rows that hold, and the list then shows them', async () => {
    const { api } = openApp('/customers/import');
    await chooseAndRead(await demoImportFile('en', 'customers'));

    expect(
      await screen.findByRole('heading', { level: 2, name: words.import.previewTitle }),
    ).toBeTruthy();
    expect(screen.getByText(summary(3, 5, 2))).toBeTruthy();
    expect(api.importCustomers).not.toHaveBeenCalled();
    const text = screen.getByRole('table').textContent ?? '';
    expect(text).toContain(words.lists.refusedCodeTaken.replace('{{code}}', 'KH-002'));
    expect(text).toContain(words.lists.refusedName);
    expect(text).toContain('0909-330-007');

    await userEvent.click(
      screen.getByRole('button', { name: words.lists.customers.add.replace('{{count}}', '3') }),
    );

    expect(
      await screen.findByRole('heading', { level: 2, name: words.lists.customers.doneTitle }),
    ).toBeTruthy();
    expect(
      screen.getByText(words.lists.customers.doneAdded.replace('{{count}}', '3')),
    ).toBeTruthy();
    expect(screen.queryByText(counted(words.lists.doneTaken))).toBeNull();
    expect(screen.queryByText(counted(words.lists.doneInvalid))).toBeNull();
    expect(vi.mocked(api.importCustomers).mock.calls[0]?.[0].map((row) => row.code)).toEqual([
      'KH-007',
      'KH-008',
      'KH-009',
    ]);
    await userEvent.click(onPage().getByRole('link', { name: words.nav.customers }));
    expect(await screen.findByText('KH-009')).toBeTruthy();
    expect(screen.getByText('Công ty TNHH Gia Khang')).toBeTruthy();
  });

  it('A row the system could not answer for is listed by its row and name, “not added, try again”, and the rest goes on; the same file sent again is refused row by row as already in the list', async () => {
    const { api } = openApp('/customers/import', {
      override: (spied, original) => {
        spied.importCustomers.mockImplementationOnce(async (rows) => {
          // the second row is never written: the system was busy on it
          const reply = await original.importCustomers(rows.filter((_, at) => at !== 1));
          const busy = { kind: 'refused' as const, reason: 'busy' as const };
          return { results: [reply.results[0], busy, ...reply.results.slice(1)] };
        });
      },
    });
    await chooseAndRead(await demoImportFile('en', 'customers'));
    await userEvent.click(
      await screen.findByRole('button', {
        name: words.lists.customers.add.replace('{{count}}', '3'),
      }),
    );

    expect(
      await screen.findByText(words.lists.customers.doneAdded.replace('{{count}}', '2')),
    ).toBeTruthy();
    const busy = within(screen.getByRole('table'));
    expect(busy.getByText('Công ty TNHH Gia Khang')).toBeTruthy();
    expect(busy.getByText('3')).toBeTruthy();
    expect(busy.getByText(words.import.busy)).toBeTruthy();
    expect(busy.getAllByRole('row')).toHaveLength(2);

    // the same file, sent again from a page opened afresh, finds its codes in the list
    await userEvent.click(onPage().getByRole('link', { name: words.nav.customers }));
    await screen.findByText('KH-009');
    await userEvent.click(screen.getByRole('link', { name: words.lists.import }));
    await chooseAndRead(await demoImportFile('en', 'customers'));
    expect(await screen.findByText(summary(1, 5, 4))).toBeTruthy();
    const text = screen.getByRole('table').textContent ?? '';
    expect(text).toContain(words.lists.refusedCodeTaken.replace('{{code}}', 'KH-007'));
    expect(text).toContain(words.lists.refusedCodeTaken.replace('{{code}}', 'KH-009'));
    expect(api.importCustomers).toHaveBeenCalledTimes(1);
  });

  it('says a code that was taken meanwhile apart from a row refused as invalid, and counts them apart', async () => {
    openApp('/customers/import', {
      override: (spied) => {
        spied.importCustomers.mockImplementation((rows) =>
          Promise.resolve({
            results: rows.map((row, at) =>
              at === 0
                ? { kind: 'refused' as const, reason: 'invalid' as const }
                : at === 1
                  ? { kind: 'refused' as const, reason: 'taken' as const }
                  : { kind: 'added' as const, record: customer(row.name) },
            ),
          }),
        );
      },
    });
    await chooseAndRead(await demoImportFile('en', 'customers'));
    await userEvent.click(
      await screen.findByRole('button', {
        name: words.lists.customers.add.replace('{{count}}', '3'),
      }),
    );

    expect(
      await screen.findByText(words.lists.customers.doneAdded.replace('{{count}}', '1')),
    ).toBeTruthy();
    expect(screen.getByText(words.lists.doneTaken.replace('{{count}}', '1'))).toBeTruthy();
    expect(screen.getByText(words.lists.doneInvalid.replace('{{count}}', '1'))).toBeTruthy();
  });

  it('sends a file’s rows a call’s worth at a time; when a later call fails, keeps the results of the calls answered, and sends only the rows not answered when the root adds the rest', async () => {
    let calls = 0;
    const { api } = openApp('/customers/import', {
      override: (spied) => {
        spied.importCustomers.mockImplementation((rows) => {
          if (++calls === 2) return Promise.reject(new ApiError(503));
          return Promise.resolve({
            results: rows.map((row) => ({ kind: 'added' as const, record: customer(row.name) })),
          });
        });
      },
    });
    const many = Array.from({ length: 150 }, (_, at) => ({ code: `K-${at}`, name: `Khách ${at}` }));
    await chooseAndRead(await listFile('customers', many));
    await userEvent.click(
      await screen.findByRole('button', {
        name: words.lists.customers.add.replace('{{count}}', '150'),
      }),
    );

    expect(
      await screen.findByText(words.lists.customers.doneAdded.replace('{{count}}', '100')),
    ).toBeTruthy();
    expect(screen.getByText(words.lists.failedPart)).toBeTruthy();
    expect(
      screen.queryByRole('button', {
        name: withCount(words.lists.customers.add),
      }),
    ).toBeNull();

    await userEvent.click(
      screen.getByRole('button', { name: words.import.addRest.replace('{{count}}', '50') }),
    );

    expect(
      await screen.findByText(words.lists.customers.doneAdded.replace('{{count}}', '150')),
    ).toBeTruthy();
    expect(screen.queryByText(words.lists.failedPart)).toBeNull();
    const sent = vi.mocked(api.importCustomers).mock.calls.map((call) => call[0]);
    expect(sent.map((rows) => rows.length)).toEqual([100, 50, 50]);
    expect(sent[2]?.[0]?.code).toBe('K-100');
  });

  it.each([
    ['customers', 'importCustomers'],
    ['products', 'importProducts'],
  ] as const)(
    'When a call gets no answer, the list of %s is read again: the rows it holds now count as added, and only the others are sent when the root adds the rest',
    async (kind, call) => {
      const { api } = openApp(`/${kind}/import`, {
        override: (spied, original) => {
          spied.importCustomers.mockImplementationOnce(
            lostAfterTwo((rows) => original.importCustomers(rows)),
          );
          spied.importProducts.mockImplementationOnce(
            lostAfterTwo((rows) => original.importProducts(rows)),
          );
        },
      });
      await chooseAndRead(await demoImportFile('en', kind));
      await userEvent.click(
        await screen.findByRole('button', {
          name: words.lists[kind].add.replace('{{count}}', '3'),
        }),
      );

      expect(await screen.findByText(words.lists.failedPart)).toBeTruthy();
      expect(screen.getByText(words.lists[kind].doneAdded.replace('{{count}}', '2'))).toBeTruthy();
      await userEvent.click(
        screen.getByRole('button', { name: words.import.addRest.replace('{{count}}', '1') }),
      );

      expect(
        await screen.findByText(words.lists[kind].doneAdded.replace('{{count}}', '3')),
      ).toBeTruthy();
      // a row added by the lost call is never said to be a code already taken
      expect(screen.queryByText(counted(words.lists.doneTaken))).toBeNull();
      const sent = vi.mocked(api[call]).mock.calls.map(([rows]) => rows.map((row) => row.code));
      expect(sent).toEqual([expect.any(Array), [sent[0]?.[2]]]);
    },
  );

  it('When a call gets no answer and the list cannot be read again, nothing is said to be added and the whole file is offered again', async () => {
    let reads = 0;
    openApp('/customers/import', {
      override: (spied, original) => {
        spied.customersCopy.mockImplementation((version) =>
          ++reads === 1 ? original.customersCopy(version) : Promise.reject(new ApiError(null)),
        );
        spied.importCustomers.mockRejectedValue(new ApiError(null));
      },
    });
    await chooseAndRead(await demoImportFile('en', 'customers'));
    const add = words.lists.customers.add.replace('{{count}}', '3');
    await userEvent.click(await screen.findByRole('button', { name: add }));

    expect((await screen.findByRole('alert')).textContent).toContain(words.lists.failed);
    expect(screen.getByRole('button', { name: add })).toBeTruthy();
    expect(reads).toBe(2);
  });

  it('A save that fails says the rows may not all have been added, and offers the file again', async () => {
    openApp('/customers/import', {
      override: (spied) => {
        spied.importCustomers.mockRejectedValue(new ApiError(503));
      },
    });
    await chooseAndRead(await demoImportFile('en', 'customers'));
    await userEvent.click(
      await screen.findByRole('button', {
        name: words.lists.customers.add.replace('{{count}}', '3'),
      }),
    );

    expect((await screen.findByRole('alert')).textContent).toContain(words.lists.failed);
    expect(
      screen.getByRole('button', { name: words.lists.customers.add.replace('{{count}}', '3') }),
    ).toBeTruthy();
  });

  it('An import into a full list says the list is full: with the whole file offered again when no call was answered, else beside the rows added, the rest offered', async () => {
    const full = () => Promise.reject(new ApiError(413, false, null, LIST_FULL));
    const many = Array.from({ length: 150 }, (_, at) => ({ code: `K-${at}`, name: `Khách ${at}` }));
    for (const before of [0, 1]) {
      let calls = 0;
      const drawn = openApp('/customers/import', {
        override: (spied) => {
          spied.importCustomers.mockImplementation((rows) => {
            if (calls++ === before) return full();
            const results = rows.map((row) => ({
              kind: 'added' as const,
              record: customer(row.name),
            }));
            return Promise.resolve({ results });
          });
        },
      });
      await chooseAndRead(await listFile('customers', many));
      const add = words.lists.customers.add.replace('{{count}}', '150');
      await userEvent.click(await screen.findByRole('button', { name: add }));

      expect(await screen.findByText(words.lists.full)).toBeTruthy();
      expect(screen.queryByText(words.lists.failed)).toBeNull();
      expect(screen.queryByText(words.lists.failedPart)).toBeNull();
      const again = before === 0 ? add : words.import.addRest.replace('{{count}}', '50');
      expect(screen.getByRole('button', { name: again })).toBeTruthy();
      drawn.unmount();
    }
  });

  it('Choose another file starts the page over, and is disabled while a send runs', async () => {
    let answer: () => void = () => {};
    openApp('/customers/import', {
      override: (spied, original) => {
        spied.importCustomers.mockImplementation(
          (rows) =>
            new Promise((resolve) => {
              answer = () => void original.importCustomers(rows).then(resolve);
            }),
        );
      },
    });
    await chooseAndRead(await demoImportFile('en', 'customers'));
    await userEvent.click(
      await screen.findByRole('button', {
        name: words.lists.customers.add.replace('{{count}}', '3'),
      }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: words.import.another }).hasAttribute('disabled'),
      ).toBe(true),
    );
    // a disabled button takes no click; the click is sent so that an enabled one would be pressed
    fireEvent.click(screen.getByRole('button', { name: words.import.another }));
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(6);
    answer();
    await screen.findByText(words.lists.customers.doneAdded.replace('{{count}}', '3'));
  });

  it('A file the root chooses again starts the page over', async () => {
    openApp('/customers/import');
    await chooseAndRead(await demoImportFile('en', 'customers'));
    await userEvent.click(await screen.findByRole('button', { name: words.import.another }));

    expect(
      await within(await screen.findByTestId('pc-only-page')).findByRole('heading', {
        level: 2,
        name: words.lists.customers.importTitle,
      }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: words.import.read }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(screen.getByText(words.import.pickFile)).toBeTruthy();
  });

  it('a way back to the list stands above the title while a file is to be chosen', async () => {
    openApp('/customers/import');
    const back = await within(await screen.findByTestId('pc-only-page')).findByRole('link', {
      name: words.lists.customers.toList,
    });
    expect(back.getAttribute('href')).toBe('/customers');
    // it draws the list's name, the full words being the link's own name
    expect(back.textContent).toBe(words.nav.customers);
  });

  it('the preview and the result of an import keep the way back at the title’s start, the list’s name', async () => {
    openApp('/customers/import');
    await chooseAndRead(await demoImportFile('en', 'customers'));
    await screen.findByRole('heading', { level: 2, name: words.import.previewTitle });

    expect(onPage().getByRole('link', { name: words.lists.customers.toList }).textContent).toBe(
      words.nav.customers,
    );
    await userEvent.click(
      screen.getByRole('button', { name: words.lists.customers.add.replace('{{count}}', '3') }),
    );
    await screen.findByRole('heading', { level: 2, name: words.lists.customers.doneTitle });
    // the way back stays at the title's start beside the button that opens the list
    const way = onPage().getByRole('link', { name: words.nav.customers });
    const open = onPage().getByRole('link', { name: words.lists.customers.toList });
    expect([way, open].map((one) => one.getAttribute('href'))).toEqual([
      '/customers',
      '/customers',
    ]);
  });

  it('below a PC an import stands under a note with its list’s way back, the page staying mounted', async () => {
    for (const kind of ['customers', 'products'] as const) {
      const drawn = openApp(`/${kind}/import`, { language: 'vi' });
      const note = within(await screen.findByTestId('pc-only-note'));
      expect(
        note.getByRole('heading', { level: 2, name: wordsVi.lists[kind].importTitle }),
      ).toBeTruthy();
      expect(note.getByText(wordsVi.import.pcOnly)).toBeTruthy();
      expect(
        note.getByRole('link', { name: wordsVi.lists[kind].toList }).getAttribute('href'),
      ).toBe(`/${kind}`);
      expect(screen.getByTestId('pc-only-note').className).toContain('mantine-hidden-from-lg');
      expect(screen.getByTestId('pc-only-page').className).toContain('mantine-visible-from-lg');
      drawn.unmount();
    }
  });

  it('A file taken back out of the field leaves nothing chosen', async () => {
    openApp('/customers/import');
    await userEvent.upload(await waitFor(field), await demoImportFile('en', 'customers'));
    expect(screen.getByText('customers.xlsx')).toBeTruthy();

    await userEvent.upload(field(), []);

    expect(screen.getByText(words.import.pickFile)).toBeTruthy();
  });

  it('A CSV file previews like its Excel twin, and one that is not UTF-8 says to save it as CSV UTF-8', async () => {
    openApp('/customers/import');
    const columns = LISTS.customers.columns;
    const heading = columns.map((key) => headingOf(key, 'en'));
    const row = columns.map((key) =>
      key === 'code' ? 'KH-900' : key === 'name' ? 'Ngô Thu Hà' : '',
    );

    await chooseAndRead(new File([csvOf([heading, row])], 'customers.csv', { type: 'text/csv' }));
    expect(await screen.findByText(summary(1, 1, 0))).toBeTruthy();
    expect(screen.getByRole('table').textContent).toContain('Ngô Thu Hà');

    await userEvent.click(screen.getByRole('button', { name: words.import.another }));
    await chooseAndRead(new File([new Uint8Array([0x4e, 0x67, 0xf4])], 'old.csv'));
    await waitFor(async () =>
      expect((await screen.findByRole('alert')).textContent).toBe(words.import.notUtf8),
    );
  });

  it('A file over 2 MB or 500 rows, or without its code or name column, is refused before any row is read, saying what to fix', async () => {
    openApp('/customers/import');
    const alertText = async () => (await screen.findByRole('alert')).textContent;

    await chooseAndRead(new File([new Uint8Array(IMPORT_MAX_BYTES + 1)], 'big.xlsx'));
    expect(await alertText()).toBe(words.import.tooBig);

    await chooseAndRead(new File(['not a workbook'], 'text.xlsx'));
    await waitFor(async () => expect(await alertText()).toBe(words.import.unreadable));

    await chooseAndRead(await demoImportFile('en', 'customers-no-code'));
    await waitFor(async () =>
      expect(await alertText()).toBe(
        words.lists.noColumn.replaceAll('{{name}}', words.lists.columns.code),
      ),
    );

    const noName = await writeWorkbook([
      { name: 'List', rows: [[words.lists.columns.code], ['KH-1']] },
    ]);
    await chooseAndRead(new File([noName], 'no-name.xlsx'));
    await waitFor(async () =>
      expect(await alertText()).toBe(
        words.lists.noColumn.replaceAll('{{name}}', words.lists.columns.name),
      ),
    );

    await chooseAndRead(await listFile('customers', []));
    await waitFor(async () => expect(await alertText()).toBe(words.import.noRows));

    const crowd = Array.from({ length: IMPORT_MAX_ROWS + 1 }, (_, at) => ({
      code: `K-${at}`,
      name: 'Tên',
    }));
    await chooseAndRead(await listFile('customers', crowd));
    await waitFor(async () => expect(await alertText()).toBe(words.import.tooMany));
  });

  it('A page whose data cannot be read offers another try', async () => {
    openApp('/customers/import', {
      override: (spied) => {
        spied.customersCopy.mockRejectedValueOnce(new ApiError(503));
      },
    });

    await userEvent.click(await screen.findByRole('button', { name: words.common.retry }));

    expect(await screen.findByRole('button', { name: words.import.template })).toBeTruthy();
  });
});

describe('the import page for the products', () => {
  it('Before anything is saved, the root sees each product row read, a price refused with what was typed, and Add adds the products that hold, whose prices the list then shows', async () => {
    const { api } = openApp('/products/import');
    await chooseAndRead(await demoImportFile('en', 'products'));

    expect(
      await screen.findByRole('heading', { level: 2, name: words.import.previewTitle }),
    ).toBeTruthy();
    expect(screen.getByText(summary(3, 5, 2))).toBeTruthy();
    const text = screen.getByRole('table').textContent ?? '';
    expect(text).toContain(words.lists.refusedPrice.replace('{{typed}}', 'thương lượng'));
    expect(text).toContain(words.lists.refusedCodeTaken.replace('{{code}}', 'VT-002'));
    expect(text).toContain('88.000');

    await userEvent.click(
      screen.getByRole('button', { name: words.lists.products.add.replace('{{count}}', '3') }),
    );

    expect(
      await screen.findByRole('heading', { level: 2, name: words.lists.products.doneTitle }),
    ).toBeTruthy();
    expect(vi.mocked(api.importProducts).mock.calls[0]?.[0].map((row) => row.price)).toEqual([
      88000, 180000, 72000,
    ]);
    await userEvent.click(onPage().getByRole('link', { name: words.nav.products }));
    expect(await screen.findByText('VT-009')).toBeTruthy();
    expect(screen.getByText('72,000')).toBeTruthy();
  });

  it('says a unit that is empty or too long, and a row whose cells fit but fail the add, in words', async () => {
    openApp('/products/import');
    await chooseAndRead(
      await listFile('products', [
        { code: 'SP-1', name: 'Không đơn vị', price: '5000' },
        { code: 'SP-2', name: 'Ghi chú dài', unit: 'bao', price: '5000', note: 'x'.repeat(9000) },
        { code: '', name: 'Không mã', unit: 'bao', price: '5000' },
        { code: 'a b', name: 'Mã sai', unit: 'bao', price: '5000' },
        { code: 'SP-5', name: 'Một', unit: 'bao', price: '5000' },
        { code: 'sp-5', name: 'Hai', unit: 'bao', price: '5000' },
      ]),
    );

    const text = (await screen.findByRole('table')).textContent ?? '';
    for (const reason of [
      words.lists.refusedUnit,
      words.lists.refusedRow,
      words.lists.refusedCodeMissing,
      words.lists.refusedCodeInvalid.replace('{{code}}', 'a b'),
      words.lists.refusedCodeTwice.replace('{{code}}', 'SP-5'),
    ]) {
      expect(text).toContain(reason);
    }
  });

  it('The file input has a name of its own, the file field’s words', async () => {
    openApp('/customers/import');

    expect((await waitFor(field)).getAttribute('aria-label')).toBe(words.import.file);
  });

  it('reads a customer’s own fields from their columns, a choice by its name in either language; a cell that does not fit refuses its row in the staff import’s words; a file with no such column still reads', async () => {
    const [group, tax] = DEMO_CUSTOMER_FIELDS;
    const { api } = openApp('/customers/import');
    const blob = await writeWorkbook([
      {
        name: 'List',
        rows: [
          ['Code', 'Name', group.label.vi, tax.label.en],
          ['KH-1', 'Có nhóm', 'đại lý', 'MST-1'],
          ['KH-2', 'Nhóm lạ', 'Không có', ''],
          ['KH-3', 'Chỉ có nhóm', 'Dealer', ''],
        ],
      },
    ]);
    await chooseAndRead(new File([blob], 'own.xlsx'));

    const rows = (await screen.findAllByRole('row')).map((row) => row.textContent ?? '');
    expect(rows[2]).toContain(
      words.import.refusedField
        .replace('{{field}}', group.label.en)
        .replace('{{why}}', words.fields.invalidChoice),
    );
    await userEvent.click(
      screen.getByRole('button', { name: words.lists.customers.add.replace('{{count}}', '2') }),
    );
    await waitFor(() => expect(api.importCustomers).toHaveBeenCalled());
    expect(vi.mocked(api.importCustomers).mock.calls[0]?.[0].map((row) => row.extra)).toEqual([
      { group: 'dealer', taxId: 'MST-1' },
      { group: 'dealer' },
    ]);
  });

  it('never lets a field keyed as a built-in cell overwrite it: the import’s own value goes under its key', async () => {
    const drawn = openApp('/customers/import', {
      override: (_spied, original) => {
        void original.getCustomerSetup().then(({ version }) =>
          original.saveCustomerSetup(
            {
              customFields: [
                {
                  key: 'name',
                  label: { vi: 'Tên khác', en: 'Other name' },
                  kind: 'text',
                  options: [],
                  inList: false,
                },
              ],
            },
            version,
          ),
        );
      },
    });
    await screen.findByRole('button', { name: words.import.template });
    const blob = await writeWorkbook([
      {
        name: 'List',
        rows: [
          ['Code', 'Name', 'Other name'],
          ['KH-1', 'Real', 'Own'],
        ],
      },
    ]);
    await chooseAndRead(new File([blob], 'own.xlsx'));
    await userEvent.click(
      await screen.findByRole('button', {
        name: words.lists.customers.add.replace('{{count}}', '1'),
      }),
    );

    await waitFor(() => expect(drawn.api.importCustomers).toHaveBeenCalled());
    expect(vi.mocked(drawn.api.importCustomers).mock.calls[0]?.[0][0]).toMatchObject({
      name: 'Real',
      extra: { name: 'Own' },
    });
  });

  it('gives the products the same: a template column and a note for each own field, a field keyed price or unit never meeting the built-in cell, a cell that does not fit refusing its row', async () => {
    const own = (key: string, kind: 'text' | 'number') => ({
      key,
      label: { vi: `Riêng ${key}`, en: `Own ${key}` },
      kind,
      options: [],
      inList: false,
    });
    const drawn = openApp('/products/import', {
      override: (_spied, original) => {
        void original.getProductSetup().then(({ version }) =>
          original.saveProductSetup(
            {
              customFields: [own('price', 'text'), own('unit', 'text'), own('weight', 'number')],
            },
            version,
          ),
        );
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: words.import.template }));
    const template = await readFirstSheet(new File([saved[0].blob], 'template.xlsx'));
    expect(template[0]?.slice(-3)).toEqual(['Own price', 'Own unit', 'Own weight']);
    const blob = await writeWorkbook([
      {
        name: 'List',
        rows: [
          [
            ...[...LISTS.products.columns.slice(0, 4)].map((key) => headingOf(key, 'en')),
            'Own price',
            'Own unit',
            'Own weight',
          ],
          ['VT-1', 'Gạch', 'viên', '1200', 'giá riêng', 'đv riêng', '5'],
          ['VT-2', 'Cát', 'khối', '300', '', '', 'x'],
        ],
      },
    ]);
    await chooseAndRead(new File([blob], 'own.xlsx'));

    const rows = (await screen.findAllByRole('row')).map((row) => row.textContent ?? '');
    expect(rows[2]).toContain(
      words.import.refusedField
        .replace('{{field}}', 'Own weight')
        .replace('{{why}}', words.fields.invalidNumber),
    );
    await userEvent.click(
      await screen.findByRole('button', {
        name: words.lists.products.add.replace('{{count}}', '1'),
      }),
    );

    await waitFor(() => expect(drawn.api.importProducts).toHaveBeenCalled());
    expect(vi.mocked(drawn.api.importProducts).mock.calls[0]?.[0][0]).toMatchObject({
      name: 'Gạch',
      unit: 'viên',
      price: 1200,
      extra: { price: 'giá riêng', unit: 'đv riêng', weight: 5 },
    });
  });

  it('says a customer’s phone that is not a phone, in the staff import’s words with the column named', async () => {
    openApp('/customers/import');
    await chooseAndRead(
      await listFile('customers', [
        { code: 'KH-1', name: 'Ngắn', phone: '0900' },
        { code: 'KH-2', name: 'Đủ', phone: '0912 345 678' },
      ]),
    );

    const rows = (await screen.findAllByRole('row')).map((row) => row.textContent ?? '');
    expect(rows[1]).toContain(
      words.import.refusedPhone.replace('{{field}}', words.lists.columns.phone),
    );
    expect(rows[2]).toContain(words.import.willAdd);
  });

  it('shows each product row’s stocked cell as it reads, an empty cell as Yes, and names the column of a word that is neither', async () => {
    const { api } = openApp('/products/import');
    await chooseAndRead(
      await listFile('products', [
        { code: 'SP-1', name: 'Để trống', unit: 'bao', price: '5000' },
        { code: 'SP-2', name: 'Không quản lý', unit: 'chuyến', price: '5000', stocked: 'Không' },
        { code: 'SP-3', name: 'Lạ', unit: 'bao', price: '5000', stocked: 'có thể' },
      ]),
    );

    const rows = (await screen.findAllByRole('row')).map((row) =>
      [...row.querySelectorAll('td')].map((cell) => cell.textContent),
    );
    expect(rows[1]?.slice(2, 7)).toEqual(['SP-1', 'Để trống', 'bao', '5000', words.lists.yes]);
    expect(rows[2]?.[6]).toBe(words.lists.no);
    expect(rows[3]?.[6]).toBe('có thể');
    expect(rows[3]?.[0]).toContain(words.lists.refusedStocked.replace('{{typed}}', 'có thể'));
    await userEvent.click(
      screen.getByRole('button', { name: words.lists.products.add.replace('{{count}}', '2') }),
    );
    await screen.findByText(words.lists.products.doneAdded.replace('{{count}}', '2'));
    expect(vi.mocked(api.importProducts).mock.calls[0]?.[0].map((row) => row.stocked)).toEqual([
      true,
      false,
    ]);
  });

  it('stock-steps#3: a company that keeps no stock gets a template and a preview with no stock column, and a file that holds it is still read', async () => {
    saved.length = 0;
    const { api } = openApp('/products/import', { stock: 'off', language: 'en' });
    const en_ = DICTIONARIES.en;
    await userEvent.click(await screen.findByRole('button', { name: en_.import.template }));
    await waitFor(() => expect(saved).toHaveLength(1));
    const table = await readFirstSheet(saved[0].blob);
    expect(table[0]).not.toContain(headingOf('stocked', 'en'));
    expect(table[0]).toContain(headingOf('unit', 'en'));
    expect(table[0]?.slice(0, 5)).toEqual(
      (['code', 'name', 'unit', 'price', 'note'] as const).map((key) => headingOf(key, 'en')),
    );

    await chooseAndRead(
      await listFile('products', [
        { code: 'SP-1', name: 'Để trống', unit: 'bao', price: '5000' },
        { code: 'SP-2', name: 'Không quản lý', unit: 'chuyến', price: '5000', stocked: 'Không' },
      ]),
    );
    const heads = (await screen.findAllByRole('columnheader')).map((cell) => cell.textContent);
    expect(heads).not.toContain(headingOf('stocked', 'en'));
    expect(heads).toContain(headingOf('price', 'en'));
    await userEvent.click(
      screen.getByRole('button', { name: en_.lists.products.add.replace('{{count}}', '2') }),
    );
    await screen.findByText(en_.lists.products.doneAdded.replace('{{count}}', '2'));
    expect(vi.mocked(api.importProducts).mock.calls[0]?.[0].map((row) => row.stocked)).toEqual([
      true,
      false,
    ]);
  });

  it('shows the same page in Vietnamese', async () => {
    openApp('/products/import', { language: 'vi' });
    await userEvent.upload(await waitFor(field2), await demoImportFile('vi', 'products'));
    await userEvent.click(screen.getByRole('button', { name: wordsVi.import.read }));

    expect(
      await screen.findByRole('heading', { level: 2, name: wordsVi.import.previewTitle }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: wordsVi.lists.products.add.replace('{{count}}', '3') }),
    ).toBeTruthy();
    expect(
      screen.getByText(wordsVi.lists.refusedPrice.replace('{{typed}}', 'thương lượng')),
    ).toBeTruthy();
  });
});

const field2 = field;

describe('the walk spec’s steps for the lists, replayed on the real router', () => {
  it('walk each list and language through the template, the file, the preview, the add and the file without the code column, by the whole labels the spec uses', async () => {
    const whole = (text: string) => new RegExp(`^${text.replace(/[(){}.*+?^$|[\]\\]/g, '\\$&')}$`);
    for (const language of ['vi', 'en'] as const) {
      const words = DICTIONARIES[language];
      for (const [kind, count] of [
        ['customers', '3'],
        ['products', '3'],
      ] as const) {
        const first = openApp(`/${kind}/import`, { language });
        const picked = await demoImportFile(language, kind);
        await userEvent.upload(await waitFor(field), picked);
        expect(await screen.findByText(picked.name)).toBeTruthy();
        await userEvent.click(screen.getByRole('button', { name: whole(words.import.read) }));
        await screen.findByRole('heading', { level: 2, name: words.import.previewTitle });
        expect(screen.getAllByText(whole(words.import.willAdd))).toHaveLength(3);
        await userEvent.click(
          screen.getByRole('button', {
            name: whole(words.lists[kind].add.replace('{{count}}', count)),
          }),
        );
        await screen.findByRole('heading', { level: 2, name: words.lists[kind].doneTitle });
        first.unmount();
      }

      const second = openApp('/customers/import', { language });
      const lacking = await demoImportFile(language, 'customers-no-code');
      await userEvent.upload(await waitFor(field), lacking);
      await userEvent.click(screen.getByRole('button', { name: whole(words.import.read) }));
      expect((await screen.findByRole('alert')).textContent).toBe(
        words.lists.noColumn.replaceAll('{{name}}', words.lists.columns.code),
      );
      second.unmount();
    }
  });
});
