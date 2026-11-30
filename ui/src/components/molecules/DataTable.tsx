import { Table } from '@mantine/core';
import { Fragment, type ReactNode } from 'react';
import { WEIGHTS } from '../../design-system/tokens';
import { TableScroll } from '../atoms/TableScroll';

/** A table of rows under headings, in a scrolling frame: numbers at the right, a one-line column (a phone number, a status) kept on one line, an optional total line in bold, every row lit under the pointer; a column may carry a control after its heading, its parts kept whole. It takes its words as props. */
export function DataTable({
  columns,
  rows,
  total,
}: {
  columns: Column[];
  rows: Row[];
  total?: ReactNode[];
}) {
  const side = (index: number) => (columns[index].number ? 'right' : undefined);
  const line = (index: number) => lineOf(columns[index].oneLine);
  return (
    <TableScroll>
      <Table highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            {columns.map(({ heading, number, oneLine, control }) => (
              <Table.Th key={heading} ta={number ? 'right' : undefined} style={lineOf(oneLine)}>
                {control ? <Heading words={heading} control={control} /> : heading}
              </Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map(({ key, cells }) => (
            <Table.Tr key={key}>
              {cells.map((cell, index) => (
                <Table.Td key={columns[index].heading} ta={side(index)} style={line(index)}>
                  {cell}
                </Table.Td>
              ))}
            </Table.Tr>
          ))}
        </Table.Tbody>
        {total && (
          <Table.Tfoot>
            <Table.Tr fw={WEIGHTS.emphasis}>
              {total.map((cell, index) => (
                <Table.Td key={columns[index].heading} ta={side(index)}>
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
export type Column = { heading: string; number?: boolean; oneLine?: boolean; control?: ReactNode };

/** A heading with a control: each part between “ · ” stays whole on one line, the separator ending the part before it, and the control follows the last word, so it never starts a line of its own. */
function Heading({ words, control }: { words: string; control: ReactNode }) {
  const parts = words.split(' · ');
  return (
    <>
      {parts.map((part, at) => (
        <Fragment key={part}>
          {at > 0 && ' '}
          <span style={{ whiteSpace: 'nowrap' }}>
            {at < parts.length - 1 ? `${part} ·` : part}
            {at === parts.length - 1 && <span style={{ marginInlineStart: 4 }}>{control}</span>}
          </span>
        </Fragment>
      ))}
    </>
  );
}

/** The style of a one-line column's cells: no wrapping, the table's scroll taking what the width cannot. */
const lineOf = (oneLine?: boolean) => (oneLine ? { whiteSpace: 'nowrap' as const } : undefined);

/** A row: its key, and one cell for each column, a name that opens a page being a link. */
type Row = { key: string; cells: ReactNode[] };
