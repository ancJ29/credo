import { IconFingerprint, IconKey, IconUserCircle } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import type { MenuPage } from '../nav';

/** A link of the user's own in the user's menu and in More: a page of the app (`to`), or another site (`href`, opened in a new tab). */
export type FrameLink = { label: string; icon?: MenuPage['icon']; to?: string; href?: string };

/** The person's own links as the frame lists them: the profile (`profile`, listed first where the app gives its page) and the password and the passkeys (`own`), each only where the app gives its page. */
export function ownLinks(
  t: TFunction,
  paths: { profilePath?: string; passwordPath?: string; passkeyPath?: string },
): { profile: FrameLink[]; own: FrameLink[] } {
  const link = (to: string | undefined, label: string, icon: MenuPage['icon']): FrameLink[] =>
    to === undefined ? [] : [{ to, label, icon }];
  return {
    profile: link(paths.profilePath, t('user.profile'), IconUserCircle),
    own: [
      ...link(paths.passwordPath, t('user.password'), IconKey),
      ...link(paths.passkeyPath, t('user.passkey'), IconFingerprint),
    ],
  };
}
