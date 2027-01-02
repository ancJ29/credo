import type { PicksTable as Table } from '@credo/shared';
import type { ReactNode } from 'react';
import { Box, Group, Stack, Text } from '@mantine/core';
import { PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { ActionButton } from '../atoms/ActionButton';
import { LineRows } from '../atoms/LineRows';
import { PersonName } from '../atoms/PersonName';
import { PickLines } from '../atoms/PickLines';
import { PicksTable } from '../molecules/PicksTable';
import { DataTable } from '../molecules/DataTable';

/** See its gallery entry. */
export function RecordLines({
  headings,
  lines,
  total,
  rows,
  prices = true,
  totalShown = true,
  unitUnder = false,
  underLine = false,
  strong = false,
  more,
}: {
  headings: Headings;
  lines: RecordLine[];
  total: Total;
  rows?: boolean;
  prices?: boolean;
  totalShown?: boolean;
  unitUnder?: boolean;
  /** The phone's list stands under a tab's line, so its first row draws none of its own (`LineRows`). */
  underLine?: boolean;
  /** The table's names bold: an order's goods, read or being edited; the phone's list has them bold always. */
  strong?: boolean;
  /** The press that draws the next lines of a long record, under the rows and over the total. */
  more?: ReactNode;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const acting = lines.some((line) => line.act || atEnd(line.open));
  if (!phone && !rows) {
    const table = (
      <DataTable
        columns={[
          { heading: headings.product },
          // the short heads and figures stay on one line: the product's name is what wraps
          ...(unitUnder ? [] : [{ heading: headings.unit, oneLine: true }]),
          ...(prices ? [{ heading: headings.price, number: true, oneLine: true }] : []),
          { heading: headings.quantity, number: true, oneLine: true },
          ...(prices ? [{ heading: headings.amount, number: true, oneLine: true }] : []),
          ...(acting ? [{ heading: '' }] : []),
        ]}
        rows={lines.map((line) => {
          const {
            key,
            name: words,
            to,
            unit,
            price,
            quantity,
            amount,
            note,
            after,
            act,
            open,
            short,
          } = line;
          // A table of picks takes a row of its own under the line's; texts stand under the name.
          const table = line.picks && 'columns' in line.picks ? line.picks : undefined;
          const texts = line.picks && !('columns' in line.picks) ? line.picks : undefined;
          // Under the name: a note where no price column holds it, then the picks and what comes after them.
          const under = (!prices && note) || texts || (after && !table);
          const later = after && (
            <Text size="xs" c="var(--credo-warning-text)" style={lined(after)}>
              {after}
            </Text>
          );
          const plain = <PersonName quiet name={words} to={to} />;
          const named = strong ? (
            <Text span inherit {...TYPE.bodyStrong}>
              {plain}
            </Text>
          ) : (
            plain
          );
          const name = under ? (
            <>
              {named}
              {!prices && note && (
                <Text size="xs" c="var(--credo-warning-text)" style={lined(note)}>
                  {note}
                </Text>
              )}
              {texts && <PickLines inherit texts={texts} act={beside(open)} />}
              {!table && later}
            </>
          ) : (
            named
          );
          return {
            key,
            under: table && (
              <>
                <PicksTable table={table} />
                {later}
              </>
            ),
            cells: [
              ...(unitUnder ? [name] : [name, unit]),
              ...(prices
                ? [
                    note ? (
                      <>
                        {price}
                        <Text size="xs" c="var(--credo-warning-text)" style={lined(note)}>
                          {note}
                        </Text>
                      </>
                    ) : (
                      price
                    ),
                  ]
                : []),
              // with no unit column the unit goes with its figure
              amber(unitUnder ? `${quantity} ${unit}`.trim() : quantity, short),
              ...(prices ? [amount] : []),
              // always at the end, so “Xóa” stands in one column whether or not a row has “Sửa”
              ...(acting
                ? [
                    <Group gap="xs" wrap="nowrap" justify="flex-end">
                      {atEnd(open) && <Act act={atEnd(open)!} />}
                      {act && <Act act={act} />}
                    </Group>,
                  ]
                : []),
            ],
          };
        })}
        total={
          totalShown
            ? [
                // the columns before the total's label: the name, the unit's own, and the price's
                ...(unitUnder ? [] : ['']),
                ...(prices ? ['', '', total.label] : [total.label]),
                total.amount,
                ...(acting ? [''] : []),
              ]
            : undefined
        }
        least={unitUnder ? 0 : undefined}
      />
    );
    return more ? (
      <Stack gap="xs" align="flex-start">
        <Box w="100%">{table}</Box>
        {more}
      </Stack>
    ) : (
      table
    );
  }
  return (
    <LineRows
      underLine={underLine}
      more={more}
      total={totalShown ? { name: total.label, figure: total.amount } : undefined}
      rows={lines.map(({ key, name, to, each, sum, note, after, act, picks, open, short }) => {
        const last = atEnd(open);
        // No price and nothing to press: the quantity is what the row is read for, so it stands at the row's end.
        const counted = !last && !act && !(prices && sum);
        return {
          key,
          name: <PersonName quiet name={name} to={to} />,
          line: counted ? undefined : each,
          figure: counted ? each : prices ? sum : undefined,
          short,
          note,
          picks:
            picks &&
            ('columns' in picks ? (
              <PicksTable table={picks} />
            ) : (
              <PickLines texts={picks} act={beside(open)} />
            )),
          after,
          end: (last || act) && (
            <>
              {last && <Act act={last} />}
              {act && <Act act={act} />}
            </>
          ),
        };
      })}
    />
  );
}

/** A line’s act: a plain quiet button named by `label`, drawn with its `words`. */
function Act({ act }: { act: LineAct }) {
  return (
    <ActionButton meaning="quiet" label={act.label} disabled={act.disabled} onClick={act.onPress}>
      {act.words}
    </ActionButton>
  );
}

/** A quantity short of what was ordered, in the warning tone. */
const amber = (words: string, short: boolean | undefined) =>
  short ? (
    <Text span inherit c="var(--credo-warning-text)">
      {words}
    </Text>
  ) : (
    words
  );

/** A note of more than one line keeps its lines; one of a single line is drawn as ever. */
const lined = (note: string) =>
  note.includes('\n') ? ({ whiteSpace: 'pre-line' } as const) : undefined;

/** A line’s act: the words it shows, the name it is pressed by and what a press does. */
export type LineAct = {
  words: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Stands beside the line's last pick text (“Chưa chọn …”), at every width, not at the row's end. */
  beside?: boolean;
};

/** What stands beside the picks' last text: the line's act, where it is drawn there. */
const beside = (open: LineAct | undefined) => (open?.beside ? <Act act={open} /> : undefined);

/** The line's act at the row's end: none where it stands beside the picks. */
const atEnd = (open: LineAct | undefined) => (open?.beside ? undefined : open);

/** The table’s five headings. */
export type Headings = {
  product: string;
  unit: string;
  price: string;
  quantity: string;
  amount: string;
};

/** The total’s label and its amount. */
export type Total = { label: string; amount: string };

/** One line of a record’s goods: its cells as a table draws them, and the two phone texts (the grey line under the name, the amount at the row’s end). */
export type RecordLine = {
  key: string;
  name: string;
  /** The page the name opens, where whoever reads may open it: the name is its quiet link. */
  to?: string | undefined;
  unit: string;
  price: string;
  quantity: string;
  amount: string;
  /** The phone’s grey line under the name: the quantity, its unit and its price. A row with no `sum` shown and no act
   * says it at its end instead, so it is then the quantity and its unit alone. */
  each: string;
  /** The phone’s amount at the row’s end, with its unit. */
  sum: string;
  /** A line in the warning tone: under the price from 768, under the grey line on a phone (a price that moved). */
  note?: string;
  /** A line in the warning tone under the name and its picks, at every width (“Đã giao …”, “Còn lại: …”). */
  after?: string | undefined;
  /** The quantity is short of what was ordered: said in the warning tone. */
  short?: boolean | undefined;
  /** A plain quiet button: the table’s last column from 768, under the amount at the row’s end on a phone. */
  act?: LineAct;
  /** How the quantity is made up: a table (`picksTable`) under the line, or one text a line under the name (`picksShown`). */
  picks?: readonly string[] | Table | undefined;
  /** The press on those texts (“Sửa”, “Chọn”). */
  open?: LineAct | undefined;
};
