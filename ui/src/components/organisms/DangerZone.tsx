import { Divider, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { IconAlertTriangle } from '@tabler/icons-react';
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, PHONE_QUERY, TONES, TOKENS, TYPE, WEIGHTS } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { IconAction } from '../atoms/IconAction';
import { Fold } from '../molecules/Fold';

// One act of the zone: its title and the line that says what it does, the icon of its button and what the button does.
export type DangerRow = { title: string; line: string; icon: ReactNode; onAct: () => void };

/** The card of a record's dangerous acts: a card in the danger tone's light tint with a danger border, its title in capitals beside a warning triangle, and each act a bold title over a caption line with a framed icon button at the right, named by the title; the rows are parted by a dashed line. The buttons are not red: red is a delete's last step. Given `collapsible`, on a phone its head is one press of 44 px (the triangle, the title, a chevron at the end) that opens and closes the rows, closed when the page opens; a tablet and a PC are unchanged. */
export function DangerZone({ rows, collapsible }: { rows: DangerRow[]; collapsible?: boolean }) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  const list = rows.map((row, at) => (
    <Fragment key={row.title}>
      {at > 0 && <Divider variant="dashed" />}
      <Group justify="space-between" wrap="nowrap" gap="md">
        <Stack gap={2}>
          <Text fw={WEIGHTS.emphasis}>{row.title}</Text>
          <Text {...TYPE.caption}>{row.line}</Text>
        </Stack>
        <IconAction framed label={row.title} icon={row.icon} onClick={row.onAct} />
      </Group>
    </Fragment>
  ));
  return (
    <Paper
      component="section"
      withBorder
      p={TOKENS.cardPadding}
      style={{
        background: `var(--mantine-color-${TONES.danger}-light)`,
        borderColor: `var(--mantine-color-${TONES.danger}-outline)`,
      }}
    >
      {collapsible && phone ? (
        <Fold
          title={t('parts.dangerZone')}
          icon={<IconAlertTriangle size={ICON_SIZES.inline} aria-hidden />}
          titleProps={TYPE.sectionLabel}
          color={TONES.danger}
        >
          <Stack gap="md" pt="xs">
            {list}
          </Stack>
        </Fold>
      ) : (
        <Stack gap="md">
          <Group gap={8} wrap="nowrap" c={TONES.danger}>
            <IconAlertTriangle size={ICON_SIZES.inline} aria-hidden />
            <Title order={3} c={TONES.danger} {...TYPE.sectionLabel}>
              {t('parts.dangerZone')}
            </Title>
          </Group>
          {list}
        </Stack>
      )}
    </Paper>
  );
}
