import { Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { TYPE } from '../../design-system/tokens';

/** See its gallery entry. */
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
