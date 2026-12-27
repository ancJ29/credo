import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { ActionButton } from '../components/atoms/ActionButton';
import { SearchBox } from '../components/atoms/SearchBox';
import { type BarFilter, FilterBar } from '../components/molecules/FilterBar';
import { Pager } from '../components/molecules/Pager';
import { PageState } from '../components/organisms/PageState';
import type { PageSize } from '../design-system/tokens';

/** What every list's criteria hold. */
type Base = { q: string; page: number; size: PageSize };

/** What a list gives the part: the return of `useListState`, as far as the part reads it. */
export type ListFeed<C extends Base> = {
  criteria: C;
  typed: string;
  setTyped: (typed: string) => void;
  narrow: (next: Partial<C>) => void;
  rowsShown: number;
  showMore: () => void;
};

/** The words of one list: its search box's name and hint, the box's clear, "Bỏ lọc" and the no-match line. */
export type ListNarrowingWords = {
  search: string;
  hint: string;
  searchClear: string;
  clear: string;
  noMatch: string;
  /** The no-match line of a search alone, where the list says more than the words searched. */
  noMatchSearch?: string;
};

/**
 * What every list draws of its narrowing, once: the search box and the bar that holds it (the filters beside it and the clear that goes while nothing narrows), the pager (its range shown for one page while a search or a filter narrows) and the no-match block (the clear button on a phone, where the bar's icon is not drawn). It is fed by the list's own state and words, so the staff list, the customers, the products and the orders cannot drift apart. `narrowed` says whether anything narrows (the typed words alone, unless the list has filters of its own), `filtered` whether a filter does (the no-match block then speaks of the filters; else it says the words searched, with "Bỏ tìm kiếm"), `alsoCleared` the criteria "Bỏ lọc" empties besides the words.
 */
export function useListNarrowing<C extends Base>({
  list,
  words,
  phone,
  narrowed = list.criteria.q.trim() !== '',
  alsoCleared,
  filtered = false,
}: {
  list: ListFeed<C>;
  words: ListNarrowingWords;
  phone: boolean;
  narrowed?: boolean;
  alsoCleared?: Partial<C>;
  filtered?: boolean;
}) {
  const { t } = useTranslation();
  const { criteria, typed, setTyped, narrow, rowsShown, showMore } = list;
  const location = useLocation();
  // "Bỏ lọc", the bar's and the no-match block's alike: the words go and the filters in `alsoCleared`.
  const patch = (next: Partial<Base>) => narrow(next as Partial<C>);
  const clear = () => {
    setTyped('');
    narrow({ q: '', ...alsoCleared } as Partial<C>);
  };
  // "Bỏ tìm kiếm": the words alone go, every filter stays.
  const clearSearch = () => {
    setTyped('');
    narrow({ q: '' } as Partial<C>);
  };
  // The words alone leave nothing: they are said, and the way out is "Bỏ tìm kiếm".
  const typedWords = criteria.q.trim();
  const searchOnly = typedWords !== '' && !filtered;
  const searched = searchOnly
    ? (words.noMatchSearch ?? t('staff.noMatchSearch', { q: typedWords }))
    : undefined;
  const searchBox = (
    <SearchBox
      label={words.search}
      hint={words.hint}
      typed={typed}
      onType={setTyped}
      onSearch={(q) => patch({ q })}
      clear={words.searchClear}
    />
  );
  return {
    clear,
    clearSearch,
    searchBox,
    /** The bar above a list from a tablet's width: the search, the filters, the button that chooses the table's columns where the list gives it (drawn from a PC's width), the link icon where the list asks for it (`linked`, from a tablet's width; it copies the address the router holds, narrowing and days included), the clear while something narrows. */
    bar: (filters: BarFilter[] = [], columns?: ReactNode, linked = false) => (
      <FilterBar
        search={searchBox}
        filters={filters}
        columns={columns}
        link={
          linked
            ? () => `${window.location.origin}${location.pathname}${location.search}`
            : undefined
        }
        clear={narrowed ? clear : undefined}
      />
    ),
    /** What the list says when its search or filters leave nothing; from a tablet's width the bar's icon is the one "Bỏ lọc" in view. */
    noMatch: (
      <PageState
        state="empty"
        title={phone ? searched : undefined}
        add={
          phone ? (
            <ActionButton meaning="other" onClick={searchOnly ? clearSearch : clear}>
              {searchOnly ? t('staff.searchOff') : words.clear}
            </ActionButton>
          ) : undefined
        }
      >
        {phone && searchOnly ? undefined : (searched ?? words.noMatch)}
      </PageState>
    ),
    /** The pager over `total` found rows, `at` the page shown. */
    pager: (total: number, at: number) => (
      <Pager
        total={total}
        page={at}
        pageSize={criteria.size}
        shown={rowsShown}
        onPage={(next) => patch({ page: next })}
        onSize={(size) => patch({ size })}
        onMore={showMore}
        narrowed={narrowed}
      />
    ),
  };
}
