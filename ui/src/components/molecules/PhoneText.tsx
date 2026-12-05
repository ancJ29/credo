import { normalisePhone, phoneShown } from '@credo/shared';
import { Box, Group, Text } from '@mantine/core';
import { IconPhone } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { IconAction } from '../atoms/IconAction';

/** A phone as it is read, `0912-345-678`. On a phone (below `sm`, by the stylesheet) a call button stands beside it: 44 px, a phone icon, a `tel:` link named "Call 0912-345-678". `withoutCall` leaves the button out, where the number is inside a row that is one press. No number draws a dash. */
export function PhoneText({ phone, withoutCall }: { phone: string; withoutCall?: boolean }) {
  const { t } = useTranslation();
  const phoneSize = useMatches(null, PHONE_QUERY);
  const size = phoneSize ? TYPE.fieldValuePhone : { size: 'sm' };
  const shown = phoneShown(phone);
  if (shown === '') return <Text {...size}>—</Text>;
  return (
    <Group gap="xs" wrap="nowrap">
      <Text {...size}>{shown}</Text>
      {!withoutCall && (
        <Box hiddenFrom="sm">
          <IconAction
            label={t('phone.call', { phone: shown })}
            icon={<IconPhone size={ICON_SIZES.button} />}
            href={`tel:${normalisePhone(phone)}`}
          />
        </Box>
      )}
    </Group>
  );
}
