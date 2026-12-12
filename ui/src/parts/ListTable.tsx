import type { Language } from '@credo/shared';
import { Anchor, Table } from '@mantine/core';
import { TableScroll } from '../components/atoms/TableScroll';
import { Link, useNavigate } from 'react-router';
import { GroupedList } from '../components/molecules/GroupedList';
import { useTranslation } from 'react-i18next';
import { usePhone } from '../usePhone';
import { type ColumnKey, headingOf, type ListKind, type Shown } from '../listSheet';

type Columns = readonly ColumnKey[];

/** One row of a kind's list, drawn from the columns that kind shows; the name links to its page. */
function ListRow({ kind, shown, row }: { kind: ListKind; shown: Columns; row: Shown }) {
  return (
    <Table.Tr>
      {shown.map((key) => (
        <Table.Td key={key} ta={key === 'price' ? 'right' : undefined}>
          {key === 'name' ? (
            <Anchor component={Link} to={`/${kind}/${row.id}`} underline="never">
              {row.name}
            </Anchor>
          ) : (
            row[key]
          )}
        </Table.Td>
      ))}
    </Table.Tr>
  );
}

/** A kind's list as a table: its headings, then one row for each record. On a phone each record is a row instead: its name and a line of its code and price per unit. Only the products' list is drawn so, until its step onto `RecordList`: the customers' is `KindRecords`. */
export function ListTable({
  kind,
  shown,
  rows,
  language,
}: {
  kind: ListKind;
  shown: Columns;
  rows: readonly Shown[];
  language: Language;
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const phone = usePhone();
  // On a phone each record is a row: its name, a line (its code and its price per unit), a press opening its page.
  const rowsOnPhone = (
    <GroupedList
      groups={[
        {
          key: kind,
          rows: rows.map((row) => ({
            key: row.code,
            name: row.name!,
            line: `${row.code} · ${t('orders.money', { amount: row.price })}/${row.unit}`,
            onOpen: () => void navigate(`/${kind}/${row.id}`),
          })),
        },
      ]}
    />
  );
  return (
    <>
      {phone ? (
        rowsOnPhone
      ) : (
        <TableScroll>
          <Table highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                {shown.map((key) => (
                  <Table.Th key={key} ta={key === 'price' ? 'right' : undefined}>
                    {headingOf(key, language)}
                  </Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((row) => (
                <ListRow key={row.code} kind={kind} shown={shown} row={row} />
              ))}
            </Table.Tbody>
          </Table>
        </TableScroll>
      )}
    </>
  );
}
