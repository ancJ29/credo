import { type Language, LANGUAGES } from '@credo/shared';
import { IconFingerprint } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CREDO_BRAND, CREDO_DRAWN } from '../brand';
import { OPERATOR_PAGES } from '../operatorNav';
import { type OutsideAddresses, outsideLinks } from '../outsideLinks';
import { Shell } from './Shell';

type Props = {
  /** Who is signed in, shown in the header. */
  name: string;
  /** Whether the PC's side menu shows at first, and the way to tell the device of a change. */
  shown?: boolean;
  onShown?: (shown: boolean) => void;
  onLanguage: (language: Language) => void;
  onSignOut: () => void;
  /** The commit the app was built from, said at the foot of the user's menu and of More. */
  build?: string;
  /** The addresses of the walks page and the docs site, linked beside the passkeys. */
  outside?: OutsideAddresses;
  children: ReactNode;
};

/** The operator's signed-in frame: the client's shell in credo's name, a badge saying whose door
 * this is, the operator's five sections in the menu, the language in the header, and their passkeys and
 * sign-out in the user's menu and in More. */
export function OperatorPage({
  name,
  shown,
  onShown,
  onLanguage,
  onSignOut,
  build,
  outside,
  children,
}: Props) {
  const { t } = useTranslation();
  return (
    <Shell
      brand={{ ...CREDO_BRAND, drawn: CREDO_DRAWN }}
      badge={t('operator.badge')}
      user={name}
      pages={OPERATOR_PAGES}
      languages={LANGUAGES}
      onLanguage={onLanguage}
      onSignOut={onSignOut}
      menuLinks={[
        { to: '/operator/passkeys', label: t('passkey.menu'), icon: IconFingerprint },
        ...outsideLinks(outside, { walks: t('operator.walksLink'), docs: t('operator.docsLink') }),
      ]}
      build={build}
      morePath="/operator/more"
      shown={shown}
      onShown={onShown}
    >
      {children}
    </Shell>
  );
}
