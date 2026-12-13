import { Stack, Text, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { CREDO_BRAND } from '../../brand';
import { ActionButton } from '../../components/atoms/ActionButton';
import { DoorCard } from '../../components/organisms/DoorCard';
import { DoorPage } from '../../components/organisms/DoorPage';

/** What the phone that made a sign-up shows when credo did not open the company: one sentence, and the way to sign up again. Nobody else ever sees it. */
export function RefusedSignUp({ onAgain }: { onAgain: () => void }) {
  const { t } = useTranslation();
  return (
    <DoorPage>
      <DoorCard name={CREDO_BRAND.name}>
        <Stack gap="md">
          <Title order={2} size="h4">
            {t('signUp.refusedTitle')}
          </Title>
          <Text>{t('signUp.refusedText')}</Text>
          <ActionButton meaning="main" onClick={onAgain}>
            {t('signUp.again')}
          </ActionButton>
        </Stack>
      </DoorCard>
    </DoorPage>
  );
}
