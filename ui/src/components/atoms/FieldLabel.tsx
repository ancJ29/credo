import { Text } from '@mantine/core';
import { PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

/** See its gallery entry. */
export function FieldLabel({ children }: { children: string }) {
  const phone = useMatches(null, PHONE_QUERY);
  return (
    <Text component="span" {...(phone ? TYPE.fieldLabelPhone : TYPE.fieldLabel)}>
      {children}
    </Text>
  );
}
