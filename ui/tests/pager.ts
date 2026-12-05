import { DICTIONARIES } from '../src/i18n';

const pager = DICTIONARIES.en.pager;

/** The pager's words, made from its keys in the dictionary, never typed: a test that reads them keeps working when they are reworded. */
export const pagerWords = {
  /** The button that goes to `page`. */
  goTo: (page: number) => pager.goTo.replace('{{page}}', String(page)),
  /** A phone's "more" button for `count` more rows. */
  more: (count: number) => pager.more.replace('{{count}}', String(count)),
  /** Any "more" button, whatever its count. */
  anyMore: new RegExp(`^${pager.more.replace('{{count}}', '\\d+')}$`),
  /** The range's line. */
  range: (from: number, to: number, total: number) =>
    pager.range
      .replace('{{from}}', String(from))
      .replace('{{to}}', String(to))
      .replace('{{total}}', String(total)),
};
