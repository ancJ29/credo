import { can, type Language, type Stock } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ActionRow } from '../../components/atoms/ActionRow';
import { SearchRow } from '../../components/atoms/SearchRow';
import { PageState } from '../../components/organisms/PageState';
import { RemovableChips } from '../../components/atoms/RemovableChips';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../../components/molecules/FormMessage';
import { cellsOf, type ColumnKey, LISTS, type ListKind, type Shown } from '../../listSheet';
import { useCopy } from '../../copies';
import { useListFields } from '../../listFields';
import { inOrder } from '../../order';
import { holdsTyped, searchSetup } from '../../listSearch';
import { pageOfRows } from '../../paging';
import { useDeletedName } from '../../useDeletedName';
import { useListState } from '../../useListState';
import type { PageProps } from '../../page';
import { CopyAge } from '../../parts/CopyAge';
import { AddRecordDialog } from '../../parts/AddRecordDialog';
import { PricesAsk } from '../../parts/PricesAsk';
import { KindRecords } from '../../parts/KindRecords';
import { kindTable } from '../../parts/kindTable';
import { unitsOf } from '../../parts/ProductStock';
import { ICON_SIZES, TYPE } from '../../design-system/tokens';
import { IconAddressBook, IconPackage, IconPlus } from '@tabler/icons-react';
import { KindSheet } from '../../parts/KindSheet';
import { useColumnChoice } from '../../parts/useColumnChoice';
import { useQuick } from '../../quick';
import { seesPrices } from '../../sees';
import { PageShell } from '../../parts/PageShell';
import { ActionButton } from '../../components/atoms/ActionButton';
import { useListNarrowing } from '../../parts/ListNarrowing';
import { ListTitleRow } from '../../components/organisms/ListTitleRow';
import { usePhone } from '../../usePhone';
import { useWide } from '../../useWide';
import { usePullMark } from '../../usePull';

/** The rows of the products with their two figures as the product's page writes them: "—" where the product keeps no stock, the figure where it has a record, 0 where it has none yet, and none while the copy of the figures is not known. */
function withFigures(
  rows: Shown[],
  products: { records: { record: { id: string; stocked?: boolean } }[] },
  copy: { records: { record: Stock }[] } | null,
  language: Language,
): Shown[] {
  const kept = new Set(
    products.records.filter(({ record }) => record.stocked).map(({ record }) => record.id),
  );
  const at = copy ? new Map(copy.records.map(({ record }) => [record.id, record])) : null;
  return rows.map((row) => {
    if (!kept.has(row.id)) return { ...row, figures: { hand: '—', held: '—' } };
    if (!at) return row;
    const now = at.get(row.id);
    return {
      ...row,
      figures: {
        hand: unitsOf(now?.hand ?? 0, language),
        held: unitsOf(now?.held ?? 0, language),
      },
      below: { hand: (now?.hand ?? 0) < 0, held: (now?.held ?? 0) < 0 },
    };
  });
}

