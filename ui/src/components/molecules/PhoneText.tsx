import { normalisePhone, phoneShown } from '@credo/shared';
import { Box, Group, Text } from '@mantine/core';
import { IconPhone } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { IconAction } from '../atoms/IconAction';

/** See its gallery entry. */
export function PhoneText({ phone }: { phone: string }) {
  const { t } = useTranslation();
  const phoneSize = useMatches(null, PHONE_QUERY);
  const size = phoneSize ? TYPE.fieldValuePhone : { size: 'sm' };
  const shown = phoneShown(phone);
  if (shown === '') return <Text {...size}>—</Text>;
  return (
    <Group gap="xs" wrap="nowrap">
      <Text {...size}>{shown}</Text>
      <Box hiddenFrom="sm">
        <IconAction
          label={t('phone.call', { phone: shown })}
          icon={<IconPhone size={ICON_SIZES.button} />}
          href={`tel:${normalisePhone(phone)}`}
        />
      </Box>
    </Group>
  );
}
