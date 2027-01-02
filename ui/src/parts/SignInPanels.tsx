import { Stack } from '@mantine/core';
import { DetailField } from '../components/molecules/DetailField';
import { IconFingerprint } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';

import { SectionCard } from '../components/organisms/SectionCard';
import { ICON_SIZES, PHONE_EITHER_WAY_QUERY } from '../design-system/tokens';
import { useMatches } from '../useMatches';

/** A person's passkeys, the root's alone, shown while one is held: how many, what a passkey is and when to remove them all; the removal itself is in the person's danger zone. */
export function PasskeysPanel({ held }: { held: number }) {
  const { t } = useTranslation();
  // A phone's tab holds the number as a plain field: a fold would say no more than its own line.
  const phone = useMatches(null, PHONE_EITHER_WAY_QUERY);
  if (held === 0) return null;
  return (
    <SectionCard
      fold
      bare={phone}
      icon={<IconFingerprint size={ICON_SIZES.inline} />}
      title={t('person.passkeysTitle')}
    >
      <Stack gap="sm" align="flex-start">
        <DetailField label={t('person.passkeysCount')} value={String(held)} />
      </Stack>
    </SectionCard>
  );
}
