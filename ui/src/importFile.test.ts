import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotUtf8Error, readCsv, readFirstSheet, writeWorkbook } from './importFile';

const written = vi.hoisted(() => ({ calls: [] as unknown[][] }));
const sheet = vi.hoisted(() => ({ read: [] as unknown[] }));
vi.mock('read-excel-file/browser', () => ({
  readSheet: (file: unknown) => {
    sheet.read.push(file);
    return Promise.resolve([['from', 'xlsx']]);
  },
}));
vi.mock('write-excel-file/browser', () => ({
  default: (...args: unknown[]) => {
    written.calls.push(args);
    return { toBlob: () => Promise.resolve(new Blob(['x'])) };
  },
}));

beforeEach(() => {
  written.calls.length = 0;
});

describe('the template’s file', () => {
  it('writes every cell as Text, which write-excel-file’s own documentation names as the way to stop Excel reading a text as a number or a date, the first row bold and each column 28 wide', async () => {
    await writeWorkbook([
      {
        name: 'Staff',
        rows: [
          ['Phone', 'Started'],
          ['0909123456', '2026-10-01'],
        ],
      },
    ]);

    expect(written.calls).toEqual([
      [
        [
          {
            sheet: 'Staff',
            data: [
              [
                { value: 'Phone', type: String, format: '@', fontWeight: 'bold' },
                { value: 'Started', type: String, format: '@', fontWeight: 'bold' },
              ],
              [
                { value: '0909123456', type: String, format: '@' },
                { value: '2026-10-01', type: String, format: '@' },
              ],
            ],
            columns: [{ width: 28 }, { width: 28 }],
          },
        ],
      ],
    ]);
  });
});

describe('the CSV reader', () => {
  it('reads a plain file as rows of cells, an empty cell as null', () => {
    expect(readCsv('Name,Phone\nAn,0909\nBinh,')).toEqual([
      ['Name', 'Phone'],
      ['An', '0909'],
      ['Binh', null],
    ]);
  });

  it('reads quoted cells, a doubled quote, and a comma or a line break inside quotes', () => {
    expect(readCsv('a,b\n"x, y","say ""hi"""\n"line\nbreak",z')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['line\nbreak', 'z'],
    ]);
  });

  it('reads CRLF as it reads LF', () => {
    expect(readCsv('a,b\r\nc,d\r\n')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('drops a byte-order mark', () => {
    expect(readCsv('\uFEFFName,Phone\nAn,1')[0]).toEqual(['Name', 'Phone']);
  });

  it('reads with ; when the header row has more of them than commas outside quotes', () => {
    expect(readCsv('Name;Phone\n"An, B";1')).toEqual([
      ['Name', 'Phone'],
      ['An, B', '1'],
    ]);
    expect(readCsv('"a;b;c",d,e\nx,y,z')[0]).toEqual(['a;b;c', 'd', 'e']);
    expect(readCsv('"first\nline;x";y;z\n1;2;3')[0]).toEqual(['first\nline;x', 'y', 'z']);
  });

  it('drops the empty rows at the end and nothing else', () => {
    expect(readCsv('a,b\n\nc,d\n,\n\n')).toEqual([['a', 'b'], [null], ['c', 'd']]);
    expect(readCsv('')).toEqual([]);
  });
});

describe('the file reader', () => {
  const bytes = (...codes: number[]) => new Uint8Array(codes);

  it('reads a file named .csv, or typed text/csv, as a CSV', async () => {
    expect(await readFirstSheet(new File(['a,b\n1,2'], 'list.CSV'))).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(await readFirstSheet(new Blob(['a'], { type: 'text/csv' }))).toEqual([['a']]);
  });

  it('refuses a CSV that is not UTF-8, saying so', async () => {
    await expect(
      readFirstSheet(new File([bytes(0x4e, 0x67, 0xf5, 0x2c, 0x31)], 'old.csv')),
    ).rejects.toBeInstanceOf(NotUtf8Error);
  });

  it('still reads anything else as an .xlsx', async () => {
    const file = new File(['x'], 'staff.xlsx');
    expect(await readFirstSheet(file)).toEqual([['from', 'xlsx']]);
    expect(sheet.read).toEqual([file]);
    expect(await readFirstSheet(new Blob(['x']))).toEqual([['from', 'xlsx']]);
  });
});
