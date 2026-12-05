import { Anchor, Text } from '@mantine/core';
import { Link } from 'react-router';
import { PRESS_QUERY, TOKENS, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

// A press is 44 px where a finger presses (rule 26); a code is one line of about 24, so its link takes the rest as padding and gives it back as margin, which leaves the words where they were.
const PRESS = 44;
const LINE = 24;
const EXTRA = (PRESS - LINE) / 2;

/** A record's code as people read it (an order's number, a customer's code) in the code face, the
 * link to the record's page inside the app where there is one, else the code alone. Where a finger presses (a phone and a tablet) the link is a press of 44 px, its extra height padding that a margin of the same size takes back, so the words stay where they are. */
export function RecordCode({ code, to }: { code: string; to?: string }) {
  const finger = useMatches(null, PRESS_QUERY);
  return to === undefined ? (
    <Text {...TYPE.bodyStrong} style={TOKENS.codeFace}>
      {code}
    </Text>
  ) : (
    <Anchor
      component={Link}
      to={to}
      {...TYPE.bodyStrong}
      style={{
        ...TOKENS.codeFace,
        ...(finger
          ? {
              display: 'inline-flex',
              alignItems: 'center',
              minHeight: PRESS,
              marginBlock: -EXTRA,
              boxSizing: 'border-box',
            }
          : {}),
      }}
    >
      {code}
    </Anchor>
  );
}
