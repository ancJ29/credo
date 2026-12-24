import { Group, ThemeIcon, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { TOKENS, TYPE } from '../../design-system/tokens';

/** See its gallery entry. */
export function SectionTitle({ icon, label }: { icon?: ReactNode; label: string }) {
  return (
    <Group gap={8} wrap="nowrap">
      {icon && (
        <ThemeIcon
          variant="light"
          color="gray"
          size={TOKENS.iconTile}
          radius="sm"
          aria-hidden
          data-testid="section-icon"
        >
          {icon}
        </ThemeIcon>
      )}
      <Title order={3} {...TYPE.sectionLabel}>
        {label}
      </Title>
    </Group>
  );
}
