import { Group, Stack, Text, Title } from '@mantine/core';
import { type ReactNode, useState } from 'react';
import { useMatches } from '../atoms/useMatches';
import { BackLink } from '../atoms/BackLink';
import { StatusBadge, type Status } from '../atoms/StatusBadge';
import { PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { TitleRow } from '../molecules/TitleRow';
import classes from './PageHeader.module.css';

/** A page's heading, with what acts on the page beside it. A record's status is a chip beside the title, and a subtitle the line under it, dimmed and close to it; a record's picture (`lead`) stands before the title and its tags (`tags`) after it, before the chip. The title, its tags, its chip and its line are one block and the acts another, which wraps under the whole block where the width runs out, so a wrap never splits the title from its line. On a phone the acts are one row below the block (or, given `actsBeside`, beside the title where the words fit whole, and under it only where they do not), and a record's picture stays at the left of its words. */
export function PageHeader({
  title,
  actions,
  status,
  subtitle,
  lead,
  tags,
  actsBeside,
  back,
  phoneAct,
  titleless,
}: {
  title: string;
  actions?: ReactNode;
  status?: Status;
  subtitle?: string;
  lead?: ReactNode;
  tags?: ReactNode;
  actsBeside?: boolean;
  back?: WayBack;
  phoneAct?: ReactNode;
  titleless?: boolean;
}) {
  // `back`: the way back to the parent: a link above the heading on a PC, on a phone the chevron and the parent's name in the one title row that holds the title (the name left out where it and the title would not fit). `phoneAct`: the page's main act on a phone, the accent icon at the title row's end. `titleless`: the title is already drawn (a phone's title row).
  const [node, watch] = useState<HTMLDivElement | null>(null);
  const phone = useMatches(node, PHONE_QUERY);
  if (back && phone && !lead && !titleless) {
    // The page's main act is the title row's own where `phoneAct` says so, never drawn twice.
    const rest = phoneAct ? undefined : actions;
    const more = !!(rest || status || tags || subtitle);
    return (
      <Stack ref={watch} gap="xs">
        <TitleRow
          back={{ to: back.href, label: back.children, words: back.children }}
          title={title}
          acts={phoneAct}
        />
        {more && (
          <PageHeader
            title={title}
            titleless
            actions={rest}
            status={status}
            subtitle={subtitle}
            tags={tags}
            actsBeside={actsBeside}
          />
        )}
      </Stack>
    );
  }
  if (back && !titleless) {
    return (
      <Stack ref={watch} gap="lg">
        <BackLink {...back} />
        <PageHeader
          title={title}
          lead={lead}
          actions={actions}
          status={status}
          subtitle={subtitle}
          tags={tags}
          actsBeside={actsBeside}
        />
      </Stack>
    );
  }
  const heading = titleless ? (
    status || tags ? (
      <Group gap="xs" align="center">
        {tags}
        {status && <StatusBadge status={status} />}
      </Group>
    ) : null
  ) : status || tags ? (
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

// The way back to a parent page: its address and its name.
export type WayBack = { href: string; children: string };
