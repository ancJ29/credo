import { Divider, Paper, Stack, Text } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { ActionButton } from '../atoms/ActionButton';
import { ICON_SIZES, ROLES, SPACING, TYPE } from '../../design-system/tokens';

/** A framed list of openable rows with a line between them, and under it the act that adds one; with no rows, the words that say so in their place. */
export function RowList({
  rows,
  addLabel,
  onAdd,
  empty,
}: {
  rows: ReactNode[];
  addLabel: string;
  onAdd: () => void;
  empty: string;
}) {
  return (
    <Stack gap={SPACING.sm}>
      {rows.length === 0 ? (
        <Text {...TYPE.caption}>{empty}</Text>
      ) : (
        <Paper withBorder style={{ borderColor: ROLES.border }}>
          {rows.map((row, at) => (
            <div key={at}>
              {at > 0 && <Divider />}
              {row}
            </div>
          ))}
        </Paper>
      )}
      <ActionButton meaning="quiet" icon={<IconPlus size={ICON_SIZES.button} />} onClick={onAdd}>
        {addLabel}
      </ActionButton>
    </Stack>
  );
}
