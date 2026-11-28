import { useMediaQuery } from '@mantine/hooks';

/** Whether the screen is a phone's width (below the `sm` break the frame and the stylesheets use): the one home of the query. */
export const usePhone = (): boolean => useMediaQuery('(max-width: 47.99em)');
