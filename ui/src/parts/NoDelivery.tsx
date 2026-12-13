import { Stack } from '@mantine/core';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { BackLink } from '../components/atoms/BackLink';
import { PageState } from '../components/organisms/PageState';

/** A delivery's page whose address names none the day holds, or, on the driver's own page, one that is another
 * driver's: the way back and the words that say so. */
export function NoDelivery({ back }: { back: ComponentProps<typeof BackLink> }) {
  const { t } = useTranslation();
  return (
    <Stack gap="lg">
      <BackLink {...back} />
      <PageState state="notFound">{t('orders.requestNotThere')}</PageState>
    </Stack>
  );
}
