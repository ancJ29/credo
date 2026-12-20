import type { TFunction } from 'i18next';
import { IconExternalLink, IconPencil, IconPhone } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ColumnMenu } from '../components/molecules/ColumnMenu';
import { RecordList, type RecordItem, type RecordGroup } from '../components/organisms/RecordList';
import { ICON_SIZES } from '../design-system/tokens';
import { type ListColumn, sizedColumns } from '../listColumns';
import { type ListKind, type Shown, textIn } from '../listSheet';
import { callHref } from '../staffNames';

/** What each kind shows besides the columns it is given: the word of its "⋯" act, and the grey line of a tablet's row and of a phone's, each from the cells the list holds. A kind added to `LISTS` without an entry is a type error. */
const KINDS: Record<
  ListKind,
  {
    /** The word of the "⋯" act that opens the record's page: a customer's is a person's, the rest say the page. */
    opening: 'staff.openProfile' | 'parts.openPage';
    tablet: (row: Shown, t: TFunction, prices: boolean) => string;
    phone: (row: Shown, t: TFunction, prices: boolean) => string;
  }
> = {
  customers: {
    opening: 'staff.openProfile',
    tablet: (row) => [row.code, row.phone, row.address].filter(Boolean).join(' · '),
    phone: (row) => [row.code, row.phone].filter(Boolean).join(' · '),
  },
  products: {
    opening: 'parts.openPage',
    // Unit and price apart read badly on one line: the code and the price per unit, at both widths.
    tablet: (row, t, prices) =>
      prices && row.price !== undefined
        ? `${row.code} · ${t('orders.money', { amount: row.price })}/${row.unit}`
        : row.code,
    phone: (row, t, prices) =>
      prices && row.price !== undefined
        ? `${row.code} · ${t('orders.money', { amount: row.price })}/${row.unit}`
        : row.code,
  },
};

/** The name column: room for a company's name or a product's, longer than a person's. */
const NAME_WIDTH = 300;

/**
 * A kind's list as the staff list is drawn, on `RecordList`: the name (a link to the record's page) with its code under it, the kind's own
 * columns from 1200 (a customer's phone and address, a product's unit, price at the right and stock), one framed row a record from 768
 * (a customer's code, phone and address in one grey line, the address wrapping where it is long; a product's code and its price per unit)
 * and plain rows on a phone (the same line, a customer's call on a left swipe). The name stays in sight while the table scrolls sideways (more columns than the room holds). The name's heading
 * holds the sort; `sort` is the order it is in and `onSort` hears a press. Whoever may edit has "⋯" beside each record, with "Mở hồ sơ"
 * and "Sửa thông tin" (the page then opens editing); a reader has none from 768, the name being the one act, and on a phone "⋯" only
 * where the record has a number to call too. Given `onOpen`, a plain press on the name hands it the record's id (the page opens the quick view) and a press with Ctrl, Cmd, Shift or Alt still follows the link; a phone's press is the row's, the page. `widths` and `onWidths` are the table's widths this device kept and its way to keep them.
 */
export function KindRecords({
  kind,
  rows,
  mayEdit,
  sort,
  onSort,
  widths,
  onWidths,
  onOpen,
  columns,
  prices = true,
}: {
  kind: ListKind;
  rows: readonly Shown[];
  mayEdit: boolean;
  sort: 'up' | 'down' | null;
  onSort: (next: 'up' | 'down' | null) => void;
  widths?: () => Record<string, number>;
  onWidths?: (widths: Record<string, number>) => void;
  onOpen?: (id: string) => void;
  /** The columns from 1200 beside the name, in order: those drawn of the kind's table (`kindTable`), each with its heading, cell and width. */
  columns: readonly ListColumn<Shown>[];
  /** Draw the price in a product's grey line: off for a person who does not see prices. */
  prices?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const name = t('lists.columns.name');
  const open = (id: string, edit?: boolean) =>
    void navigate(`/${kind}/${id}`, edit ? { state: { edit: true } } : undefined);
  const itemOf = (row: Shown): RecordItem => {
    const { tablet, phone, opening: openingWord } = KINDS[kind];
    const call = callHref(textIn(row.phone));
    const opening = {
      label: t(openingWord),
      icon: <IconExternalLink size={ICON_SIZES.field} />,
      onClick: () => open(row.id),
    };
    const editing = {
      label: t('staff.editInfo'),
      icon: <IconPencil size={ICON_SIZES.field} />,
      onClick: () => open(row.id, true),
    };
    return {
      key: row.id,
      title: row.name!,
      to: `/${kind}/${row.id}`,
      ...(onOpen ? { onOpen: () => onOpen(row.id) } : {}),
      subtitle: row.code,
      line: tablet(row, t, prices),
      cells: columns.map(({ cell }) => cell(row)),
      quick: [],
      call,
      // The name opens the page; the menu holds the other act, so a reader has no "⋯".
      menu: mayEdit ? [opening, editing] : [],
      row: {
        line: phone(row, t, prices),
        // The left swipe calls; the sheet holds every act of the record.
        acts: call
          ? [{ label: t('staff.call'), icon: <IconPhone size={ICON_SIZES.button} />, href: call }]
          : [],
        menu: [
          opening,
          ...(mayEdit ? [editing] : []),
          ...(call
            ? [
                {
                  label: t('staff.call'),
                  icon: <IconPhone size={ICON_SIZES.field} />,
                  onClick: () => window.location.assign(call),
                },
              ]
            : []),
        ],
        onOpen: () => open(row.id),
      },
    };
  };
  const groups: RecordGroup[] = [{ key: kind, keys: rows.map(({ id }) => id) }];
  return (
    <RecordList
      widths={widths}
      onWidths={onWidths}
      words={{
        name,
        status: t('staff.colStatus'),
        acts: t('staff.colActs'),
        menu: t('person.moreActs'),
        call: t('staff.call'),
      }}
      nameWidth={NAME_WIDTH}
      stickyName
      nameControl={<ColumnMenu column={name} sort={sort} onSort={onSort} />}
      columns={sizedColumns(columns).map(({ key, label, ...sized }) => ({
        id: key,
        heading: label,
        ...sized,
      }))}
      items={rows.map(itemOf)}
      groups={groups}
    />
  );
}
