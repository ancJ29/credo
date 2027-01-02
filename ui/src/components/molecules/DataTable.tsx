import { Table, Text, VisuallyHidden } from '@mantine/core';
import {
  Fragment,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { ONE_LINE, ORDER_ROWS, TYPE, WEIGHTS } from '../../design-system/tokens';
import { TableScroll } from '../atoms/TableScroll';
import classes from './DataTable.module.css';

// What an arrow key moves a column's edge by.
const STEP = 16;

/** See its gallery entry. */
export function DataTable({
  columns,
  rows,
  total,
  widths: kept,
  onWidths,
  stickyFirst,
  label,
  least: tableLeast,
}: {
  columns: Column[];
  rows: Row[];
  total?: ReactNode[];
  widths?: () => Record<string, number>;
  onWidths?: (widths: Record<string, number>) => void;
  /** The first column stays in sight while the table scrolls sideways: its ground is opaque, so what scrolls under it is hidden, and the row’s lit ground is kept. */
  stickyFirst?: boolean;
  label?: string;
  least?: number;
}) {
  const { t } = useTranslation();
  const ids = columns.map(({ id, heading }) => id ?? heading);
  // Every width kept, a hidden column's too: the next drag writes the others back with it, never away; a width for no column is never read.
  const [widths, setWidths] = useState(() => kept?.() ?? {});
  // The drag in hand: the column, where the pointer started and the width then; and the widths as the drag ends.
  const drag = useRef<{ id: string; x: number; from: number } | null>(null);
  const latest = useRef(widths);
  const [dragging, setDragging] = useState<string | null>(null);
  const set = (next: Record<string, number>, keep: boolean) => {
    latest.current = next;
    setWidths(next);
    if (keep) onWidths?.(next);
  };
  const least = (at: number) =>
    columns[at].least ?? leastWidth(columns[at].heading, columns[at].control !== undefined);
  const resize = (at: number, width: number, keep: boolean) =>
    set({ ...latest.current, [ids[at]]: Math.max(least(at), Math.round(width)) }, keep);
  const widthOf = (at: number, th: HTMLElement) =>
    latest.current[ids[at]] ?? (th.offsetWidth || least(at));
  const grip = (at: number) => {
    const name = columns[at].heading;
    return (
      <div
        role="separator"
        aria-orientation="vertical"
        tabIndex={0}
        aria-label={t('column.resize', { name })}
        aria-valuenow={widths[ids[at]]}
        aria-valuemin={least(at)}
        className={classes.grip}
        data-dragging={dragging === ids[at] ? '' : undefined}
        onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture?.(event.pointerId);
          const th = event.currentTarget.parentElement!;
          drag.current = { id: ids[at], x: event.clientX, from: widthOf(at, th) };
          setDragging(ids[at]);
        }}
        onPointerMove={(event: PointerEvent<HTMLDivElement>) => {
          if (drag.current?.id === ids[at])
            resize(at, drag.current.from + event.clientX - drag.current.x, false);
        }}
        onPointerUp={() => {
          if (drag.current?.id !== ids[at]) return;
          drag.current = null;
          setDragging(null);
          // a grip is drawn only where there is a place to keep the widths
          onWidths!(latest.current);
        }}
        onDoubleClick={() => {
          const { [ids[at]]: _gone, ...rest } = latest.current;
          set(rest, true);
        }}
        onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
          const th = event.currentTarget.parentElement!;
          if (event.key === 'ArrowRight') resize(at, widthOf(at, th) + STEP, true);
          else if (event.key === 'ArrowLeft') resize(at, widthOf(at, th) - STEP, true);
          else if (event.key === 'Home') {
            const { [ids[at]]: _gone, ...rest } = latest.current;
            set(rest, true);
          } else return;
          event.preventDefault();
        }}
      />
    );
  };
  const side = (index: number) => (columns[index].number ? 'right' : undefined);
  const line = (index: number) => lineOf(columns[index].oneLine);
  return (
    <TableScroll least={tableLeast}>
      <Table highlightOnHover aria-label={label}>
        <Table.Thead>
          <Table.Tr>
            {columns.map(({ heading, number, oneLine, control, width, give, silent, firm }, at) => (
              <Table.Th
                key={ids[at]}
                ta={number ? 'right' : undefined}
                className={stickyFirst && at === 0 ? classes.first : undefined}
                style={{
                  ...lineOf(oneLine),
                  ...(onWidths
                    ? {
                        position: stickyFirst && at === 0 ? 'sticky' : 'relative',
                        ...(widths[ids[at]] !== undefined
                          ? { width: widths[ids[at]], minWidth: widths[ids[at]] }
                          : width !== undefined
                            ? { width, minWidth: firm ? width : least(at) }
                            : {}),
                      }
                    : {}),
                }}
              >
                {silent ? (
                  <VisuallyHidden>{heading}</VisuallyHidden>
                ) : control ? (
                  <Heading words={heading} control={control} wrap={give} />
                ) : (
                  heading
                )}
                {onWidths && grip(at)}
              </Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map(({ key, cells, band, ground, under }) => (
            <Fragment key={key}>
              {band !== undefined && (
                <Table.Tr bg={ORDER_ROWS.head} data-band="">
                  <Table.Td colSpan={columns.length}>
                    <Text component="h3" size="sm" m={0} {...TYPE.bodyStrong} c="dimmed">
                      {band}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
              <Table.Tr
                {...(ground !== undefined ? { bg: ground } : {})}
                // no rule between a row and what stands under it
                {...(under ? { style: { borderBottom: 'none' } } : {})}
              >
                {cells.map((cell, index) => {
                  const { give, whole } = columns[index];
                  // Only a long text is cut: a drawn part (a badge) and a value of a fixed form stay whole, the column never narrower than they are.
                  const cut = give && !whole && typeof cell === 'string';
                  return (
                    <Table.Td
                      key={ids[index]}
                      ta={side(index)}
                      className={stickyFirst && index === 0 ? classes.first : undefined}
                      style={cut ? GIVING : give ? ONE_LINE : line(index)}
                      title={give && typeof cell === 'string' ? cell : undefined}
                    >
                      {give && typeof cell !== 'string' ? <div style={WHOLE}>{cell}</div> : cell}
                    </Table.Td>
                  );
                })}
              </Table.Tr>
              {under && (
                <Table.Tr {...(ground !== undefined ? { bg: ground } : {})} data-under-row="">
                  <Table.Td colSpan={columns.length} pt={0}>
                    {under}
                  </Table.Td>
                </Table.Tr>
              )}
            </Fragment>
          ))}
        </Table.Tbody>
        {total && (
          <Table.Tfoot>
            <Table.Tr fw={WEIGHTS.emphasis}>
              {total.map((cell, index) => (
                <Table.Td key={ids[index]} ta={side(index)} style={ONE_LINE}>
                  {cell}
                </Table.Td>
              ))}
            </Table.Tr>
          </Table.Tfoot>
        )}
      </Table>
    </TableScroll>
  );
}

/** A column: its heading, whether it holds a number, which the part sets at the right, whether its cells stay on one line, and the control that follows its heading (a column menu). */
export type Column = {
  heading: string;
  /** What the column's width and its cells are kept by, whatever language its heading is in; its heading where none is given. */
  id?: string;
  number?: boolean;
  oneLine?: boolean;
  control?: ReactNode;
  /** The width the column starts at, in px, where the table keeps widths: the same whatever the rows hold, so two views of one list line up. A width the person sets, or a reset, replaces or returns to it. */
  width?: number;
  /** The least the column may be drawn or resized to, in px, in place of the one its heading gives. */
  least?: number;
  /** The column gives way where the table is short of room: its heading may wrap (its control staying with the last word) and a text too long for it is cut with an ellipsis, its whole text on hover; a cell that is a drawn part (a badge) is never cut. */
  give?: boolean;
  /** The column's values are of a fixed form (a day, a phone): never cut, in a giving column too. */
  whole?: boolean;
  /** The heading is said to a reader alone, the column holding only a mark or an icon (a cross to take a line away): its place is the cell's own width. */
  silent?: boolean;
  /** The column is never drawn narrower than its start width until a person drags it (its least still bounds the drag), so a table of many such columns scrolls in its frame instead of squeezing them. */
  firm?: boolean;
};

/** A heading with a control: each part between “ · ” stays whole on one line, the separator ending the part before it, and the control follows the last word, so it never starts a line of its own. */
function Heading({ words, control, wrap }: { words: string; control: ReactNode; wrap?: boolean }) {
  if (wrap) {
    const at = words.lastIndexOf(' ') + 1;
    return (
      <>
        {words.slice(0, at)}
        <span style={ONE_LINE}>
          {words.slice(at)}
          <span style={{ marginInlineStart: 4 }}>{control}</span>
        </span>
      </>
    );
  }
  const parts = words.split(' · ');
  return (
    <>
      {parts.map((part, at) => (
        <Fragment key={part}>
          {at > 0 && ' '}
          <span style={ONE_LINE}>
            {at < parts.length - 1 ? `${part} ·` : part}
            {at === parts.length - 1 && <span style={{ marginInlineStart: 4 }}>{control}</span>}
          </span>
        </Fragment>
      ))}
    </>
  );
}

/** The style of a one-line column's cells: no wrapping, the table's scroll taking what the width cannot. */
const lineOf = (oneLine?: boolean) => (oneLine ? ONE_LINE : undefined);

/** The style of a giving column's cells: on one line, the width of the column, what does not fit cut with an ellipsis. */
const GIVING = {
  whiteSpace: 'nowrap' as const,
  maxWidth: 0,
  overflow: 'hidden' as const,
  textOverflow: 'ellipsis' as const,
};

/** The box of a drawn part in a giving column: as wide as the part with all its words. A badge clips its own words, so the table counts it as nearly nothing and shrinks the column under it; in this box the column is never narrower than the whole badge. */
const WHOLE = { width: 'max-content' } as const;

/** A row: its key, and one cell for each column, a name that opens a page being a link; given `band`, a band across the table above it; given `ground`, its own ground. */
type Row = {
  key: string;
  cells: ReactNode[];
  /** A band drawn across the table above this row: a group's head (a day, in sentence case); the rows after it, to the next band, are its group. */
  band?: ReactNode;
  /** The row's own ground (an order marked urgent), a colour value. */
  ground?: string;
  /** What stands under the row, across all its columns, as part of it: no rule between the two. */
  under?: ReactNode;
};

/** The least width of a column: no part of its heading is cut (the longest word, or part between “ · ” where the heading has a control, and room for the control and the padding), and never under 72. */
export function leastWidth(heading: string, hasControl: boolean) {
  const words = hasControl ? heading.split(' · ') : heading.split(/\s+/);
  const longest = Math.max(...words.map((word) => word.length));
  return Math.max(72, Math.ceil(longest * 9) + (hasControl ? 56 : 32));
}
