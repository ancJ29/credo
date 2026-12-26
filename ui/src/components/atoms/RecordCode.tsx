import { Anchor, Text } from '@mantine/core';
import type { MouseEventHandler } from 'react';
import { Link } from 'react-router';
import { PHONE_QUERY, PRESS, PRESS_QUERY, ROLES, TOKENS, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

// A press is `PRESS` where a finger presses (rule 26); a code is one line of `LINE`, so its link takes the rest as padding and gives it back as margin, which leaves the words where they were.
const LINE = 24;
const EXTRA = `calc((${PRESS} - ${LINE}px) / 2)`;

/** See its gallery entry. */
export function RecordCode({
  code,
  to,
  onClick,
  onPhone,
}: {
  code: string;
  to?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  onPhone?: boolean;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const finger = useMatches(null, PRESS_QUERY);
  return to === undefined || (phone && !onPhone) ? (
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
      onClick={onClick}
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
