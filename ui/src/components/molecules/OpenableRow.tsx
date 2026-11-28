import { ActionIcon, Box, Checkbox, Group, Text } from '@mantine/core';
import { IconPencil } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Tag } from '../atoms/Tag';
import { ICON_SIZES, ROLES, SPACING, TYPE } from '../../design-system/tokens';

// A tick at the end of a row: its words, whether it is ticked, and what ticking does.
type Tick = { label: string; checked: boolean; onChange: (checked: boolean) => void };

/** A row of a list that opens in place: its name, then a note (a count), a mark and a tick where it has them, and a pencil that opens what the screen puts under it. The row says only whether it is open; the screen holds that. */
export function OpenableRow({
  name,
  note,
  mark,
  tick,
  open,
  onToggle,
  openLabel,
  children,
}: {
  name: string;
  note?: string;
  mark?: string;
  tick?: Tick;
  open: boolean;
  onToggle: () => void;
  openLabel: string;
  children?: ReactNode;
}) {
  return (
    <Box py={SPACING.xs} px={SPACING.sm}>
      <Group justify="space-between" wrap="nowrap" gap={SPACING.sm}>
        <Group gap={SPACING.sm} wrap="nowrap" style={{ minWidth: 0 }}>
          <Text {...TYPE.bodyStrong}>{name}</Text>
          {mark && <Tag meaning="info">{mark}</Tag>}
        </Group>
        <Group gap={SPACING.sm} wrap="nowrap">
          {note && <Text {...TYPE.caption}>{note}</Text>}
          {tick && (
            <Checkbox
              aria-label={tick.label}
              checked={tick.checked}
              onChange={(event) => tick.onChange(event.currentTarget.checked)}
            />
          )}
          <ActionIcon
            variant="subtle"
            aria-label={openLabel}
            aria-expanded={open}
            onClick={onToggle}
          >
            <IconPencil size={ICON_SIZES.field} />
          </ActionIcon>
        </Group>
      </Group>
      {open && (
        <Box
          role="group"
          aria-label={openLabel}
          mt={SPACING.sm}
          pt={SPACING.sm}
          style={{ borderTop: `1px solid ${ROLES.border}` }}
        >
          {children}
        </Box>
      )}
    </Box>
  );
}
