import type { CustomField, Language } from '@credo/shared';
import { Text } from '@mantine/core';
import type { TFunction } from 'i18next';
import { ValueBadge } from '../components/atoms/ValueBadge';
import { TONES } from '../design-system/tokens';
import type { ListColumn } from '../listColumns';
import { type ColumnKey, type ListKind, type Shown } from '../listSheet';
import { ownValueShown } from '../ownValue';
import { ownColumnWidth, OWN_LEAST } from './ownFields';

/** The key of a company's own field as a column of a customers' or products' table: the key the widths a device kept are under. */
export const ownKindKey = (field: Pick<CustomField, 'key'>) => `own:${field.key}`;

/** What a column needs once more than the default is shown (`sizedColumns`), in px: a text of any length may be cut but never under 140; a phone, a unit, a price and a yes or no stand whole on one line. */
const FIT = {
  text: 140,
  list: 180,
  phone: 115,
  unit: 115,
  price: 130,
  stocked: 140,
  figure: 150,
} as const;

/** The columns each kind's table holds beside the name, in order: the fixed ones the kind has, each with its start width as the table has always drawn it (none: it takes what the table leaves), whether it is drawn while nobody chose, and what it needs. A kind added to `LISTS` without an entry is a type error. */
const FIXED: Record<
  ListKind,
  {
    id: ColumnKey;
    byDefault: boolean;
    width?: number;
    number?: boolean;
    oneLine?: boolean;
    fit: number;
    whole: boolean;
    /** What the search reads in the column beside what it reads in every list of the kind: only a column it does not read already. */
    searched?: boolean;
  }[]
> = {
  customers: [
    { id: 'phone', byDefault: true, width: 115, oneLine: true, fit: FIT.phone, whole: true },
    { id: 'address', byDefault: true, fit: FIT.text, whole: false },
    { id: 'note', byDefault: false, fit: FIT.text, whole: false, searched: true },
  ],
  products: [
    { id: 'unit', byDefault: true, width: 115, oneLine: true, fit: FIT.unit, whole: true },
    {
      id: 'price',
      byDefault: true,
      number: true,
      oneLine: true,
      fit: FIT.price,
      whole: true,
    },
    { id: 'stocked', byDefault: true, oneLine: true, fit: FIT.stocked, whole: true },
    { id: 'note', byDefault: false, fit: FIT.text, whole: false, searched: true },
  ],
};

/** The figures of a kind's records, the columns that follow its tick of the stock: where each stands on a row and the words of its heading (the product page's own). A kind with none has an empty row. */
const FIGURES: Record<
  ListKind,
  readonly { id: 'hand' | 'held'; word: 'lists.stock.hand' | 'lists.stock.held' }[]
> = {
  customers: [],
  products: [
    { id: 'hand', word: 'lists.stock.hand' },
    { id: 'held', word: 'lists.stock.held' },
  ],
};

/** A customers' or products' table's every column a person may be offered, declared once as data: the kind's own facts (in their order), then each of the company's own fields (those it marks "shown in the list" are on while nobody chose). The table's headings, its cells, the ticks of the choice and the words the search reads are all read from this; with no choice kept it draws what the table always drew. */
export function kindTable({
  kind,
  fields,
  language,
  t,
  stock = false,
  prices = true,
  pricesRequired = true,
  stockKept = true,
}: {
  kind: ListKind;
  /** Every own field the company holds for the kind. */
  fields: readonly CustomField[];
  language: Language;
  t: TFunction;
  /** Offer the two figures of a product as columns, off while nobody chose, after the tick of the stock (the products' list on a computer). The rows then carry them (`Shown.figures`); without it the table is what it was. */
  stock?: boolean;
  /** Draw the price column: off for a person who does not see prices, and where no product holds a price. */
  prices?: boolean;
  /** Whether the company requires a price: a product with none says so in the column. */
  pricesRequired?: boolean;
  /** Draw the tick of the stock: off where the company manages no inventory, which also draws no figures. */
  stockKept?: boolean;
}) {
  const groups = [
    { key: 'basic', label: t('person.basic') },
    { key: 'own', label: t('person.ownFields') },
  ];
  const inList = fields.filter(({ inList: shown }) => shown).length;
  const own = ownColumnWidth(Math.max(1, inList));
  const fixed = FIXED[kind]
    .filter(({ id }) => (prices || id !== 'price') && (stockKept || id !== 'stocked'))
    .map(({ id, byDefault, width, number, oneLine, fit, whole, searched }): ListColumn<Shown> => ({
      key: id,
      label: t(`lists.columns.${id}`),
      group: 'basic',
      byDefault,
      width,
      number,
      oneLine,
      fit,
      whole,
      // A fixed fact the search reads already (the phone, the address, the unit) adds nothing here.
      words: (row) => (searched ? [row[id]!] : []),
      // An empty fact says "—", in every column.
      cell: (row) =>
        row[id] || (id === 'price' && pricesRequired ? t('lists.products.noPrice') : '—'),
    }));
  // The figures stand after the tick of the stock, "—" where the product keeps none and nothing where they are not known yet.
  const figures = (stock && stockKept ? FIGURES[kind] : []).map(
    ({ id, word }): ListColumn<Shown> => ({
      key: id,
      label: t(word),
      group: 'basic',
      byDefault: false,
      number: true,
      oneLine: true,
      width: FIT.figure,
      fit: FIT.figure,
      whole: true,
      words: () => [],
      // Below zero it stands in the danger tone, its minus kept: the colour is never the only sign.
      cell: (row) => {
        const figure = row.figures?.[id] ?? '';
        return row.below?.[id] ? (
          <Text span c={TONES.danger}>
            {figure}
          </Text>
        ) : (
          figure
        );
      },
    }),
  );
  const beforeNote = fixed.findIndex(({ key }) => key === 'note');
  const columns: ListColumn<Shown>[] = [
    ...(figures.length > 0
      ? [...fixed.slice(0, beforeNote), ...figures, ...fixed.slice(beforeNote)]
      : fixed),
    ...fields.map((field): ListColumn<Shown> => ({
      key: ownKindKey(field),
      label: field.label[language],
      group: 'own',
      byDefault: field.inList,
      // The company's own columns give way: the room the fixed ones leave at 1200, shared, never under 80. A list of
      // choices or words starts wide enough to be read whole where the table has the room.
      width: field.kind === 'choices' || field.kind === 'words' ? Math.max(own, FIT.list) : own,
      // Shown with more beside them: a day whole, a text never under 140, a number or a choice never under its start width.
      fit:
        field.kind === 'date'
          ? 110
          : field.kind === 'choices' || field.kind === 'words'
            ? FIT.list
            : field.kind === 'text'
              ? FIT.text
              : own,
      whole: field.kind === 'date',
      least: OWN_LEAST,
      give: true,
      words: (row) => [ownValueShown(field, row.own[field.key], language)],
      cell: (row) => {
        const shown = ownValueShown(field, row.own[field.key], language);
        return field.kind === 'choice' && shown ? <ValueBadge value={shown} /> : shown || '—';
      },
    })),
  ];
  return { columns, groups };
}
