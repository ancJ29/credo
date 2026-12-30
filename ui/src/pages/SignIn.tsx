import type { Language } from '@credo/shared';
import { Box, Checkbox, Divider, Stack, TextInput } from '@mantine/core';
import { PasswordBox } from '../components/atoms/PasswordBox';
import { IconKey, IconLock, IconQrcode, IconUser } from '@tabler/icons-react';
import { type SubmitEvent, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Brand } from '../brand';
import { LANGUAGE_NAMES } from '../i18n';
import { ICON_SIZES } from '../design-system/tokens';
import { waitWords } from '../waitWords';
import { ActionButton } from '../components/atoms/ActionButton';
import { DoorButton } from '../components/atoms/DoorButton';
import { DoorHeading } from '../components/atoms/DoorHeading';
import { DoorCard } from '../components/organisms/DoorCard';
import { DoorPage } from '../components/organisms/DoorPage';
import { FormMessage } from '../components/molecules/FormMessage';

type Props = {
  brand: Brand;
  /** Idle, waiting on the service, the last attempt refused, or the name made to wait; and for the
   * passkey: waiting on the touch, the passkey not given, or one that opens nothing here. */
  status: 'idle' | 'busy' | 'refused' | 'wait' | 'passkeyBusy' | 'notGiven' | 'passkeyRefused';
  /** Whether the name and password form is drawn: code + password or email + password is on. While
   * it is off the door holds the remember tick and the other ways. */
  password?: boolean;
  /** Whether the company signed itself up, so that its owner signs in by her phone number: one grey
   * line under the name's box says so. Every other company's door says nothing. */
  ownerHint?: boolean;
  /** The seconds a 'wait' asks for. */
  waitSeconds?: number;
  /** What is already typed, for a mock of a half-filled form. */
  initial?: { username: string; password: string };
  /** What was typed, and whether the sign-in is kept on the device (the tick, which starts on). */
  onSubmit: (username: string, password: string, remember: boolean) => void;
  /** The passkey's press, with the tick as it stands; the button is drawn only where it is given,
   * the company having passkeys on and the options answered. */
  onPasskey?: (remember: boolean) => void;
  /** The QR button's press, drawn only where the company has the QR sign-in on; it opens the scan page. */
  onQr?: (remember: boolean) => void;
  /** The languages the company offers, and the caller's handler for a chosen one. */
  languages?: readonly Language[];
  onLanguage?: (language: Language) => void;
};

type FrameProps = {
  brand: Brand;
  /** The heading over what the card holds. */
  title: string;
  /** The languages the caller offers; the header draws a switch only when there is more than one. */
  languages?: readonly Language[];
  /** The caller's own handler for a chosen language, the one the signed-in header calls. */
  onLanguage?: (language: Language) => void;
  children: ReactNode;
};

/**
 * What a door is drawn in: the brand's colour sweeping the whole screen, the language switch in its
 * corner, and the legacy's card centred on it (the band with the logo and the name, then the title
 * and what the caller gives), with no menu, bar or header. The sign-in, the QR landing, the
 * operators' sign-in and the join page share it.
 */
export function SignInFrame({ brand, title, languages = [], onLanguage, children }: FrameProps) {
  return (
    <DoorPage
      languages={languages.map((language) => ({ language, name: LANGUAGE_NAMES[language] }))}
      onLanguage={onLanguage}
    >
      <DoorCard
        name={brand.name}
        logo={brand.logo ?? undefined}
        drawn={brand.drawn?.logo}
        formatted={brand.formattedName}
        description={brand.description}
      >
        <DoorHeading title={title} />
        <Box mt="md">{children}</Box>
      </DoorCard>
    </DoorPage>
  );
}

/** The sign-in: a username and a password in the company's card. */
export function SignIn({
  brand,
  status,
  password: passwordOn = true,
  ownerHint = false,
  waitSeconds = 0,
  initial,
  onSubmit,
  onPasskey,
  onQr,
  languages,
  onLanguage,
}: Props) {
  const { t } = useTranslation();
  const [username, setUsername] = useState(initial?.username ?? '');
  const [password, setPassword] = useState(initial?.password ?? '');
  const [remember, setRemember] = useState(true);
  /** A press was tried: an empty box says so under itself. */
  const [tried, setTried] = useState(false);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setTried(true);
    if (passwordOn && (username.trim() === '' || password === '')) return;
    onSubmit(username, password, remember);
  };

  return (
    <SignInFrame
      brand={brand}
      title={t('auth.title')}
      languages={languages}
      onLanguage={onLanguage}
    >
      {status === 'wait' && <FormMessage kind="error">{waitWords(t, waitSeconds)}</FormMessage>}
      {status === 'refused' && <FormMessage kind="error">{t('auth.refused')}</FormMessage>}
      {status === 'notGiven' && <FormMessage kind="error">{t('passkey.notGiven')}</FormMessage>}
      {status === 'passkeyRefused' && (
        <FormMessage kind="error">{t('auth.passkeyRefused')}</FormMessage>
      )}
      <form onSubmit={submit} noValidate>
        <Stack gap="lg">
          {passwordOn && (
            <>
              <TextInput
                size="md"
                label={t('auth.username')}
                description={ownerHint ? t('auth.ownerHint') : undefined}
                leftSection={<IconUser size={18} />}
                autoComplete="username"
                autoCapitalize="none"
                required
                withAsterisk={false}
                error={tried && username.trim() === '' ? t('auth.usernameNeeded') : undefined}
                value={username}
                onChange={(event) => setUsername(event.currentTarget.value)}
              />
              <PasswordBox
                door
                label={t('auth.password')}
                leftSection={<IconLock size={18} />}
                autoComplete="current-password"
                required
                withAsterisk={false}
                error={tried && password === '' ? t('auth.passwordNeeded') : undefined}
                value={password}
                onChange={(event) => setPassword(event.currentTarget.value)}
              />
            </>
          )}
          <Checkbox
            label={t('auth.remember')}
            checked={remember}
            onChange={(event) => setRemember(event.currentTarget.checked)}
          />
          {passwordOn && (
            <DoorButton submit busy={status === 'busy'}>
              {t('auth.submit')}
            </DoorButton>
          )}
          {passwordOn && (onPasskey || onQr) && <Divider label={t('auth.or')} />}
          {onPasskey && (
            <ActionButton
              meaning="other"
              wide
              busy={status === 'passkeyBusy'}
              icon={<IconKey size={ICON_SIZES.button} />}
              onClick={() => onPasskey(remember)}
            >
              {t('auth.passkey')}
            </ActionButton>
          )}
          {onQr && (
            <ActionButton
              meaning="other"
              wide
              icon={<IconQrcode size={ICON_SIZES.button} />}
              onClick={() => onQr(remember)}
            >
              {t('qrScan.button')}
            </ActionButton>
          )}
        </Stack>
      </form>
    </SignInFrame>
  );
}
