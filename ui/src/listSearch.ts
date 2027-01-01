import type { ComboboxItem, OptionsFilter } from '@mantine/core';
import { folded, normalisePhone } from '@credo/shared';
import { readState, textOf, writeState } from './addressState';
import { PAGE_SIZE, type PageSize } from './design-system/tokens';
import type { KeptList, ListKeep } from './listKeep';
import { pageOf, sizeOf } from './paging';
import type { ListStateSetup } from './useListState';

/** What narrows the customers', the products' and the orders' lists: the typed words, the page shown (from a tablet's width), the rows a page holds and the sort of the name (`up` A to Z, `down` Z to A, none the list's own order; only the customers' list draws it). */
export type SearchCriteria = {
  q: string;
  page: number;
  size: PageSize;
  sort: 'up' | 'down' | null;
};

/** The criteria an address holds in its `f` (the staff list's keys: `q` the words, `g` the page, `z` the size, `o` the sort, `name` or `-name`); anything it does not name, or an `f` that is not a state, is not set. */
export function searchCriteriaOf(params: URLSearchParams): SearchCriteria {
  const state = readState(params);
  return {
    q: textOf(state.q) ?? '',
    page: pageOf(String(state.g)),
    size: sizeOf(String(state.z)),
    sort: state.o === 'name' ? 'up' : state.o === '-name' ? 'down' : null,
  };
}

/** The address for criteria: one `f` holding what is set, so a list with nothing set has a bare address. */
export function searchParamsOf(criteria: SearchCriteria): URLSearchParams {
  const state: Record<string, unknown> = {};
  if (criteria.q) state.q = criteria.q;
  if (criteria.page > 1) state.g = criteria.page;
  if (criteria.size !== PAGE_SIZE) state.z = criteria.size;
  if (criteria.sort) state.o = criteria.sort === 'down' ? '-name' : 'name';
  return writeState(state);
}

/** The state an address holds, as `f` holds it: `{}` where nothing is set. */
export const searchStateOf = (params: URLSearchParams) =>
  readState(searchParamsOf(searchCriteriaOf(params)));

/** What `useListState` takes for a list that is narrowed by words and paged alone. */
export const searchSetup = (
  keep: ListKeep | undefined,
  list: KeptList,
): ListStateSetup<SearchCriteria> => ({
  keep,
  list,
  criteriaOf: searchCriteriaOf,
  paramsOf: searchParamsOf,
  stateOf: searchStateOf,
});

/** Whether every word typed is among the `words` shown (folded: no case, no accents) or, for a word that reads as a phone, among the digits of `phone` in any typed form: "0912 345", "0912-345" and "+84912" all match. */
export function holdsTyped(typed: string, words: readonly string[], phone: string): boolean {
  // Nothing typed keeps every row, with no row's words folded.
  if (typed.trim() === '') return true;
  const text = folded(words.join(' '));
  const own = normalisePhone(phone);
  const typedWords = folded(typed).split(/\s+/).filter(Boolean);
  // A phone typed in groups ("0908 220 004") is one phone: it finds by the phone alone, never an order number that holds a group.
  if (typedWords.length > 1 && typedWords.every((word) => /^[+()\-.\d]+$/.test(word))) {
    const joined = normalisePhone(typedWords.join(''));
    return joined !== '' && own.includes(joined);
  }
  return typedWords.every((word) => {
    const digits = /^[+()\-.\d]+$/.test(word) ? normalisePhone(word) : '';
    return text.includes(word) || (digits !== '' && own.includes(digits));
  });
}

/** How a searched `Select` or `MultiSelect` finds its options (the theme gives it to every one): `holdsTyped` over the words the option shows and over the `phone` of a choice that carries one; an option with no phone is also found by every typed word among its own, so that one of digits and dashes ("40 - 41") is not read as a phone. No box of the app groups its options. */
export const typedOptions: OptionsFilter = ({ options, search }) =>
  (options as (ComboboxItem & { phone?: string })[]).filter(({ label, phone = '' }) => {
    if (holdsTyped(search, [label], phone)) return true;
    const text = folded(label);
    return (
      phone === '' &&
      folded(search)
        .split(/\s+/)
        .every((word) => text.includes(word))
    );
  });

/** The rows found, those whose name or code (`named`) holds every word typed before those found by the rest, such as a phone; each group in the order given. */
export function namedFirst<Row>(
  typed: string,
  rows: readonly Row[],
  named: (row: Row) => readonly string[],
): Row[] {
  const byName: Row[] = [];
  const byRest: Row[] = [];
  for (const row of rows) (holdsTyped(typed, named(row), '') ? byName : byRest).push(row);
  return [...byName, ...byRest];
}
