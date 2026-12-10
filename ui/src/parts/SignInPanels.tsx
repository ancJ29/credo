import { Stack, Text } from '@mantine/core';
import { DetailField } from '../components/molecules/DetailField';
import { IconFingerprint } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';

import { SectionCard } from '../components/organisms/SectionCard';
import { ICON_SIZES, TYPE } from '../design-system/tokens';

/** A person's passkeys, the root's alone, shown while one is held: how many, what a passkey is and when to remove them all; the removal itself is in the person's danger zone. */
export function PasskeysPanel({ held }: { held: number }) {
  const { t } = useTranslation();
  if (held === 0) return null;
  return (
    <SectionCard
      fold
      icon={<IconFingerprint size={ICON_SIZES.inline} />}
      title={t('person.passkeysTitle')}
      line={t(held === 1 ? 'person.heldCountOne' : 'person.heldCount', { count: held })}
    >
      <Stack gap="sm" align="flex-start">
        <DetailField label={t('person.passkeysCount')} value={String(held)} />
        <Text {...TYPE.caption}>{t('person.passkeysWhat')}</Text>
      </Stack>
    </SectionCard>
  );
}
