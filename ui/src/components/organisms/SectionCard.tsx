import { Paper, Stack, Title } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import type { ReactNode } from 'react';
import { PHONE_QUERY, TOKENS, TYPE } from '../../design-system/tokens';
import { SectionTitle } from '../molecules/SectionTitle';

/** A bordered block: a section title over what it holds. No edit mode. Given `record`, the section is one of a record’s page: on a phone it is drawn plain, its title in small grey capitals over what it holds with no border, tile or padding box; from 768 it is the card. */
export function SectionCard({
  icon,
  title,
  children,
  record,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  record?: boolean;
}) {
  const phone = useMediaQuery(PHONE_QUERY);
  if (record && phone) {
    return (
      <Stack component="section" gap="xs" pt="lg">
        <Title order={3} {...TYPE.groupLabel}>
          {title}
        </Title>
        {children}
      </Stack>
    );
  }
  return (
    <Paper component="section" withBorder p={TOKENS.cardPadding}>
      <Stack gap="md">
        <SectionTitle icon={icon} label={title} />
        {children}
      </Stack>
    </Paper>
  );
}
