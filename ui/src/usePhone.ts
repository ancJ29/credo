import { useMediaQuery } from '@mantine/hooks';
import { PHONE_QUERY, WIDE_QUERY } from './design-system/tokens';

/** Whether the screen is a phone's width (below the `sm` break the frame and the stylesheets use): `PHONE_QUERY`, the tokens' one home of the query. */
export const usePhone = (): boolean => useMediaQuery(PHONE_QUERY);

/** Whether the screen is a PC's width (from the `lg` break, 1200 px: where a list is a table), as the lists' own `WIDE_QUERY` tells it. */
export const useWide = (): boolean => useMediaQuery(WIDE_QUERY);
