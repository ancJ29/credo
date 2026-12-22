import type { Language } from '@credo/shared';
import { Stack } from '@mantine/core';
import { PageState } from '../../components/organisms/PageState';
import { useTranslation } from 'react-i18next';
import type { Brand } from '../../brand';
import { SignInFrame } from '../SignIn';
import { ActionButton } from '../../components/atoms/ActionButton';
import { Caption } from '../../components/atoms/Caption';

type Props = {
  brand: Brand;
  /** Which of the two one-time links opened the page: a QR code's (the default) or the owner's invitation. */
  kind?: 'qr' | 'invite';
  /** Waiting on the BFF, or the code was refused: used before, or past its time. An invitation first
   * `ask`s: opening it spent nothing, and only its button signs in. */
  status: 'ask' | 'busy' | 'refused';
  /** The invitation's button. */
  onEnter?: () => void;
  /** Leaves the refused code for the password sign-in. */
  onPassword: () => void;
  /** The languages offered, and the caller's handler for a chosen one. */
  languages?: readonly Language[];
  onLanguage?: (language: Language) => void;
};

/** What a phone shows while a QR code's link signs it in, and when the code is refused: the company's
 * name, and for a refusal what to do next. */
export function QrLanding({
  brand,
  kind = 'qr',
  status,
  onEnter,
  onPassword,
  languages,
  onLanguage,
}: Props) {
  const { t } = useTranslation();
  const refused = status === 'refused';
  const invite = kind === 'invite';
  const title = refused
    ? t(invite ? 'inviteSignIn.refusedTitle' : 'qrSignIn.refusedTitle')
    : status === 'ask'
      ? t('inviteSignIn.title', { company: brand.name })
      : t('qrSignIn.busyTitle');
  return (
    <SignInFrame brand={brand} title={title} languages={languages} onLanguage={onLanguage}>
      <Stack gap="md" align="center" ta="center" role="status">
        {status === 'ask' ? (
          <>
            <Caption>{t('inviteSignIn.text')}</Caption>
            <ActionButton meaning="main" onClick={onEnter}>
              {t('inviteSignIn.enter')}
            </ActionButton>
          </>
        ) : refused ? (
          <>
            <Caption>{t(invite ? 'inviteSignIn.refusedText' : 'qrSignIn.refusedText')}</Caption>
            <ActionButton meaning="main" onClick={onPassword}>
              {t('qrSignIn.password')}
            </ActionButton>
          </>
        ) : (
          <>
            <PageState state="loading" />
            <Caption>{t('qrSignIn.busyText')}</Caption>
          </>
        )}
      </Stack>
    </SignInFrame>
  );
}
