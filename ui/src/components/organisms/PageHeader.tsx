import { Group, Stack, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { StatusBadge, type Status } from '../atoms/StatusBadge';
import { TYPE } from '../../design-system/tokens';
import classes from './PageHeader.module.css';

/** A page's heading, with what acts on the page beside it. A record's status is a chip beside the title, and a subtitle the line under it, dimmed and close to it; a record's picture (`lead`) stands before the title and its tags (`tags`) after it, before the chip. The title, its tags, its chip and its line are one block and the acts another, which wraps under the whole block where the width runs out, so a wrap never splits the title from its line. On a phone the acts are one row below the block (or, given `actsBeside`, beside the title where the words fit whole, and under it only where they do not), and a record's picture stands above its words, centred. */
export function PageHeader({
  title,
  actions,
  status,
  subtitle,
  lead,
  tags,
  actsBeside,
}: {
  title: string;
  actions?: ReactNode;
  status?: Status;
  subtitle?: string;
  lead?: ReactNode;
  tags?: ReactNode;
  actsBeside?: boolean;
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
  const text = (
    <Stack gap="xs" className={classes.text}>
      {heading}
      {subtitle && <Text c="dimmed">{subtitle}</Text>}
    </Stack>
  );
  const block = actions ? (
    <div className={classes.row}>
      {text}
      <div className={actsBeside ? `${classes.acts} ${classes.beside}` : classes.acts}>
        {actions}
      </div>
    </div>
  ) : (
    text
  );
  if (!lead) return block;
  return (
    <div className={classes.lead}>
      {lead}
      <div className={classes.leadText}>{block}</div>
    </div>
  );
}
