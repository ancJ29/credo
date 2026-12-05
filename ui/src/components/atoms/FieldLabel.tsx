import { Text } from '@mantine/core';
import { PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

/** A label in small capitals, bold and spaced: the legacy's field and section label. On a phone it is 14 px grey in sentence case. */
export function FieldLabel({ children }: { children: string }) {
  const phone = useMatches(null, PHONE_QUERY);
  return (
    <Text component="span" {...(phone ? TYPE.fieldLabelPhone : TYPE.fieldLabel)}>
      {children}
    </Text>
  );
}
