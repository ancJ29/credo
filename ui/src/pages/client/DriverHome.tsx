import { useTranslation } from 'react-i18next';
import { HomeMine, HomeNoNotes, useHomeMine } from '../../parts/HomeMine';
import { PageShell } from '../../parts/PageShell';
import type { PageProps } from '../../page';

/** A driver's home: their own deliveries alone (the next note, the others, what was delivered, the cash to hand in, the close), never the orders and never another driver's day, whatever else their rights allow. With none, it says so. */
export function DriverHome(page: PageProps) {
  const { t } = useTranslation();
  const mine = useHomeMine(page);
  return (
    <PageShell title={t('nav.home')} level="list" status="ready">
      {mine.nothing ? <HomeNoNotes mine={mine} /> : <HomeMine page={page} mine={mine} />}
    </PageShell>
  );
}
