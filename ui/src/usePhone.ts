import { PHONE_QUERY } from './design-system/tokens';
import { useMatches } from './useMatches';

/** Whether the screen is a phone's width (below the `sm` break the frame and the stylesheets use): `PHONE_QUERY`, the tokens' one home of the query, asked of the window the app is drawn in, at the first draw. */
export const usePhone = (): boolean => useMatches(null, PHONE_QUERY);
