import type { FlowColour } from '@credo/shared';
import { Divider, Group, Paper, Stack, Text, Title, UnstyledButton } from '@mantine/core';
import { IconAlertTriangle } from '@tabler/icons-react';
import { Fragment, type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import {
  flowInk,
  ICON_SIZES,
  PHONE_QUERY,
  PRESS,
  TONES,
  TOKENS,
  TYPE,
  WEIGHTS,
} from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { IconAction } from '../atoms/IconAction';
import { Fold } from '../atoms/Fold';

// One act of the zone: its title, the line that says what it does where the act's own dialog does not, the icon of its button and what the button does.
// A row may carry the colour the company gave the act: on a phone its icon and title are drawn in it in place of red.
export type DangerRow = {
  title: string;
  line?: string;
  icon: ReactNode;
  onAct: () => void;
  colour?: FlowColour;
};

/** The red of the words on the card's pink ground: the danger's main shade, darker than the one for words on white. */
const PINK_INK = `var(--mantine-color-${TONES.danger}-filled)`;

/** See its gallery entry. */
export function DangerZone({ rows, collapsible }: { rows: DangerRow[]; collapsible?: boolean }) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  const id = useId();
  const list = rows.map((row, at) => (
    <Fragment key={row.title}>
      {at > 0 && <Divider variant="dashed" />}
      <Group justify="space-between" wrap="nowrap" gap="md">
        <Stack gap={2}>
          <Text fw={WEIGHTS.emphasis}>{row.title}</Text>
          {row.line !== undefined && (
            <Text {...TYPE.caption} id={`${id}-${at}`}>
              {row.line}
            </Text>
          )}
        </Stack>
        <IconAction
          framed
          label={row.title}
          icon={row.icon}
          onClick={row.onAct}
          describedBy={row.line === undefined ? undefined : `${id}-${at}`}
        />
      </Group>
    </Fragment>
  ));
  if (collapsible && phone) {
    // On a phone the zone is the page's last row in red words, folded like the other sections; opened, each act is a
    // whole-row press drawn as the list's ⋯ sheet draws a red act: its icon and title in red, its reason line in grey.
    return (
      // a record page's last red press: its shell keeps it off the foot (`PageShell.module.css`)
      <section data-last-press>
        <Fold title={t('parts.dangerZone')} titleProps={TYPE.rowTitle} danger ruled>
          <Stack gap={0}>
            {rows.map((row, at) => (
              <UnstyledButton
                key={row.title}
                type="button"
                aria-label={row.title}
                aria-describedby={row.line === undefined ? undefined : `${id}-${at}`}
                onClick={row.onAct}
                c={(row.colour === undefined ? undefined : flowInk(row.colour)) ?? TONES.danger}
                py="xs"
                style={{ minHeight: PRESS, display: 'flex', alignItems: 'flex-start', gap: 12 }}
              >
                <span style={{ display: 'flex', alignItems: 'center', minHeight: 24 }}>
                  {row.icon}
                </span>
                <Stack gap={2}>
                  <Text
                    fw={WEIGHTS.emphasis}
                    c={(row.colour === undefined ? undefined : flowInk(row.colour)) ?? TONES.danger}
                  >
                    {row.title}
                  </Text>
                  {row.line !== undefined && (
                    <Text {...TYPE.caption} id={`${id}-${at}`}>
                      {row.line}
                    </Text>
                  )}
                </Stack>
              </UnstyledButton>
            ))}
          </Stack>
        </Fold>
      </section>
    );
  }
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
      <Stack gap="md">
        {/* words on the pink ground keep the dark red */}
        <Group gap={8} wrap="nowrap" c={PINK_INK}>
          <IconAlertTriangle size={ICON_SIZES.inline} aria-hidden />
          <Title order={3} c={PINK_INK} {...TYPE.sectionLabel}>
            {t('parts.dangerZone')}
          </Title>
        </Group>
        {list}
      </Stack>
    </Paper>
  );
}
