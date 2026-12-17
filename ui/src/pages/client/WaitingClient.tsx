import { Stack, Text, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { CREDO_BRAND } from '../../brand';
import { CopyText } from '../../components/molecules/CopyText';
import { DoorCard } from '../../components/organisms/DoorCard';
import { DoorPage } from '../../components/organisms/DoorPage';
import { TYPE } from '../../design-system/tokens';
import { WebAddress } from '../../webAddress';

/**
 * A company that signed itself up and waits for a credo operator's approval: its address says so, in
 * credo's own colour and name, with no form and nothing to press, since nothing signs in until
 * approval. On the phone that made the sign-up (`address` given) it says what happens next, shows the
 * company's address with the way to copy it, and opens by itself once the company is approved; on any
 * other it says only that the company waits.
 */
export function WaitingClient({ address }: { address?: string }) {
  const { t } = useTranslation();
  return (
    <DoorPage>
      <DoorCard name={CREDO_BRAND.name}>
        <Stack gap="md">
          <Title order={2} size="h4">
            {t('signUp.waitingTitle')}
          </Title>
          {address === undefined ? (
            <Text>{t('signUp.waitingText')}</Text>
          ) : (
            <>
              <Text>{t('signUp.waitingOwn')}</Text>
              <Stack gap={4} data-sent-address>
                <Text {...TYPE.caption}>{t('signUp.code')}</Text>
                <Text>
                  <WebAddress address={address} />
                </Text>
              </Stack>
              <CopyText value={address} label={t('signUp.copyAddress')} about={t('signUp.code')} />
              <Text size="sm" c="dimmed">
                {t('signUp.waitingElsewhere')}
              </Text>
            </>
          )}
        </Stack>
      </DoorCard>
    </DoorPage>
  );
}
