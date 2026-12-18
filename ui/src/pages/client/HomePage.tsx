import { useTranslation } from 'react-i18next';
import { PageState } from '../../components/organisms/PageState';
import { PageShell } from '../../parts/PageShell';

/** The home page, where a person lands after signing in: blank for now, a page that holds nothing yet (rule 43), its one grey line saying so; the company's own blocks come later. */
export function HomePage() {
  const { t } = useTranslation();
  return (
    <PageShell title={t('nav.home')} level="list" status="ready">
      <PageState state="empty">{t('home.soon')}</PageState>
    </PageShell>
  );
}
