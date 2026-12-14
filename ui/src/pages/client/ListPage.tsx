import { can, type Language } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useLocation, useNavigate } from 'react-router';
import { ActionRow } from '../../components/atoms/ActionRow';
import { SearchRow } from '../../components/atoms/SearchRow';
import { PageState } from '../../components/organisms/PageState';
import { RemovableChips } from '../../components/atoms/RemovableChips';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../../components/molecules/FormMessage';
import { cellsOf, type ColumnKey, LISTS, type ListKind } from '../../listSheet';
import { useCopy } from '../../copies';
import { useListFields } from '../../listFields';
import { ownValueShown } from '../../ownValue';
import { inOrder } from '../../order';
import { holdsTyped, searchSetup } from '../../listSearch';
import { pageOfRows } from '../../paging';
import { useDeletedName } from '../../useDeletedName';
import { useListState } from '../../useListState';
import type { PageProps } from '../../page';
import { CopyAge } from '../../parts/CopyAge';
import { AddCustomerDialog } from '../../parts/AddCustomerDialog';
import { KindRecords } from '../../parts/KindRecords';
import { KindSheet } from '../../parts/KindSheet';
import { useQuick } from '../../quick';
import { ListTable } from '../../parts/ListTable';
import { PageShell } from '../../parts/PageShell';
import { useMoreWay } from '../../frame/moreWay';
import { ActionButton } from '../../components/atoms/ActionButton';
import { useListNarrowing } from '../../parts/ListNarrowing';
import { ListTitleRow } from '../../components/organisms/ListTitleRow';
import { usePhone } from '../../usePhone';
import { useWide } from '../../useWide';
import { usePullMark } from '../../usePull';

/** The window that adds a record over its list: the customers' (`/customers/new`); the products are added on their own page (`AddRecordPage`) until their step. A kind added to `LISTS` without an entry is a type error. */
const ADD: Record<ListKind, typeof AddCustomerDialog | null> = {
  customers: AddCustomerDialog,
  products: null,
};

/**
 * The company's customers or products as the browser's copy of the list holds them, in code order,
 * drawn at once. From 768 the toolbar shows its age with a way to check it now, the root's way to
 * import more from Excel (a PC's act, drawn from 1200) and an Add for whoever may add the kind (`canCreate`); on a phone a pull checks it, its age shows only when it tells
 * something, no import is drawn and the Add is the title row's "+". Whoever may see the kind has these pages (the root alone imports), and the
 * BFF checks the same on every call. A price is shown as the language writes a number. A kind drawn as staff's (`LISTS[kind].asStaff`, the
 * customers) is `KindRecords`: sorted by its name's heading, a sort set below 1200 a chip under the search, an editor's "⋯" beside each
 * record, and its add (`adding`, the address `/<kind>/new`) a dialog over the list, drawn beside the page so it works while the list cannot be read. From 768 a plain press on a record's name opens its quick view (`KindSheet`) in either kind, with no call; on a phone the press opens the page.
 */
export function ListPage({
  kind,
  adding = false,
  ...page
}: PageProps & { kind: ListKind; adding?: boolean }) {
  // One component answers both routes, and `useListState` hears only the address's query: keyed by its kind, each list opens with its own words, box and kept state.
  return <KindPage key={kind} kind={kind} adding={adding} {...page} />;
}

