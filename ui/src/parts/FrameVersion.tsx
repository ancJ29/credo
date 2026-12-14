import { useTranslation } from 'react-i18next';
import { shortBuild } from '../build';
import { BuildVersion } from '../components/atoms/BuildVersion';

/** The running version at the foot of the user's menu and of More: "Phiên bản" and the commit's first seven characters, a press copying the whole commit. */
export function FrameVersion({ build }: { build: string }) {
  const { t } = useTranslation();
  return (
    <BuildVersion
      value={build}
      label={t('user.version', { commit: shortBuild(build) })}
      copied={t('operator.copied')}
    />
  );
}
