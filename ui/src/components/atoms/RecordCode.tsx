import { Anchor, Text } from '@mantine/core';
import { Link } from 'react-router';
import { TOKENS, TYPE } from '../../design-system/tokens';

/** A record's code as people read it (an order's number, a customer's code) in the code face, the
 * link to the record's page inside the app where there is one, else the code alone. */
export function RecordCode({ code, to }: { code: string; to?: string }) {
  return to === undefined ? (
    <Text {...TYPE.bodyStrong} style={TOKENS.codeFace}>
      {code}
    </Text>
  ) : (
    <Anchor component={Link} to={to} {...TYPE.bodyStrong} style={TOKENS.codeFace}>
      {code}
    </Anchor>
  );
}
