import { useMediaQuery } from '@mantine/hooks';
import { WIDE_QUERY } from './design-system/tokens';

/** Whether the screen is a PC's width (from 1200, where a list is drawn as a table under headings): `WIDE_QUERY`, the tokens' one home of the query. */
export const useWide = (): boolean => useMediaQuery(WIDE_QUERY);
