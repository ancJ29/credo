import { PAGE_SIZE, PAGE_SIZES, type PageSize } from './design-system/tokens';

/** The size an address names; anything else is the default. */
export const sizeOf = (value: string | null): PageSize =>
  PAGE_SIZES.find((size) => String(size) === value) ?? PAGE_SIZE;

/** The page an address names (from 1); anything else is the first. */
export const pageOf = (value: string | null): number => {
  const page = Number(value);
  return Number.isInteger(page) && page > 1 ? page : 1;
};
