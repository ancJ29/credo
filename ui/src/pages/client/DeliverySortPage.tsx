import type { FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import type { PageProps } from '../../page';
import { PageShell } from '../../parts/PageShell';

/** The sort mode (`/deliveries/sort?driver=&day=`, `sortAddress`): a driver, then a day, then that driver's stops put
 * in order. */
export const DeliverySortPage: FunctionComponent<PageProps> = () => {
  const { t } = useTranslation();
  return (
    <PageShell title={t('stops.sort')} status="ready">
      {null}
    </PageShell>
  );
};