/**
 * The company's customers or products as the browser's copy of the list holds them, in code order,
 * drawn at once. From 768 the toolbar shows its age with a way to check it now, the root's way to
 * import more from Excel (a PC's act, drawn from 1200) and an Add for whoever may add the kind (`canCreate`); on a phone a pull checks it, its age shows only when it tells
 * something, no import is drawn and the Add is the title row's "+". Whoever may see the kind has these pages (the root alone imports), and the
 * BFF checks the same on every call. A price is shown as the language writes a number. A list is `KindRecords`: sorted by its name's heading, a sort set below 1200 a chip under the search, an editor's "⋯" beside each
 * record, and its add (`adding`, the address `/<kind>/new` with the list's search) a dialog over the list, drawn beside the page so it works while the list cannot be read. From 768 a plain press on a record's name opens its quick view (`KindSheet`), with no call; on a phone the press opens the page.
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
  const navigate = useNavigate();
  const { search } = useLocation();
  const wide = useWide();
  const loaded = useCopy(kind, page);
  // A record just deleted from its page: said once above the list.
  const deleted = useDeletedName();
  // The company's own fields the list shows as columns and searches; they come when they come.
  const fields = useListFields(kind, page).fields;
  const onPhone = usePhone();
  // The table's columns are the person's to choose, from a PC's width alone: the company's ticks and the kind's own are where they start.
  // The products' two figures are columns a person may tick, for whoever may see the products.
  const holdsPrice =
    loaded.data?.records.some(({ record }) => 'price' in record && record.price !== undefined) ??
    false;
  const table = kindTable({
    kind,
    fields,
    language,
    t,
    stock: can(page.user, `${kind}.canView`),
    stockKept: page.stockKept !== false,
    // The price column is drawn when some product holds a price: a company that typed none sees no money column.
    prices: seesPrices(page.user) && holdsPrice,
    pricesRequired: page.pricesRequired !== false,
  });
  const { drawn: columns, button: columnChoice } = useColumnChoice({
    keep: page.shownColumns?.(kind),
    table,
    held: [],
    wide,
  });
  // The figures are read, as a copy of their own, only while one of their columns is drawn: a person who never ticks them costs nothing.
  const stockDrawn = columns.some(({ key }) => key === 'hand' || key === 'held');
  const figures = useCopy('stock', page, { enabled: stockDrawn });
  // Made again when the copy or the language changes, not at each draw.
  const cells = useMemo(
    () => (loaded.data ? cellsOf(kind, loaded.data, language) : []),
    [kind, loaded.data, language],
  );
  const all =
    stockDrawn && loaded.data ? withFigures(cells, loaded.data, figures.data, language) : cells;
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
        // What the table shows beside them: the note and an own field while their column is drawn.
        ...columns.flatMap(({ words }) => words(row)),
      ],
      searched.includes('phone') ? (row.phone as string) : '',
    ),
  );
  // From a tablet's width a page of `size` rows; on a phone the first rows, more at each press of "more".
  // The list is sorted by its whole name where the heading's sort is set (a company has no given name); ties and no sort keep the code's order.
  const ordered = criteria.sort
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
  // The list's own "check now" checks the figures too while their columns are drawn.
  const refresh = () => {
    loaded.refresh();
    if (stockDrawn) figures.refresh();
  };
  const checking = loaded.checking || (stockDrawn && figures.checking);
  const prices = seesPrices(page.user);
  // A product is added with its price while the company requires one, so only whoever sees prices adds one then.
  const mayAdd =
    can(page.user, `${kind}.canCreate`) &&
    (kind !== 'products' || prices || page.pricesRequired === false);
  const mayEdit = can(page.user, `${kind}.canEdit`);
  // The list whose add needs a price while the company requires one is asked about prices first.
  const asksPrices = list.withoutPrices.length > 0;
  const widthKeep = page.columnWidths?.(kind);
  // The add's address carries the list's narrowing, so closing the window returns to the list as it was.
  const addAt = `/${kind}/new${search}`;
  const Mark = kind === 'customers' ? IconAddressBook : IconPackage;
  // A pull checks the copy: its mark stays until the check ends.
  const pullMark = usePullMark(() => loaded.check(), onPhone, t('common.copyRefresh'));
  const add = mayAdd ? { label: t(`lists.${kind}.newButton`), to: addAt } : undefined;
  const body =
    all.length === 0 ? (
      <PageState
        state="empty"
        title={t(`lists.${kind}.empty`)}
        mark={<Mark size={ICON_SIZES.mark} />}
        add={
          add && (
            <ActionButton
              meaning="main"
              to={add.to}
              wide={onPhone}
              icon={onPhone ? <IconPlus size={ICON_SIZES.button} /> : undefined}
            >
              {add.label}
            </ActionButton>
          )
        }
      />
    ) : found.length === 0 ? (
      narrowing.noMatch
    ) : (
      <KindRecords
        kind={kind}
        rows={drawn}
        mayEdit={mayEdit}
        sort={criteria.sort}
        onSort={(sort) => state.narrow({ sort })}
        widths={widthKeep?.widths}
        onWidths={widthKeep?.keep}
        onOpen={quick.open}
        columns={columns}
        prices={prices}
      />
    );
  // The sort a computer's heading holds is a chip where there is no heading (a tablet): without it a list stays sorted with nothing saying so.
  const sortText = criteria.sort
    ? t(criteria.sort === 'down' ? 'column.sortedDown' : 'column.sortedUp', {
        column: t('lists.columns.name'),
      })
    : '';
  const sortChip =
    criteria.sort && !wide && !onPhone ? (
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
        head={
          onPhone ? (
            <ListTitleRow
              title={t(`nav.${kind}`)}
              add={add && { ...add, short: t('common.addShort') }}
            />
          ) : undefined
        }
        actions={
          <ActionRow>
            {loaded.checkedAt !== null && (
              <CopyAge
                checkedAt={loaded.checkedAt}
                failed={loaded.checkFailed}
                checking={checking}
                onRefresh={refresh}
              />
            )}
            {page.user.root && (
              <ActionButton meaning="other" to={`/${kind}/import`} visibleFrom="lg">
                {t('lists.import')}
              </ActionButton>
            )}
            {/* With no record at all the empty state carries the add: one filled button a page. */}
            {mayAdd && !nobody && (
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
                  checking={checking}
                  onRefresh={refresh}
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
                  {narrowing.bar([], columnChoice())}
                  {sortChip}
                </Stack>
              ) : (
                narrowing.bar([], columnChoice())
              ))}
            {stockDrawn && figures.status === 'failed' && (
              <Text {...TYPE.caption} role="note">
                {t('lists.stock.readFailed')}
              </Text>
            )}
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
          prices={prices}
          stockKept={page.stockKept !== false}
          mayEdit={mayEdit}
          onClose={quick.close}
          onAct={(act) => {
            const id = quick.shown!.id;
            quick.close();
            void navigate(`/${kind}/${id}`, act === 'edit' ? { state: { edit: true } } : undefined);
          }}
        />
      )}
      {adding && mayAdd && asksPrices && page.choosePrices && (
        <PricesAsk
          onChoose={page.choosePrices}
          onClose={() => void navigate(`/${kind}${search}`)}
        />
      )}
      {adding && mayAdd && !(asksPrices && page.choosePrices) && (
        <AddRecordDialog
          kind={kind}
          page={page}
          onClose={() => void navigate(`/${kind}${search}`)}
        />
      )}
    </>
  );
}
