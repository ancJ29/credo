import type { Table } from './importSheet';

/** The two libraries are loaded here, on the import page and nowhere else, so the bundle every
 * other page loads holds neither. Both are the browser entries. */

/** A `.csv` file that is not UTF-8, which is never guessed: a guess garbles Vietnamese in silence. */
export class NotUtf8Error extends Error {}

/** The rows of a CSV text (RFC 4180): quoted cells, a doubled quote, a comma or a line break inside
 * quotes, CRLF or LF. The delimiter is `;` when the first row has more of them than commas outside
 * quotes, as some Excel exports write. A byte-order mark is dropped, and so are the empty rows at
 * the end, as the `.xlsx` reader drops them. An empty cell is null, as there. */
export function readCsv(text: string): Table {
  const source = text.replace(/^\uFEFF/, '');
  const counts = { ',': 0, ';': 0 };
  let quoted = false;
  for (const char of source) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && char === '\n') break;
    else if (!quoted && (char === ',' || char === ';')) counts[char] += 1;
  }
  const delimiter = counts[';'] > counts[','] ? ';' : ',';

  const rows: Table = [];
  let row: string[] = [];
  let cell = '';
  quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    rows.push(row.map((one) => (one === '' ? null : one)));
    row = [];
  };
  for (let at = 0; at < source.length; at += 1) {
    const char = source[at];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) endCell();
    else if (char === '\n') endRow();
    else if (char !== '\r') cell += char;
  }
  if (cell !== '' || row.length > 0) endRow();
  while (rows.length > 0 && rows[rows.length - 1].every((one) => one === null)) rows.pop();
  return rows;
}

/** A file is a CSV by its name or its type. */
const isCsv = (file: Blob) =>
  file.type === 'text/csv' || ('name' in file && /\.csv$/i.test(String(file.name)));

/** The first sheet of an `.xlsx` file, or the rows of a `.csv` file, as rows of cells; rejects when
 * it is neither, or when a `.csv` is not UTF-8 (a {@link NotUtf8Error}). */
export async function readFirstSheet(file: Blob): Promise<Table> {
  if (isCsv(file)) {
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
        await file.arrayBuffer(),
      );
    } catch {
      throw new NotUtf8Error();
    }
    return readCsv(text);
  }
  const { readSheet } = await import('read-excel-file/browser');
  return (await readSheet(file)) as Table;
}

/** An `.xlsx` file of these sheets, every cell Text (`@`, the format write-excel-file's documentation
 * gives to stop Excel reading a text as a number or a date), the first row of each in bold. A
 * column's format cannot be set, only a cell's, so the cells a person fills in later are General. */
export async function writeWorkbook(sheets: { name: string; rows: string[][] }[]): Promise<Blob> {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  return await writeExcelFile(
    sheets.map(({ name, rows }) => ({
      sheet: name,
      data: rows.map((row, at) =>
        row.map((value) => ({
          value,
          type: String,
          format: '@',
          ...(at === 0 ? { fontWeight: 'bold' as const } : {}),
        })),
      ),
      columns: rows[0].map(() => ({ width: 28 })),
    })),
  ).toBlob();
}
