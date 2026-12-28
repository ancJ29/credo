import type { ReactNode } from 'react';
import { Box, Group, Stack, Text } from '@mantine/core';
import { PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { ActionButton } from '../atoms/ActionButton';
import { PersonName } from '../atoms/PersonName';
import { DataTable } from '../molecules/DataTable';
import classes from './RecordLines.module.css';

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
  /** The phone's list stands under a tab's line and is read as a delivery note's goods are (`LineRows`): inside the page's
   * edges, a line between rows alone, the amounts bold. */
  underLine?: boolean;
  /** The names bold: an order's goods, read on a phone or being edited. */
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
          } = line;
          // Under the name: a note where no price column holds it, then the picks and what comes after them.
          const under = (!prices && note) || line.picks || after;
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
              {line.picks && (
                <Picks inherit texts={line.picks} act={open?.beside ? open : undefined} />
              )}
              {after && (
                <Text size="xs" c="var(--credo-warning-text)" style={lined(after)}>
                  {after}
                </Text>
              )}
            </>
          ) : (
            named
          );
          return {
            key,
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
              unitUnder ? `${quantity} ${unit}`.trim() : quantity,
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
    <ul
      className={classes.list}
      data-under={underLine || undefined}
      style={{ listStyle: 'none', padding: 0, marginBlock: 0 }}
    >
      {lines.map(({ key, name, to, each, sum, note, after, act, picks, open }) => (
        <li key={key} className={classes.row}>
          <div className={classes.name}>
            <Text {...(strong ? TYPE.bodyStrong : {})}>
              <PersonName quiet name={name} to={to} />
            </Text>
            <Text {...TYPE.caption}>{each}</Text>
            {note && (
              <Text size="sm" c="var(--credo-warning-text)" style={lined(note)}>
                {note}
              </Text>
            )}
            {picks && <Picks texts={picks} act={open?.beside ? open : undefined} />}
            {after && (
              <Text size="sm" c="var(--credo-warning-text)" style={lined(after)}>
                {after}
              </Text>
            )}
          </div>
          <div className={classes.end}>
            {prices && (
              <Text {...(underLine ? TYPE.bodyStrong : {})} className={classes.sum}>
                {sum}
              </Text>
            )}
            {atEnd(open) && <Act act={atEnd(open)!} />}
            {act && <Act act={act} />}
          </div>
        </li>
      ))}
      {more && <li className={classes.row}>{more}</li>}
      {totalShown && (
        <li className={classes.row}>
          <Text {...TYPE.bodyStrong}>{total.label}</Text>
          <Text {...TYPE.bodyStrong} className={classes.sum}>
            {total.amount}
          </Text>
        </li>
      )}
    </ul>
  );
}

/** A line’s act: a plain quiet button named by `label`, drawn with its `words`. */
function Act({ act }: { act: LineAct }) {
  return (
    <span className={classes.act}>
      <ActionButton meaning="quiet" label={act.label} disabled={act.disabled} onClick={act.onPress}>
        {act.words}
      </ActionButton>
    </span>
  );
}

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

/** A line's picks as texts, one a line, with the act that stands beside the last of them. */
function Picks({ texts, act, inherit }: { texts: string[]; act?: LineAct; inherit?: boolean }) {
  return texts.map((text, at) => {
    const said = (
      <Text key={text} inherit={inherit} className={classes.pickLine}>
        {text}
      </Text>
    );
    return act && at === texts.length - 1 ? (
      <Group key={text} gap="sm" wrap="wrap">
        {said}
        <Act act={act} />
      </Group>
    ) : (
      said
    );
  });
}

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
  /** The phone’s grey line under the name: the quantity, its unit and its price. */
  each: string;
  /** The phone’s amount at the row’s end, with its unit. */
  sum: string;
  /** A line in the warning tone: under the price from 768, under the grey line on a phone (a price that moved). */
  note?: string;
  /** A line in the warning tone under the name and its picks, at every width (“Đã giao …”, “Còn lại: …”). */
  after?: string | undefined;
  /** A plain quiet button: the table’s last column from 768, under the amount at the row’s end on a phone. */
  act?: LineAct;
  /** How the quantity is made up, one text a line under the name (`picksShown`). */
  picks?: string[] | undefined;
  /** The press on those texts (“Sửa”, “Chọn”). */
  open?: LineAct | undefined;
};
