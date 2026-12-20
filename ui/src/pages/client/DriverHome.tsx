import { useTranslation } from 'react-i18next';
import { HomeMine } from '../../parts/HomeMine';
import { PageShell } from '../../parts/PageShell';
import type { PageProps } from '../../page';
import { useCarried } from '../../sees';

/** A driver's home: their own deliveries alone (the next note, the others, what was delivered, the cash to hand in, the close), never the orders and never another driver's day, whatever else their rights allow. */
export function DriverHome(page: PageProps) {
  const { t } = useTranslation();
  const carried = useCarried(page);
  return (
    <PageShell title={t('nav.home')} level="list" status="ready">
      <HomeMine page={page} carried={carried} always />
    </PageShell>
  );
}
