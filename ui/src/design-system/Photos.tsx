import { avatarLetters } from '@credo/shared';
import { FileButton, Group, Image, Paper, Stack, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { PhotoPreview } from '../components/molecules/PhotoPreview';
import { QrCode } from '../components/atoms/QrCode';
import { NOTHING, SAMPLES, useLanguage } from './samples';
import { shownDay } from '../day';
import { SPACING, TYPE } from './tokens';

/** A plain picture for a photo sample, no real person's or company's. */
export const PICTURE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' fill='lightgray'/%3E%3Cpath d='M6 34 20 6l14 28z' fill='teal'/%3E%3C/svg%3E";

/** An invented white mark for the sample logo for the coloured header, drawn on a coloured ground: no real company's. */
export const PICTURE_ON_COLOUR =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 3 21 20H3z' fill='white'/%3E%3Cpath d='M12 11l3 6H9z' fill='lightgray'/%3E%3C/svg%3E";

/** What the sign-in QR code carries in the sample: a link, never a real one. */
export const SIGN_IN_LINK = 'https://an-phat.example/login?qr=a.b';

/** The photos and the QR code as the screens draw them, worded by the dictionary where a screen says it. */
export const PhotoStates: { name: string; node: ReactNode }[] = [
  { name: 'A person’s photo', node: <PersonPhoto /> },
  { name: 'A delivery’s proof', node: <DeliveryProof /> },
  { name: 'A delivery’s proof, sent from a file', node: <DeliveryProof file /> },
  { name: 'A company’s logo', node: <CompanyLogo /> },
  { name: 'The sign-in QR code', node: <SignInQr /> },
];

/** What the photo dialog holds: the picture as it will be kept, the large picture and the small circle, with the button that chooses another and its hint. */
function PersonPhoto() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Stack gap="sm" align="flex-start">
      <PhotoPreview name={words.person} letters={avatarLetters(words.person)} photo={PICTURE} />
      <FileButton accept="image/*" onChange={NOTHING}>
        {(props) => (
          <ActionButton meaning="other" onClick={props.onClick}>
            {t('person.photoChoose')}
          </ActionButton>
        )}
      </FileButton>
      <Text size="xs" c="dimmed">
        {t('person.photoHint')}
      </Text>
    </Stack>
  );
}

/** A delivery's proof, the picture the driver took, under its title in a panel. */
function DeliveryProof({ file }: { file?: true }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <Paper withBorder p={SPACING.md} maw={320}>
      <Stack gap="sm">
        <Title order={3}>{t('orders.proofTitle')}</Title>
        <Stack gap="xs">
          <Image src={PICTURE} alt={t('orders.proofAlt')} radius="md" />
          <Text {...TYPE.caption}>
            {t(file ? 'orders.proofTakenFile' : 'orders.proofTaken', {
              name: SAMPLES[language].people[0].name,
              time: '10:42',
              day: shownDay('2026-12-16', language),
            })}
          </Text>
        </Stack>
      </Stack>
    </Paper>
  );
}

/** A company's logo at 48, kept whole, with the button that chooses another. */
function CompanyLogo() {
  const { t } = useTranslation();
  return (
    <Group>
      <Image src={PICTURE} alt="" h={48} w={48} fit="contain" />
      <FileButton accept="image/*" onChange={NOTHING}>
        {(props) => (
          <ActionButton meaning="other" onClick={props.onClick}>
            {t('settings.logoChoose')}
          </ActionButton>
        )}
      </FileButton>
    </Group>
  );
}

/** The sign-in QR code a person shows a phone, named for a screen reader. */
function SignInQr() {
  const { t } = useTranslation();
  return <QrCode value={SIGN_IN_LINK} label={t('person.qrImage')} />;
}
