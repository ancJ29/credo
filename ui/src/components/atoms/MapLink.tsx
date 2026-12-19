import { Anchor, Group } from '@mantine/core';
import { IconMapPin } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, PRESS } from '../../design-system/tokens';

/** See its gallery entry. */
export function MapLink({ url }: { url: string }) {
  const { t } = useTranslation();
  return (
    <Anchor href={url} target="_blank" rel="noopener noreferrer" w="fit-content">
      <Group gap={6} wrap="nowrap" mih={PRESS}>
        <IconMapPin size={ICON_SIZES.inline} aria-hidden />
        {t('places.view')}
      </Group>
    </Anchor>
  );
}
