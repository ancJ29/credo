import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { PageState } from '../../components/organisms/PageState';
import { PageShell } from '../../parts/PageShell';

/** A section nothing is built for yet: its name as the title, and the empty state of a page that holds nothing yet, its bold title saying it is coming. */
export function SoonPage({ label }: { label: ParseKeys }) {
  const { t } = useTranslation();
  return (
    <PageShell title={t(label)} level="list" status="ready">
      <PageState state="empty" title={t('operator.soon')} />
    </PageShell>
  );
}
