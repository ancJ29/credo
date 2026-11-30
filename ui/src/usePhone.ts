import { useMediaQuery } from '@mantine/hooks';
import { PHONE_QUERY } from './design-system/tokens';

/** Whether the screen is a phone's width (below the `sm` break the frame and the stylesheets use): `PHONE_QUERY`, the tokens' one home of the query. */
export const usePhone = (): boolean => useMediaQuery(PHONE_QUERY);
