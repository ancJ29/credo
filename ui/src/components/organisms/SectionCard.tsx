import { Paper, Stack, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { PHONE_QUERY, TOKENS, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { Fold } from '../atoms/Fold';
import { SectionTitle } from '../molecules/SectionTitle';

/** A bordered block: a section title over what it holds. No edit mode. Given `record`, the section is one of a record’s page: on a phone it is drawn plain, its title in small grey capitals over what it holds with no border, tile or padding box; from 768 it is the card. Given `plain`, it is drawn so at every width, for a section that already sits inside a frame of its own (a fold), so the frames are not nested. Given `collapsible`, on a phone its title row is a press of 44 px that opens and closes what it holds, closed when the page opens, and `open` holds it open (while the record is edited, with no arrow); `startOpen` draws it open as a plain fold that can be closed (the sections a save changed); the rows are one ruled list with no gap, each title in sentence case (`TYPE.rowTitle`) over an optional grey `summary` of what it holds while folded (italic with `summaryEmpty`); `bare` draws the section with no title and no fold, open, where the tab already names it; a tablet and a PC are unchanged. */
export function SectionCard({
  icon,
  title,
  children,
  record,
  plain,
  collapsible,
  open,
  startOpen,
  summary,
  summaryEmpty,
  bare,
}: {
  icon?: ReactNode;
  title: string;
  children: ReactNode;
  record?: boolean;
  plain?: boolean;
  collapsible?: boolean;
  open?: boolean;
  startOpen?: boolean;
  summary?: string;
  summaryEmpty?: boolean;
  bare?: boolean;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  if (collapsible && phone) {
    if (bare) {
      return (
        <Stack
          component="section"
          gap="xs"
          pb="md"
          style={{ borderBottom: '1px solid var(--credo-border)' }}
        >
          {children}
        </Stack>
      );
    }
    return (
      <Stack component="section" gap={0}>
        <Fold
          title={title}
          titleProps={TYPE.rowTitle}
          open={open}
          startOpen={startOpen}
          line={summary}
          lineEmpty={summaryEmpty}
          ruled
        >
          <Stack gap="xs" pt="xs" pb="md">
            {children}
          </Stack>
        </Fold>
      </Stack>
    );
  }
  if (plain || (record && phone)) {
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
