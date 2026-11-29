import { Box, Group, Stack, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { StatusBadge, type Status } from '../atoms/StatusBadge';
import { TYPE } from '../../design-system/tokens';

/** A page's heading, with what acts on the page beside it. A record's status is a chip beside the title, and a subtitle the line under it, dimmed and close to it; a record's picture (`lead`) stands before the title and its tags (`tags`) after it, before the chip. The acts wrap under the heading where the width runs out. No phone variant. */
export function PageHeader({
  title,
  actions,
  status,
  subtitle,
  lead,
  tags,
}: {
  title: string;
  actions?: ReactNode;
  status?: Status;
  subtitle?: string;
  lead?: ReactNode;
  tags?: ReactNode;
}) {
  const heading =
    status || tags ? (
      <Group gap="xs" align="center">
        <Title {...TYPE.pageTitle}>{title}</Title>
        {tags}
        {status && <StatusBadge status={status} />}
      </Group>
    ) : (
      <Title {...TYPE.pageTitle}>{title}</Title>
    );
  const row = (
    <Group justify="space-between" align="center">
      {heading}
      {actions}
    </Group>
  );
  const block = subtitle ? (
    <Stack gap="xs">
      {row}
      <Text c="dimmed">{subtitle}</Text>
    </Stack>
  ) : (
    row
  );
  if (!lead) return block;
  return (
    <Group gap="md" align="center" wrap="nowrap">
      {lead}
      <Box flex={1} miw={0}>
        {block}
      </Box>
    </Group>
  );
}
