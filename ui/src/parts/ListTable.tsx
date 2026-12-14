import type { CustomField, Language } from '@credo/shared';
import { Anchor, Table } from '@mantine/core';
import { TableScroll } from '../components/atoms/TableScroll';
import { Link, useNavigate } from 'react-router';
import { GroupedList } from '../components/molecules/GroupedList';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { usePhone } from '../usePhone';
import { plainPress } from '../quick';
import { ValueBadge } from '../components/atoms/ValueBadge';
import { type ColumnKey, headingOf, type ListKind, type Shown } from '../listSheet';
import { ownValueShown } from '../ownValue';
import { ownColumnWidth, OWN_LEAST } from './ownFields';

type Columns = readonly ColumnKey[];

/** The line under a record's name on a phone: a customer's code and phone, a product's code and price per unit. A kind added to `LISTS` without an entry is a type error. */
const LINES: Record<ListKind, (row: Shown, t: TFunction) => string> = {
  customers: (row) => [row.code, row.phone].filter(Boolean).join(' · '),
  products: (row, t) => `${row.code} · ${t('orders.money', { amount: row.price })}/${row.unit}`,
};

/** One row of a kind's list, drawn from the columns that kind shows; the name links to its page, and given `onOpen` a plain press on it hands the record's id to the page (which opens the quick view) while a press with Ctrl, Cmd, Shift or Alt still follows the link. */
function ListRow({
  kind,
  shown,
  row,
  fields,
  language,
  onOpen,
}: {
  kind: ListKind;
  shown: Columns;
  row: Shown;
  fields: readonly CustomField[];
  language: Language;
  onOpen?: (id: string) => void;
}) {
  return (
    <Table.Tr>
      {shown.map((key) => (
        <Table.Td key={key} ta={key === 'price' ? 'right' : undefined}>
          {key === 'name' ? (
            <Anchor
              component={Link}
              to={`/${kind}/${row.id}`}
              underline="never"
              onClick={onOpen ? plainPress(() => onOpen(row.id)) : undefined}
            >
              {row.name}
            </Anchor>
          ) : (
            row[key]
          )}
        </Table.Td>
      ))}
      {fields.map((field) => {
        // Read apart from the cells, so a field keyed `price` or `name` never meets the built-in one.
        const value = ownValueShown(field, row.own[field.key], language);
        return (
          <Table.Td key={field.key}>
            {field.kind === 'choice' && value ? <ValueBadge value={value} /> : value || '—'}
          </Table.Td>
        );
      })}
    </Table.Tr>
  );
}

/** A kind's list as a table: its headings (then a column for each of the company's own fields marked for the list), then one row for each record. On a phone each record is a row instead: its name and a line of its code and price per unit. Only the products' list is drawn so, until its step onto `RecordList`: the customers' is `KindRecords`. */
export function ListTable({
  kind,
  shown,
  rows,
  language,
  onOpen,
  fields = [],
}: {
  kind: ListKind;
  shown: Columns;
  rows: readonly Shown[];
  language: Language;
  onOpen?: (id: string) => void;
  /** The company's own fields the table shows as columns after the fixed ones (those marked "Show in list"). */
  fields?: readonly CustomField[];
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const phone = usePhone();
  // On a phone each record is a row: its name, a line (by kind), a press opening its page (never the quick view: a phone has none).
  const rowsOnPhone = (
    <GroupedList
      groups={[
        {
          key: kind,
          rows: rows.map((row) => ({
            key: row.code,
            name: row.name!,
            line: LINES[kind](row, t),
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
                {fields.map((field) => (
                  <Table.Th key={field.key} w={ownColumnWidth(fields.length)} miw={OWN_LEAST}>
                    {field.label[language]}
                  </Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((row) => (
                <ListRow
                  key={row.code}
                  kind={kind}
                  shown={shown}
                  row={row}
                  fields={fields}
                  language={language}
                  onOpen={onOpen}
                />
              ))}
            </Table.Tbody>
          </Table>
        </TableScroll>
      )}
    </>
  );
}
