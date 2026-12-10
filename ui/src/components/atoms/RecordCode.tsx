import { Anchor, Text } from '@mantine/core';
import { Link } from 'react-router';
import { PHONE_QUERY, PRESS, PRESS_QUERY, ROLES, TOKENS, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

// A press is `PRESS` where a finger presses (rule 26); a code is one line of `LINE`, so its link takes the rest as padding and gives it back as margin, which leaves the words where they were.
const LINE = 24;
const EXTRA = `calc((${PRESS} - ${LINE}px) / 2)`;

/** A record's code as people read it (an order's number, a customer's code) in the code face, the link to the record's page inside the app where there is one, else the code alone. On a tablet the link is a press of 44 px, its extra height padding that a margin of the same size takes back, so the words stay where they are; on a phone the code is no link, the row it sits in is the press, and the code stays in the brand's text colour. */
export function RecordCode({ code, to }: { code: string; to?: string }) {
  const phone = useMatches(null, PHONE_QUERY);
  const finger = useMatches(null, PRESS_QUERY);
  return to === undefined || phone ? (
    <Text
      {...TYPE.bodyStrong}
      style={TOKENS.codeFace}
      c={to !== undefined ? ROLES['brand-text'] : undefined}
    >
      {code}
    </Text>
  ) : (
    <Anchor
      component={Link}
      to={to}
      {...TYPE.bodyStrong}
      style={{
        ...TOKENS.codeFace,
        ...(finger ? FINGER_PRESS : {}),
      }}
    >
      {code}
    </Anchor>
  );
}

// The style of a link that is a press of `PRESS` where a finger presses: its extra height is padding, and an equal negative margin takes it back, so the words stay where they were.
export const FINGER_PRESS = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: PRESS,
  marginBlock: `calc(-1 * ${EXTRA})`,
  boxSizing: 'border-box',
} as const;
