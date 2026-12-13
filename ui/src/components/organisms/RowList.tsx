import { Box, Divider, Paper, Stack, Text } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { ActionButton } from '../atoms/ActionButton';
import { ICON_SIZES, ROLES, SPACING, TYPE } from '../../design-system/tokens';

/** A framed list of openable rows with a line between them, and under it the act that adds one, left out where the list is fixed; with no rows, the words that say so in their place. A head over the ticks of the rows names their column from 768, and on a phone each tick shows its own words. */
export function RowList({
  rows,
  addLabel,
  onAdd,
  empty,
  tickHead,
}: {
  rows: ReactNode[];
  addLabel?: string;
  onAdd?: () => void;
  empty: string;
  tickHead?: string;
}) {
  return (
    <Stack gap={SPACING.sm}>
      {rows.length === 0 ? (
        <Text {...TYPE.caption}>{empty}</Text>
      ) : (
        <Paper withBorder style={{ borderColor: ROLES.border }}>
          {tickHead && (
            <Box
              visibleFrom="sm"
              px={SPACING.sm}
              pt={SPACING.xs}
              ta="right"
              style={{ paddingRight: 'calc(var(--mantine-spacing-sm) * 2 + 28px)' }}
            >
              <Text {...TYPE.caption}>{tickHead}</Text>
            </Box>
          )}
          {rows.map((row, at) => (
            <div key={at}>
              {at > 0 && <Divider />}
              {row}
            </div>
          ))}
        </Paper>
      )}
      {addLabel !== undefined && onAdd !== undefined && (
        <ActionButton meaning="quiet" icon={<IconPlus size={ICON_SIZES.button} />} onClick={onAdd}>
          {addLabel}
        </ActionButton>
      )}
    </Stack>
  );
}
