import { ActionIcon } from '@mantine/core';
import type { ReactNode } from 'react';
import { Link, useInRouterContext } from 'react-router';
import { PRESS, PRESS_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { useSizedIcon } from '../../iconSizes';
import { Tooltip } from './Tooltip';

/** See its gallery entry. */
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
