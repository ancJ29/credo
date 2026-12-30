import { useTranslation } from 'react-i18next';
import { builtAtOf, shortBuild } from '../build';
import { BuildVersion } from '../components/atoms/BuildVersion';
import { momentOf } from '../day';
import type { Language } from '@credo/shared';

/** The running version at the foot of the user's menu and of More: "Phiên bản", the commit's first seven characters and, where the page says one, when it was built; a press copies the whole commit. `builtAt` is the page's own unless it is given. */
export function FrameVersion({
  build,
  builtAt = builtAtOf(document),
}: {
  build: string;
  builtAt?: number | null;
}) {
  const { t, i18n } = useTranslation();
  const version = t('user.version', { commit: shortBuild(build) });
  return (
    <BuildVersion
      value={build}
      label={
        builtAt === null ? version : `${version} · ${momentOf(builtAt, i18n.language as Language)}`
      }
      copied={t('operator.copied')}
    />
  );
}
