import { Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { CREDO_BRAND } from '../../brand';
import { ActionButton } from '../../components/atoms/ActionButton';
import { DoorHeading } from '../../components/atoms/DoorHeading';
import { DoorCard } from '../../components/organisms/DoorCard';
import { DoorPage } from '../../components/organisms/DoorPage';

/**
 * A company that signed itself up and waits for a credo operator's approval: its address says so, in
 * credo's own colour and name, and says what happens next: Credo calls, then sends the sign-in details.
 * Nothing signs in by itself and nothing asks again; "Open the sign-in page" reads the address once
 * more, for the owner who has the details in hand.
 */
export function WaitingClient({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <DoorPage>
      <DoorCard name={CREDO_BRAND.name}>
        {/* One alignment, the heading's: the words and the press are centred under it. */}
        <Stack gap="md" align="center">
          <DoorHeading title={t('signUp.waitingTitle')} />
          <Text ta="center">{t('signUp.waitingText')}</Text>
          <ActionButton meaning="quiet" onClick={onOpen}>
            {t('signUp.waitingOpen')}
          </ActionButton>
        </Stack>
      </DoorCard>
    </DoorPage>
  );
}
