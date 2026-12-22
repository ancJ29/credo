import { Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { TYPE } from '../../design-system/tokens';

/** The one look of muted words: a note under or beside content, small and in the secondary grey. */
export function Caption({
  children,
  component,
  italic,
}: {
  children: ReactNode;
  component?: 'span' | 'div' | 'p';
  italic?: boolean;
}) {
  return (
    <Text component={component} fs={italic ? 'italic' : undefined} {...TYPE.caption}>
      {children}
    </Text>
  );
}
