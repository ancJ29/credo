import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { PasswordBox } from '../components/atoms/PasswordBox';
import { SAMPLES, useLanguage } from './samples';

/** A password box with the sign-in's label, empty or holding a typed secret, and refused. */
function Box({ filled, refused }: { filled?: boolean; refused?: boolean }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Stack w={394} maw="100%">
      <PasswordBox
        label={t('auth.password')}
        defaultValue={filled ? words.secretValue : undefined}
        error={refused ? t('auth.refused') : undefined}
      />
    </Stack>
  );
}

export const PasswordBoxStates: { name: string; node: React.ReactNode }[] = [
  { name: 'Empty', node: <Box /> },
  { name: 'Typed, hidden until the eye is pressed', node: <Box filled /> },
  { name: 'Refused', node: <Box filled refused /> },
];
