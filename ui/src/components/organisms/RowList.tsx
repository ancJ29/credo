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
              <Divider />
            </div>
          ))}
        </div>
      )}
      {addLabel !== undefined && onAdd !== undefined && (
        <ActionButton meaning="quiet" icon={<IconPlus size={ICON_SIZES.button} />} onClick={onAdd}>
          {addLabel}
        </ActionButton>
      )}
    </Stack>
  );
}
