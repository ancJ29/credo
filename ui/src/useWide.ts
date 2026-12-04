import { WIDE_QUERY } from './design-system/tokens';
import { useMatches } from './useMatches';

/** Whether the screen is a PC's width (from 1200, where a list is drawn as a table under headings): `WIDE_QUERY`, the tokens' one home of the query, asked of the window the app is drawn in, at the first draw. */
export const useWide = (): boolean => useMatches(null, WIDE_QUERY);
