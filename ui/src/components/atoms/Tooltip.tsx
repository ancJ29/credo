import { Tooltip as MantineTooltip } from '@mantine/core';
import type { ReactElement } from 'react';
import { HOVER_QUERY, PHONE_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

/** The app’s one tooltip: the name of what it wraps, shown under a pointer that hovers. On a phone, and on any device that cannot hover (a tablet held by touch), it draws nothing but its child, so a press never flashes a bubble; the child keeps its own name for a reader of the screen. Where its look and its timing are decided; Mantine’s `Tooltip` is imported nowhere else. */
export function Tooltip({
  label,
  withArrow,
  withinPortal,
  children,
}: {
  label: string;
  withArrow?: boolean;
  withinPortal?: boolean;
  children: ReactElement;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const hovers = useMatches(null, HOVER_QUERY);
  if (phone || !hovers) return children;
  return (
    <MantineTooltip label={label} withArrow={withArrow} withinPortal={withinPortal}>
      {children}
    </MantineTooltip>
  );
}
