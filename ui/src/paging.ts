import { PAGE_SIZE, PAGE_SIZES, type PageSize } from './design-system/tokens';

/** The size an address names; anything else is the default. */
export const sizeOf = (value: string | null): PageSize =>
  PAGE_SIZES.find((size) => String(size) === value) ?? PAGE_SIZE;

/** The page an address names (from 1); anything else is the first. */
export const pageOf = (value: string | null): number => {
  const page = Number(value);
  return Number.isInteger(page) && page > 1 ? page : 1;
};

/** The page of `rows` shown: `page` (a page past the last read as the last) of `size` rows, and its rows. */
export function pageOfRows<T>(rows: readonly T[], page: number, size: number) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const at = Math.min(page, pages);
  return { page: at, rows: rows.slice((at - 1) * size, at * size) };
}

/** The groups' rows as far as the first `count` rows reach (in the groups' order), each group's title kept as given; a group with none left is dropped. */
export function groupsShown<T>(
  groups: readonly { key: string; title: string; rows: readonly T[] }[],
  count: number,
) {
  return groups.flatMap((group, at) => {
    const before = groups.slice(0, at).reduce((sum, each) => sum + each.rows.length, 0);
    const rows = group.rows.slice(0, Math.max(0, count - before));
    return rows.length === 0 ? [] : [{ ...group, rows }];
  });
}
