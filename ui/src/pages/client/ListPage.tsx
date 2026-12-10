import { can, type Language } from '@credo/shared';
import { Stack } from '@mantine/core';
import { ActionRow } from '../../components/atoms/ActionRow';
import { SearchBox } from '../../components/atoms/SearchBox';
import { FilterBar } from '../../components/molecules/FilterBar';
import { Pager } from '../../components/molecules/Pager';
import { ListHead } from '../../components/organisms/ListHead';
import { PageState } from '../../components/organisms/PageState';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { FormMessage } from '../../components/molecules/FormMessage';
import { cellsOf, type ColumnKey, LISTS, type ListKind } from '../../listSheet';
import { useCopy } from '../../copies';
import { holdsTyped, searchSetup } from '../../listSearch';
import { pageOfRows } from '../../paging';
import { useListState } from '../../useListState';
import type { PageProps } from '../../page';
import { CopyAge } from '../../parts/CopyAge';
import { ListTable } from '../../parts/ListTable';
import { PageShell } from '../../parts/PageShell';
import { useMoreWay } from '../../frame/moreWay';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ListTitleRow } from '../../parts/ListTitleRow';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';

/**
 * The company's customers or products as the browser's copy of the list holds them, in code order,
 * drawn at once. From 768 the toolbar shows its age with a way to check it now, the root's way to
 * import more from Excel (a PC's act, drawn from 1200) and an Add for whoever may add the kind (`canCreate`); on a phone a pull checks it, its age shows only when it tells
 * something, no import is drawn and the Add is the title row's "+". Whoever may see the kind has these pages (the root alone imports), and the
 * BFF checks the same on every call. A price is shown as the language writes a number.
 */
export function ListPage({ kind, ...page }: PageProps & { kind: ListKind }) {
  // One component answers both routes, and `useListState` hears only the address's query: keyed by its kind, each list opens with its own words, box and kept state.
  return <KindPage key={kind} kind={kind} {...page} />;
}

function KindPage({ kind, ...page }: PageProps & { kind: ListKind }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const list = LISTS[kind];
  const loaded = useCopy(kind, page);
  // A record just deleted from its page: said once above the list.
  const deleted = (useLocation().state as { deleted?: unknown } | null)?.deleted;
  const all = loaded.data ? cellsOf(kind, loaded.data, language) : [];
  const onPhone = usePhone();
  // The customers' and the products' lists are opened by a row of the More page where the bar has no room for them.
  const more = useMoreWay();
  const { criteria, typed, setTyped, setSearchOpen, searching, narrow, rowsShown, showMore } =
    useListState(searchSetup(page.lists, kind));
  // Every typed word among the cells the list searches (each kind's cells hold every column it searches), a phone also by its digits.
  const searched = list.searched as readonly ColumnKey[];
  const found = all.filter((row) =>
    holdsTyped(
      criteria.q,
      searched.map((key) => row[key] as string),
      searched.includes('phone') ? (row.phone as string) : '',
    ),
  );
  // From a tablet's width a page of `size` rows; on a phone the first rows, more at each press of "more".
  const { page: at, rows: pageRows } = pageOfRows(found, criteria.page, criteria.size);
  const drawn = onPhone ? found.slice(0, rowsShown) : pageRows;
  // No record yet: the empty state alone, with no search and no pager.
  const nobody = loaded.data !== null && all.length === 0;
  // "Bỏ lọc" empties the words and closes a phone's box.
  const clearNarrowing = () => {
    setTyped('');
    setSearchOpen(false);
    narrow({ q: '' });
  };
  const mayAdd = can(page.user, `${kind}.canCreate`);
  // A pull checks the copy: its mark stays until the check ends.
  const pullMark = usePullMark(() => loaded.check(), onPhone, t('common.copyRefresh'));
  const body =
    all.length === 0 ? (
      <PageState state="empty">{t(`lists.${kind}.empty`)}</PageState>
    ) : found.length === 0 ? (
      <PageState
        state="empty"
        add={
          // From a tablet's width the bar's filter-off icon is the one "Bỏ lọc" in view.
          onPhone ? (
            <ActionButton meaning="other" onClick={clearNarrowing}>
              {t('staff.filtersClear')}
            </ActionButton>
          ) : undefined
        }
      >
        {t(`lists.${kind}.noMatch`)}
      </PageState>
    ) : (
      <ListTable kind={kind} shown={list.shown} rows={drawn} language={language} />
    );
  const add = mayAdd ? { label: t(`lists.${kind}.newButton`), to: `/${kind}/new` } : undefined;
  const pager = found.length > 0 && (
    <Pager
      total={found.length}
      page={at}
      pageSize={criteria.size}
      shown={rowsShown}
      onPage={(next) => narrow({ page: next })}
      onSize={(size) => narrow({ size })}
      onMore={showMore}
    />
  );

  return (
    <PageShell
      title={t(`nav.${kind}`)}
      status={loaded.status}
      onRetry={loaded.reload}
      head={
        onPhone ? (
          nobody ? (
            <ListTitleRow title={t(`nav.${kind}`)} add={add} back={more} />
          ) : (
            <ListHead
              title={t(`nav.${kind}`)}
              searching={searching}
              onSearching={setSearchOpen}
              typed={typed}
              onType={setTyped}
              onSearch={(q) => narrow({ q })}
              words={{
                open: t(`lists.${kind}.searchOpen`),
                box: t('staff.search'),
                hint: t(`lists.${kind}.searchPlaceholder`),
                cancel: t('parts.cancel'),
              }}
              add={add}
              back={more}
            />
          )
        ) : undefined
      }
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
            <ActionButton meaning="main" to={`/${kind}/new`}>
              {t(`lists.${kind}.newButton`)}
            </ActionButton>
          )}
        </ActionRow>
      }
    >
      {typeof deleted === 'string' && (
        <FormMessage kind="saved">{t('lists.deleted', { name: deleted })}</FormMessage>
      )}
      {onPhone ? (
        <Stack gap="xs">
          {pullMark}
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
      ) : (
        <>
          {!nobody && (
            <FilterBar
              search={
                <SearchBox
                  label={t('staff.search')}
                  hint={t(`lists.${kind}.searchPlaceholder`)}
                  typed={typed}
                  onType={setTyped}
                  onSearch={(q) => narrow({ q })}
                  clear={t('staff.searchClear')}
                />
              }
              filters={[]}
              clear={criteria.q.trim() !== '' ? clearNarrowing : undefined}
            />
          )}
          {body}
          {pager}
        </>
      )}
    </PageShell>
  );
}
