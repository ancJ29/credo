import type { Language } from '@credo/shared';
import { Anchor, Table } from '@mantine/core';
import { TableScroll } from '../components/atoms/TableScroll';
import { Link, useNavigate } from 'react-router';
import { GroupedList } from '../components/molecules/GroupedList';
import { useTranslation } from 'react-i18next';
import { IconPhone } from '@tabler/icons-react';
import { ICON_SIZES } from '../design-system/tokens';
import { callHref } from '../staffNames';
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

/** A kind's list as a table: its headings, then one row for each record. On a phone each record is a row instead: its name, a line of its code and price per unit (a product) or of its next columns (a customer), and a customer with a phone has its call on a left swipe. */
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
  // On a phone each record is a row: its name, a line (a product's code and its price per unit, a customer's next columns), a call on a left swipe for a customer with a phone, a press opening its page.
  const others = shown.filter((key) => key !== 'name');
  const callActs = (own: ListKind, phoneShown: string) => {
    const href = own === 'customers' ? callHref(phoneShown) : undefined;
    return href
      ? [{ label: t('staff.call'), icon: <IconPhone size={ICON_SIZES.button} />, href }]
      : undefined;
  };
  const rowsOnPhone = (
    <GroupedList
      groups={[
        {
          key: kind,
          rows: rows.map((row) => ({
            key: row.code,
            name: row.name!,
            line:
              kind === 'products'
                ? `${row.code} · ${t('orders.money', { amount: row.price })}/${row.unit}`
                : others
                    .slice(0, 2)
                    .map((key) => row[key])
                    .filter((part) => part !== '')
                    .join(' · '),
            // A customer with a number is called by a left swipe.
            acts: callActs(kind, row.phone ?? ''),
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
