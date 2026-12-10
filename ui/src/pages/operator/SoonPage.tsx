import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { PageShell } from '../../parts/PageShell';

/** A section nothing is built for yet: its name, and that it is coming, as the subtitle. */
export function SoonPage({ label }: { label: ParseKeys }) {
  const { t } = useTranslation();
  return (
    <PageShell title={t(label)} level="list" subtitle={t('operator.soon')} status="ready">
      {null}
    </PageShell>
  );
}
