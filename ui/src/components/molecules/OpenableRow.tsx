import { ActionIcon, Box, Checkbox, Group, Text } from '@mantine/core';
import { IconPencil } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Tag } from '../atoms/Tag';
import classes from './OpenableRow.module.css';
import { ICON_SIZES, ROLES, SPACING, TYPE } from '../../design-system/tokens';

// A tick at the end of a row: its name for a screen reader, the words it shows on a phone (the list above it holds them as a column head from 768), whether it is ticked, and what ticking does.
type Tick = {
  label: string;
  words?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** A row of a list that opens in place: its name, then a note (a count), a mark and a tick where it has them, and a pencil that shows it opens; the whole row is the press that opens what the screen puts under it, and the tick keeps a press of its own (44 px on a phone). The row says only whether it is open; the screen holds that. */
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
      <Group
        justify="space-between"
        wrap="nowrap"
        gap={SPACING.sm}
        className={classes.head}
        onClick={onToggle}
      >
        <Group gap={SPACING.sm} wrap="nowrap" style={{ minWidth: 0 }}>
          <Text {...TYPE.bodyStrong}>{name}</Text>
          {mark && <Tag meaning="info">{mark}</Tag>}
        </Group>
        <Group gap={SPACING.sm} wrap="nowrap">
          {note && <Text {...TYPE.caption}>{note}</Text>}
          {tick && (
            <div className={classes.tick} onClick={(event) => event.stopPropagation()}>
              <Checkbox
                aria-label={tick.label}
                label={
                  tick.words && (
                    <Box component="span" hiddenFrom="sm">
                      {tick.words}
                    </Box>
                  )
                }
                checked={tick.checked}
                onChange={(event) => tick.onChange(event.currentTarget.checked)}
              />
            </div>
          )}
          <ActionIcon
            variant="subtle"
            aria-label={openLabel}
            aria-expanded={open}
            className={classes.pencil}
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
