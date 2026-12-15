import type { CustomField, Language } from '@credo/shared';
import type { TFunction } from 'i18next';
import { IconExternalLink, IconPencil, IconPhone } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ValueBadge } from '../components/atoms/ValueBadge';
import { ColumnMenu } from '../components/molecules/ColumnMenu';
import { RecordList, type RecordItem, type RecordGroup } from '../components/organisms/RecordList';
import { ICON_SIZES } from '../design-system/tokens';
import { type ColumnKey, type ListKind, type Shown, textIn } from '../listSheet';
import { ownValueShown } from '../ownValue';
import { callHref } from '../staffNames';
import { ownColumnWidth, OWN_LEAST } from './ownFields';

/** What each kind shows: its columns from 1200 beside the name (the first on a row's grey line too, a number's set at the right), and the grey line of a tablet's row and of a phone's, each from the cells the list holds. A kind added to `LISTS` without an entry is a type error. */
const KINDS: Record<
  ListKind,
  {
    /** The word of the "⋯" act that opens the record's page: a customer's is a person's, the rest say the page. */
    opening: 'staff.openProfile' | 'parts.openPage';
    columns: { id: ColumnKey; oneLine?: boolean; number?: boolean; width?: number }[];
    tablet: (row: Shown, t: TFunction) => string;
    phone: (row: Shown, t: TFunction) => string;
  }
> = {
  customers: {
    opening: 'staff.openProfile',
    columns: [{ id: 'phone', oneLine: true, width: 115 }, { id: 'address' }],
    tablet: (row) => [row.code, row.phone, row.address].filter(Boolean).join(' · '),
    phone: (row) => [row.code, row.phone].filter(Boolean).join(' · '),
  },
  products: {
    opening: 'parts.openPage',
    columns: [
      { id: 'unit', oneLine: true, width: 115 },
      { id: 'price', number: true, oneLine: true },
      { id: 'stocked', oneLine: true },
    ],
    // Unit and price apart read badly on one line: the code and the price per unit, at both widths.
    tablet: (row, t) => `${row.code} · ${t('orders.money', { amount: row.price })}/${row.unit}`,
    phone: (row, t) => `${row.code} · ${t('orders.money', { amount: row.price })}/${row.unit}`,
  },
};

/** The name column: room for a company's name or a product's, longer than a person's. */
const NAME_WIDTH = 300;

/**
 * A kind's list as the staff list is drawn, on `RecordList`: the name (a link to the record's page) with its code under it, the kind's own
 * columns from 1200 (a customer's phone and address, a product's unit, price at the right and stock), one framed row a record from 768
 * (a customer's code, phone and address in one grey line, the address wrapping where it is long; a product's code and its price per unit)
 * and plain rows on a phone (the same line, a customer's call on a left swipe). The name's heading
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
  fields = [],
}: {
  kind: ListKind;
  rows: readonly Shown[];
  mayEdit: boolean;
  sort: 'up' | 'down' | null;
  onSort: (next: 'up' | 'down' | null) => void;
  widths?: () => Record<string, number>;
  onWidths?: (widths: Record<string, number>) => void;
  onOpen?: (id: string) => void;
  /** The company's own fields the list shows as columns after the fixed ones (those marked "Show in list"). */
  fields?: readonly CustomField[];
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const navigate = useNavigate();
  const column = (key: ColumnKey) => t(`lists.columns.${key}`);
  const open = (id: string, edit?: boolean) =>
    void navigate(`/${kind}/${id}`, edit ? { state: { edit: true } } : undefined);
  const itemOf = (row: Shown): RecordItem => {
    const { columns, tablet, phone, opening: openingWord } = KINDS[kind];
    const cells = columns.map(({ id }) => row[id]!);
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
      line: tablet(row, t),
      cells: [
        ...cells,
        ...fields.map((field) => {
          const shown = ownValueShown(field, row.own[field.key], language);
          return field.kind === 'choice' && shown ? <ValueBadge value={shown} /> : shown || '—';
        }),
      ],
      quick: [],
      call,
      // The name opens the page; the menu holds the other act, so a reader has no "⋯".
      menu: mayEdit ? [opening, editing] : [],
      row: {
        line: phone(row, t),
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
        name: column('name'),
        status: t('staff.colStatus'),
        acts: t('staff.colActs'),
        menu: t('person.moreActs'),
        call: t('staff.call'),
      }}
      nameWidth={NAME_WIDTH}
      nameControl={<ColumnMenu column={column('name')} sort={sort} onSort={onSort} />}
      columns={[
        ...KINDS[kind].columns.map((one) => ({ ...one, heading: column(one.id) })),
        ...fields.map((field) => ({
          id: `own:${field.key}`,
          heading: field.label[language],
          // The company's own columns give way: the room the fixed ones leave at 1200, shared, never under 80.
          width: ownColumnWidth(fields.length),
          least: OWN_LEAST,
          give: true,
        })),
      ]}
      items={rows.map(itemOf)}
      groups={groups}
    />
  );
}
