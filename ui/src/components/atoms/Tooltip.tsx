import { Tooltip as MantineTooltip } from '@mantine/core';
import type { ReactElement } from 'react';
import { HOVER_QUERY, PHONE_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

/** See its gallery entry. */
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
