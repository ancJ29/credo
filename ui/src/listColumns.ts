import type { ReactElement } from 'react';

/** One fact of a record a list may draw as a column, declared once as data: the key it is kept by (a table's column id too, so a width kept for it follows), its words (the table's heading and its tick), the group its tick sits in, whether it is drawn while nobody chose, the width it starts at, the words the search reads in it and the cell a row draws. A list declares its columns and everything else (headings, cells, ticks, search words) is read from the declaration; this file knows no record. */
export type ListColumn<Row> = {
  key: string;
  label: string;
  group: string;
  byDefault: boolean;
  /** The width (px) the column starts at; none where the column takes what the table leaves it. */
  width?: number;
  /** The least (px) it may be drawn or resized to. */
  least?: number;
  /** The column holds numbers: its cells and heading stand at the right. */
  number?: boolean;
  /** The column gives way where the table is short of room, and cuts a long value (`DataTable`'s `give`). */
  give?: boolean;
  /** The column's cells stay on one line. */
  oneLine?: boolean;
  /** The width (px) the column needs once the person shows more than the default, and whether its value is of a fixed form (a day, an ID card, a phone) that is then never cut. */
  fit: number;
  whole?: boolean;
  words: (row: Row) => string[];
  cell: (row: Row) => string | ReactElement;
};

/** What a person chose: the columns whose tick differs from the list's own, by key; a key not named follows its default. */
export type Chosen = Record<string, boolean>;

/** What a tick is made of: a column without its cells. */
type Tickable = Pick<ListColumn<unknown>, 'key' | 'label' | 'group' | 'byDefault'>;

/** The columns drawn: those the person ticked, those they did not speak of that are on by default, and those a filter or a sort holds (`held`, by key) whatever the choice, so a narrowing set is never left without its column. A column not in `columns` (a right taken away) is never drawn, whatever the choice holds. */
export const drawnColumns = <Row>(
  columns: readonly ListColumn<Row>[],
  choice: Chosen,
  held: readonly string[],
) => columns.filter(({ key, byDefault }) => held.includes(key) || (choice[key] ?? byDefault));

/** The choice after a tick: the key's word kept, or dropped where it says what the default says, so only what differs is kept and a column the list makes default later follows. */
export function choiceAfter(
  choice: Chosen,
  { key, byDefault }: Pick<Tickable, 'key' | 'byDefault'>,
  ticked: boolean,
): Chosen {
  const { [key]: _was, ...rest } = choice;
  return ticked === byDefault ? rest : { ...rest, [key]: ticked };
}

/** Whether the choice differs from the default for any of the columns on offer: a word kept for a column no longer offered does nothing and does not count. */
export const choiceDiffers = (
  columns: readonly Pick<Tickable, 'key' | 'byDefault'>[],
  choice: Chosen,
) => columns.some(({ key, byDefault }) => (choice[key] ?? byDefault) !== byDefault);

/** The ticks a list offers, under the heads of their groups in the order the groups are given (a group with no column offered is left out), each column's tick set where it is drawn. */
export function ticksOf(
  columns: readonly Tickable[],
  groups: readonly { key: string; label: string }[],
  drawn: readonly Pick<ListColumn<unknown>, 'key'>[],
) {
  return groups.flatMap(({ key, label }) => {
    const items = columns
      .filter(({ group }) => group === key)
      .map((column) => ({
        key: column.key,
        label: column.label,
        ticked: drawn.some(({ key }) => key === column.key),
      }));
    return items.length > 0 ? [{ key, label, items }] : [];
  });
}

/** A column as a table draws it: the start width, the least a drag may take it to, whether it gives way and cuts a long value, whether its cells stay on one line, and `firm`: it is never drawn narrower than its start width until the person drags it. */
type Sized = {
  key: string;
  label: string;
  width?: number;
  least?: number;
  number?: boolean;
  give?: boolean;
  oneLine?: boolean;
  whole?: boolean;
  firm?: boolean;
};

/** The columns drawn, sized. With the default view (every column drawn is one the list draws by default) each is as declared: its start width, its least, the room the table gives. As soon as one beyond the default is drawn, no column goes under the width it needs and the table scrolls inside its frame: each starts at its `fit` and is firm, a value of a fixed form whole on one line and never cut, any other still cut with an ellipsis; a width the person dragged is theirs, down to the least it had. */
export function sizedColumns<Row>(drawn: readonly ListColumn<Row>[]): Sized[] {
  const more = drawn.some(({ byDefault }) => !byDefault);
  return drawn.map(({ key, label, width, least, number, give, oneLine, fit, whole }) =>
    more
      ? {
          key,
          label,
          width: fit,
          least,
          number,
          give: whole ? undefined : give,
          oneLine: whole ? true : oneLine,
          firm: true,
        }
      : { key, label, width, least, number, give, oneLine, whole },
  );
}
