/** Text as it is searched: no case, no accents, `đ` as `d`, so Vietnamese is found as it is typed
 * with or without its marks. */
export const folded = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
