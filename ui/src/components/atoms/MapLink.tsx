import { Anchor, Group } from '@mantine/core';
import { IconMapPin } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { PRESS } from '../../design-system/tokens';
import { useIconSizes } from '../../iconSizes';

/** See its gallery entry. */
export function MapLink({ url }: { url: string }) {
  const { t } = useTranslation();
  const icons = useIconSizes();
  return (
    <Anchor href={url} target="_blank" rel="noopener noreferrer" w="fit-content">
      {/* a span, so that the link may stand in a value’s line of words */}
      <Group component="span" gap={6} wrap="nowrap" mih={PRESS}>
        <IconMapPin size={icons.inline} aria-hidden />
        {t('places.view')}
      </Group>
    </Anchor>
  );
}
