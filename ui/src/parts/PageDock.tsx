import { useInRouterContext, useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { HOME_PATH, type Page } from '../nav';
import { RecordDock } from '../components/organisms/RecordDock';
import { IconHome } from '@tabler/icons-react';

/** The back press of a record page inside the app: the browser's back where the person came from inside the app (the router's first entry has the key `default`: a link opened from elsewhere, a reload), else the page's own way back (`back`: its day, the range kept) or, where it has none, the kind's list. */
function InAppDock({ kind, back }: { kind: Page; back: string | undefined }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { key } = useLocation();
  return (
    <RecordDock
      back={t('dock.back')}
      onBack={() => void (key === 'default' ? navigate(back ?? kind.path) : navigate(-1))}
      list={{ to: kind.path, label: t(kind.label), icon: kind.icon }}
      home={{ to: HOME_PATH, label: t('dock.home'), icon: IconHome }}
    />
  );
}

/** The dock a record page of `kind` draws on a phone: its list is the kind's menu page, the one table the bottom bar reads. Drawn outside the app's router (the gallery), its back goes nowhere and the stops are plain links. */
export function PageDock({ kind, back }: { kind: Page; back?: string }) {
  const { t } = useTranslation();
  if (useInRouterContext()) return <InAppDock kind={kind} back={back} />;
  return (
    <RecordDock
      back={t('dock.back')}
      onBack={() => undefined}
      list={{ to: kind.path, label: t(kind.label), icon: kind.icon }}
      home={{ to: HOME_PATH, label: t('dock.home'), icon: IconHome }}
    />
  );
}
