import { ActionIcon } from '@mantine/core';
import type { ReactNode } from 'react';
import { Link, useInRouterContext } from 'react-router';
import { PRESS, PRESS_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { useSizedIcon } from '../../iconSizes';
import { Tooltip } from './Tooltip';

/** An act drawn as its icon alone, named by its words for a reader of the screen and as a tip under the pointer: pressed, followed to an address in the app (`to`, a router link) or to one outside it (`href`, a phone call’s `tel:`). Framed in the default look where it stands among buttons, bare in a table’s row, filled where it is a record’s main act, and in the brand’s colour (`accent`) where it is a phone title row’s main act. A press that opens a dialog says so (`opens`), one that opens a part in place says whether it is open (`expanded`); it may be held (`disabled`) or busy (`busy`, a spinner in place of the icon). It is 44 px square below 1200 (a phone and a tablet) and the height of a small input from 1200. */
export function IconAction({
  label,
  icon,
  onClick,
  href,
  to,
  framed,
  main,
  accent,
  describedBy,
  opens,
  expanded,
  disabled,
  busy,
}: {
  label: string;
  icon: ReactNode;
  onClick?: () => void;
  href?: string;
  to?: string;
  framed?: boolean;
  main?: boolean;
  accent?: boolean;
  describedBy?: string;
  opens?: 'dialog';
  expanded?: boolean;
  disabled?: boolean;
  busy?: boolean;
}) {
  const phone = useMatches(null, PRESS_QUERY);
  const sized = useSizedIcon();
  // Inside the app’s router an address is a move within the app; the gallery draws it outside one, where it is a plain link.
  const inApp = useInRouterContext();
  const look = main ? 'filled' : framed ? 'default' : 'subtle';
  const shared = {
    variant: look,
    size: phone ? PRESS : 'input-sm',
    'aria-label': label,
    'aria-describedby': describedBy,
    'aria-haspopup': opens,
    'aria-expanded': expanded,
    disabled,
    loading: busy,
    c: accent && !main ? 'var(--credo-brand-text)' : undefined,
  } as const;
  return (
    <Tooltip label={label} withinPortal={false}>
      {to !== undefined && inApp ? (
        <ActionIcon component={Link} to={to} {...shared}>
          {sized(icon)}
        </ActionIcon>
      ) : to !== undefined || href !== undefined ? (
        <ActionIcon component="a" href={href ?? to} {...shared}>
          {sized(icon)}
        </ActionIcon>
      ) : (
        <ActionIcon onClick={onClick} {...shared}>
          {sized(icon)}
        </ActionIcon>
      )}
    </Tooltip>
  );
}
