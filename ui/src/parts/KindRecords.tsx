import type { CustomField, Language } from '@credo/shared';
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

/** What a kind shows beside its name from 1200, the first also on a row's grey line; the customers' phone and address, the products' unit and price. A kind added to `LISTS` without an entry is a type error. */
const COLUMNS: Record<ListKind, { id: ColumnKey; oneLine?: boolean; width?: number }[]> = {
  customers: [{ id: 'phone', oneLine: true, width: 115 }, { id: 'address' }],
  products: [{ id: 'unit', oneLine: true, width: 115 }, { id: 'price' }],
};

/** The name column of a kind drawn as staff's: room for a company's name, longer than a person's. */
const NAME_WIDTH = 300;

/**
 * A kind's list as the staff list is drawn, on `RecordList`: the name (a link to the record's page) with its code under it, the phone
 * and the address as columns from 1200, one framed row a record from 768 (the code, the phone and the address in one grey line, the
 * address wrapping where it is long) and plain rows on a phone (the code and the phone, the call on a left swipe). The name's heading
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
    const cells = COLUMNS[kind].map(({ id }) => row[id]!);
    const call = callHref(textIn(row.phone));
    const opening = {
      label: t('staff.openProfile'),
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
      line: [row.code, ...cells].filter(Boolean).join(' · '),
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
        line: [row.code, cells[0]].filter(Boolean).join(' · '),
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
        ...COLUMNS[kind].map((one) => ({ ...one, heading: column(one.id) })),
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
