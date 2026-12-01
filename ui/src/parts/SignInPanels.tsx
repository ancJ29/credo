import { Stack, Text } from '@mantine/core';
import { ActionButton } from '../components/atoms/ActionButton';
import { DetailField } from '../components/molecules/DetailField';
import { IconFingerprint } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type PageProps, refusal } from '../page';
import { Dialog } from '../components/organisms/Dialog';
import { FormMessage } from '../components/molecules/FormMessage';
import { SectionCard } from '../components/organisms/SectionCard';
import { ICON_SIZES, TYPE } from '../design-system/tokens';

/** A person's passkeys, the root's alone: how many they hold, and one press that opens a confirm, in a dialog, which removes them all, signing the person out everywhere, for a lost phone. It shows while one is held, and after a removal says so, by name. */
export function PasskeysPanel({
  page,
  id,
  name,
  held,
  onRemoved,
}: {
  page: PageProps;
  id: string;
  name: string;
  /** How many passkeys the person holds now. */
  held: number;
  onRemoved: () => void;
}) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<'removed' | 'failed' | null>(null);

  async function removeAll() {
    setOutcome(null);
    setBusy(true);
    try {
      await page.api.removePersonPasskeys(id);
      setAsking(false);
      setOutcome('removed');
      onRemoved();
    } catch (error) {
      refusal(error, page);
      setOutcome('failed');
    }
    setBusy(false);
  }

  if (held === 0 && outcome !== 'removed') return null;
  return (
    <SectionCard record icon={<IconFingerprint size={14} />} title={t('person.passkeysTitle')}>
      <Stack gap="sm" align="flex-start">
        {outcome === 'removed' ? (
          <FormMessage kind="success">{t('person.passkeysRemoved', { name })}</FormMessage>
        ) : (
          <>
            <DetailField label={t('person.passkeysCount')} value={String(held)} />
            <Text {...TYPE.caption}>{t('person.passkeysWhat')}</Text>
            <Text {...TYPE.caption}>{t('person.passkeysText', { name })}</Text>
            <ActionButton meaning="other" onClick={() => setAsking(true)}>
              {t('person.passkeysRemoveAll')}
            </ActionButton>
          </>
        )}
      </Stack>
      {asking && (
        <Dialog
          opened
          sheet
          onClose={() => {
            setAsking(false);
            setOutcome(null);
          }}
          title={t('person.passkeysAsk', { name })}
          problem={outcome === 'failed' ? t('person.passkeysFailed') : undefined}
          acts={{
            main: {
              label: t('person.passkeysConfirm', { name }),
              onClick: () => void removeAll(),
              busy,
            },
            others: [
              {
                label: t('person.passkeysCancel'),
                onClick: () => {
                  setAsking(false);
                  setOutcome(null);
                },
              },
            ],
            danger: true,
          }}
          confirm={{
            tone: 'danger',
            icon: <IconFingerprint size={ICON_SIZES.mark} />,
            lines: [
              t('person.passkeysSignOut', { name }),
              t('person.passkeysAgain', { name }),
              t('person.passkeysGone'),
            ],
          }}
        />
      )}
    </SectionCard>
  );
}
