import {
  EVERY_SIGN_IN_METHOD,
  type Language,
  SETTINGS_FILE_VERSION,
  settingsFileOf,
  staffPartsOf,
} from '@credo/shared';
import {
  DEMO_CONFIG,
  DEMO_CUSTOMER_IMPORT_ROWS,
  DEMO_IMPORT_ROWS,
  DEMO_PRODUCT_IMPORT_ROWS,
  DEMO_STAFF_SETUP,
  DEMO_STAFF_SWITCHES,
  DEMO_WALK_PROOF,
} from '@credo/shared/demo';
import { PALETTES } from './design-system/palettes';
import { readFirstSheet, writeWorkbook } from './importFile';
import { columnsOf, headingOf } from './importSheet';
import {
  type Cells,
  type ColumnKey,
  headingOf as listHeadingOf,
  type ListKind,
  LISTS,
  readList,
} from './listSheet';

/** An `.xlsx` file's media type. */
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** The files the demo company's root chooses: the staff file (`import`, or `import-no-name`
 * without the name column), the customers' (`customers`, or `customers-no-code` without the code
 * column) and the products'; `photo` is the picture a driver's camera gives, a drawn PNG; `settings` is
 * another client's settings file (`hoa-sen`, which changes the demo company's name, colour and
 * description) and `settings-wrong` a settings file with four problems. */
export type DemoFile =
  | 'import'
  | 'import-no-name'
  | 'customers'
  | 'customers-no-code'
  | 'products'
  | 'photo'
  | 'settings'
  | 'settings-wrong';

/** The brick palette's colour (its shade 7), the demo client's brand. */
const BRICK = PALETTES.filter((palette) => palette.name === 'brick').map(
  (palette) => palette.shades[7],
)[0];

/** The code of the client the demo's settings file comes from. */
export const DEMO_SETTINGS_COMPANY = 'hoa-sen';

/** The demo company's staff parts, the base of Hoa Sen's. */
const DEMO_STAFF_PARTS = staffPartsOf(DEMO_STAFF_SETUP);

/** The demo's two settings files, as text: another client's, whole (its name, colour and description, the passkey on and Staff not shown, a position "Thủ kho" added and the warehouse department allowed to see customers, the four pictures none, the rest as the demo company has it), and one written by hand with a colour that is no code, a language that is neither vi nor en, a key that is no setting, every sign-in method off, a department named twice and a logo that is an outside address. */
const settingsText = (which: 'settings' | 'settings-wrong') =>
  which === 'settings'
    ? settingsFileOf(
        {
          settings: {
            ...DEMO_CONFIG,
            name: 'Hoa Sen',
            colour: BRICK,
            description: 'Vật liệu xây dựng, giao tận công trình',
          },
          // The demo company is shown every section of Settings but the staff's: the four sections added since stay open.
          shown: {
            branding: true,
            languages: true,
            staff: false,
            customers: true,
            orders: true,
            deliveries: true,
            products: true,
            prices: true,
            stock: true,
            reconcile: true,
            flow: true,
          },
          signInMethods: EVERY_SIGN_IN_METHOD,
          staffSwitches: DEMO_STAFF_SWITCHES,
          ...DEMO_STAFF_PARTS,
          departments: DEMO_STAFF_PARTS.departments.map((unit) =>
            unit.name === 'Kho'
              ? { ...unit, permissions: { ...unit.permissions, 'customers.canView': true } }
              : unit,
          ),
          positions: [...DEMO_STAFF_PARTS.positions, { name: 'Thủ kho', permissions: {} }],
          // Hoa Sen stores none on the stack, and its icons are drawn: the four lines are null.
          pictures: { logo: null, 'logo-on-colour': null, 'tab-icon': null, 'app-icon': null },
        },
        DEMO_SETTINGS_COMPANY,
      )
    : `${JSON.stringify(
        {
          format: 'credo-settings',
          version: SETTINGS_FILE_VERSION,
          company: DEMO_SETTINGS_COMPANY,
          settings: {
            ...DEMO_CONFIG,
            colour: DEMO_CONFIG.colour.slice(0, -1),
            languages: ['vi', 'fr'],
            logo: 'logo.png',
          },
          signInMethods: { code: false, email: false, qr: false, passkey: false },
          departments: [
            { name: 'Kho', permissions: {} },
            { name: 'Kho', permissions: {} },
          ],
          pictures: { logo: 'https://example.com/logo.png' },
        },
        null,
        2,
      )}\n`;

/** A demo file as an Excel file in a language: its headings and the data set's rows. It is what the
 * walks page and the walk spec both put in the file picker. */
export async function demoImportFile(language: Language, which: DemoFile) {
  let rows: string[][];
  if (which === 'settings' || which === 'settings-wrong') {
    return new File(
      [settingsText(which)],
      `${which === 'settings' ? 'hoa-sen-settings' : which}.json`,
      {
        type: 'application/json',
      },
    );
  }
  if (which === 'photo') {
    const bytes = Uint8Array.from(atob(DEMO_WALK_PROOF.split(',')[1]), (c) => c.charCodeAt(0));
    return new File([bytes], 'photo.png', { type: 'image/png' });
  }
  if (which === 'import' || which === 'import-no-name') {
    const columns = columnsOf(DEMO_STAFF_SETUP).filter(
      (column) => which === 'import' || column.key !== 'name',
    );
    rows = [
      columns.map((column) => headingOf(column, language)),
      ...DEMO_IMPORT_ROWS.map((row) =>
        columns.map((column) => (row as Record<string, string | undefined>)[column.key] ?? ''),
      ),
    ];
  } else {
    const kind = which === 'products' ? 'products' : 'customers';
    return await listFile(
      kind,
      language,
      kind === 'products' ? DEMO_PRODUCT_IMPORT_ROWS : DEMO_CUSTOMER_IMPORT_ROWS,
      `${which}.xlsx`,
      which === 'customers-no-code' ? 'code' : undefined,
    );
  }
  const blob = await writeWorkbook([{ name: 'Staff', rows }]);
  return new File([blob], `${which}.xlsx`, { type: XLSX });
}

/** A list's Excel file in a language: its headings (without the column `drop` names, when one is) and
 * these rows by column. The demo files the presenter chooses are made with it. */
export async function listFile(
  kind: ListKind,
  language: Language,
  source: Cells[],
  name: string,
  drop?: ColumnKey,
) {
  const columns = LISTS[kind].columns.filter((key) => key !== drop);
  const rows = [
    columns.map((key) => listHeadingOf(key, language)),
    ...source.map((row) => columns.map((key) => row[key] ?? '')),
  ];
  const blob = await writeWorkbook([{ name: 'List', rows }]);
  return new File([blob], name, { type: XLSX });
}

/** What the import page would say of a list file, given the codes the list already holds: how many
 * rows hold, how many name a code already there, and how many are refused for any other reason. */
export async function readListFile(
  kind: ListKind,
  file: Blob,
  taken: ReadonlySet<string>,
  language: Language = 'vi',
) {
  const read = readList(kind, await readFirstSheet(file), taken, [], language);
  if (read.kind === 'failed') throw new Error(`the file is refused as a whole: ${read.reason}`);
  const held = read.rows.filter((row) => row.problems.length === 0).length;
  const already = read.rows.filter((row) =>
    row.problems.some((problem) => problem.kind === 'code-taken'),
  ).length;
  return { holds: held, taken: already, refused: read.rows.length - held - already };
}
