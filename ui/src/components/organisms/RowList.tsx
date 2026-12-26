import { Divider, Stack, Text } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { ActionButton } from '../atoms/ActionButton';
import { ICON_SIZES, SPACING, TYPE } from '../../design-system/tokens';

/** See its gallery entry. */
export function RowList({
  rows,
  addLabel,
  onAdd,
  empty,
}: {
  rows: ReactNode[];
  addLabel?: string;
  onAdd?: () => void;
  empty: string;
}) {
  const adds = addLabel !== undefined && onAdd !== undefined;
  return (
    <Stack gap={SPACING.sm}>
      {rows.length === 0 ? (
        <Text {...TYPE.caption}>{empty}</Text>
      ) : (
        <div>
          <Divider />
          {rows.map((row, at) => (
            <div key={at}>
              {row}
              {/* With no add under it the list ends its section: the next section's hairline is the line. */}
              {(at < rows.length - 1 || adds) && <Divider />}
            </div>
          ))}
        </div>
      )}
      {adds && (
        <ActionButton meaning="quiet" icon={<IconPlus size={ICON_SIZES.button} />} onClick={onAdd}>
          {addLabel}
        </ActionButton>
      )}
    </Stack>
  );
}