function KindPage({ kind, adding, ...page }: PageProps & { kind: ListKind; adding: boolean }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const list = LISTS[kind];
  const { asStaff } = list;
  const Add = ADD[kind];
  const navigate = useNavigate();
  const { search } = useLocation();
  const wide = useWide();
  const loaded = useCopy(kind, page);
  // A record just deleted from its page: said once above the list.
  const deleted = useDeletedName();
  // The company's own fields the list shows as columns and searches; they come when they come.
  const fields = useListFields(kind, page).fields;
  const own = fields.filter((field) => field.inList);
  const all = loaded.data ? cellsOf(kind, loaded.data, language) : [];
  const onPhone = usePhone();
  // The customers' and the products' lists are opened by a row of the More page where the bar has no room for them.
  const more = useMoreWay();
  // The record whose quick view is open, found among all the records read, so a search or a page changed under it never closes it.
  const quick = useQuick(all, ({ id }) => id);
  const state = useListState(searchSetup(page.lists, kind));
  const { criteria, rowsShown } = state;
  // Every typed word among the cells the list searches (each kind's cells hold every column it searches), a phone also by its digits.
  const searched = list.searched as readonly ColumnKey[];
  const found = all.filter((row) =>
    holdsTyped(
      criteria.q,
      [
        ...searched.map((key) => row[key] as string),
        ...own.map((field) => ownValueShown(field, row.own[field.key], language)),
      ],
      searched.includes('phone') ? (row.phone as string) : '',
    ),
  );
  // From a tablet's width a page of `size` rows; on a phone the first rows, more at each press of "more".
  // A kind drawn as staff's is sorted by its whole name where the heading's sort is set (a company has no given name); ties and no sort keep the code's order.
  const ordered =
    asStaff && criteria.sort
      ? [...found].sort((one, other) =>
          criteria.sort === 'down'
            ? inOrder(other.name!, one.name!)
            : inOrder(one.name!, other.name!),
        )
      : found;
  const { page: at, rows: pageRows } = pageOfRows(ordered, criteria.page, criteria.size);
  const drawn = onPhone ? ordered.slice(0, rowsShown) : pageRows;
  // No record yet: the empty state alone, with no search and no pager.
  const nobody = loaded.data !== null && all.length === 0;
  const narrowing = useListNarrowing({
    list: state,
    words: {
      search: t('staff.search'),
      hint: t(`lists.${kind}.searchPlaceholder`),
      searchClear: t('staff.searchClear'),
      clear: t('staff.filtersClear'),
      noMatch: t(`lists.${kind}.noMatch`),
    },
    phone: onPhone,
  });
  const mayAdd = can(page.user, `${kind}.canCreate`);
  const mayEdit = can(page.user, `${kind}.canEdit`);
  const widthKeep = page.columnWidths?.(kind);
  // The add's address carries the list's narrowing, so closing the window returns to the list as it was.
  const addAt = `/${kind}/new${asStaff ? search : ''}`;
  // A pull checks the copy: its mark stays until the check ends.
  const pullMark = usePullMark(() => loaded.check(), onPhone, t('common.copyRefresh'));
  const body =
    all.length === 0 ? (
      <PageState state="empty">{t(`lists.${kind}.empty`)}</PageState>
    ) : found.length === 0 ? (
      narrowing.noMatch
    ) : asStaff ? (
      <KindRecords
        kind={kind}
        rows={drawn}
        mayEdit={mayEdit}
        sort={criteria.sort}
        onSort={(sort) => state.narrow({ sort })}
        widths={widthKeep?.widths}
        onWidths={widthKeep?.keep}
        onOpen={quick.open}
        fields={own}
      />
    ) : (
      <ListTable
        kind={kind}
        shown={list.shown}
        rows={drawn}
        language={language}
        onOpen={quick.open}
        // the own columns are a PC's: a tablet's table is the fixed ones, as the customers' list is
        fields={wide ? own : []}
      />
    );
  const add = mayAdd ? { label: t(`lists.${kind}.newButton`), to: addAt } : undefined;
  // The sort a computer's heading holds is a chip where there is no heading (a tablet): without it a list stays sorted with nothing saying so.
  const sortText = criteria.sort
    ? t(criteria.sort === 'down' ? 'column.sortedDown' : 'column.sortedUp', {
        column: t('lists.columns.name'),
      })
    : '';
  const sortChip =
    asStaff && criteria.sort && !wide && !onPhone ? (
      <RemovableChips
        chips={[
          { key: 'sort', text: sortText, removeLabel: t('staff.filterRemove', { name: sortText }) },
        ]}
        onRemove={() => state.narrow({ sort: null })}
      />
    ) : null;
  const pager = found.length > 0 && narrowing.pager(found.length, at);

  return (
    <>
      <PageShell
        title={t(`nav.${kind}`)}
        status={loaded.status}
        onRetry={loaded.reload}
        head={onPhone ? <ListTitleRow title={t(`nav.${kind}`)} add={add} back={more} /> : undefined}
        actions={
          <ActionRow>
            {loaded.checkedAt !== null && (
              <CopyAge
                checkedAt={loaded.checkedAt}
                failed={loaded.checkFailed}
                checking={loaded.checking}
                onRefresh={loaded.refresh}
              />
            )}
            {page.user.root && (
              <ActionButton meaning="other" to={`/${kind}/import`} visibleFrom="lg">
                {t('lists.import')}
              </ActionButton>
            )}
            {mayAdd && (
              <ActionButton meaning="main" to={addAt}>
                {t(`lists.${kind}.newButton`)}
              </ActionButton>
            )}
          </ActionRow>
        }
      >
        {deleted !== undefined && (
          <FormMessage kind="saved">{t('lists.deleted', { name: deleted })}</FormMessage>
        )}
        {onPhone ? (
          <Stack gap={0}>
            {pullMark}
            {!nobody && <SearchRow>{narrowing.searchBox}</SearchRow>}
            <Stack gap="xs">
              {body}
              {pager}
              {loaded.checkedAt !== null && (
                <CopyAge
                  checkedAt={loaded.checkedAt}
                  failed={loaded.checkFailed}
                  checking={loaded.checking}
                  onRefresh={loaded.refresh}
                  quiet
                />
              )}
            </Stack>
          </Stack>
        ) : (
          <>
            {!nobody &&
              (sortChip ? (
                <Stack gap="xs">
                  {narrowing.bar()}
                  {sortChip}
                </Stack>
              ) : (
                narrowing.bar()
              ))}
            {body}
            {pager}
          </>
        )}
      </PageShell>
      {quick.shown && (
        <KindSheet
          kind={kind}
          record={quick.shown}
          fields={fields}
          mayEdit={mayEdit}
          onClose={quick.close}
          onAct={(act) => {
            const id = quick.shown!.id;
            quick.close();
            void navigate(`/${kind}/${id}`, act === 'edit' ? { state: { edit: true } } : undefined);
          }}
        />
      )}
      {adding && Add && <Add page={page} onClose={() => void navigate(`/${kind}${search}`)} />}
    </>
  );
}
