import { Stack } from '@mantine/core';
import type { ComponentProps } from 'react';
import { BackLink } from '../components/atoms/BackLink';
import { PageState } from '../components/organisms/PageState';

/** An order's or a delivery's page whose address names none its day holds, or, on the driver's own page, one that is
 * another driver's: the way back and the words that say so. */
export function NotThere({
  back,
  children,
}: {
  back: ComponentProps<typeof BackLink>;
  children: string;
}) {
  return (
    <Stack gap="lg">
      <BackLink {...back} />
      <PageState state="notFound">{children}</PageState>
    </Stack>
  );
}
