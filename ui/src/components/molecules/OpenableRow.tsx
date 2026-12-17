import { ActionIcon, Box, Checkbox, Group, Text } from '@mantine/core';
import { IconPencil } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Tag } from '../atoms/Tag';
import classes from './OpenableRow.module.css';
import { deptColour } from '../../design-system/cssVariables';
import { ICON_SIZES, ROLES, SPACING, TYPE } from '../../design-system/tokens';

// A tick at the end of a row: its name for a screen reader, the words it shows on a phone (the list above it holds them as a column head from 768), whether it is ticked, and what ticking does.
type Tick = {
  label: string;
  words?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** A row of a list that opens in place: its name (in a department's colour where it has a `slot`), then a note (a count), a mark and a tick where it has them, and a pencil that shows it opens (on a phone a row with a tick puts its name on a line of its own with the pencil at its end, and its mark, note and tick on a line under it); the whole row is the press that opens what the screen puts under it, and the tick keeps a press of its own (44 px on a phone). The row says only whether it is open; the screen holds that. */
export function OpenableRow({
  name,
  slot,
  note,
  mark,
  tick,
  open,
  onToggle,
  openLabel,
  children,
}: {
  name: string;
  /** A department's colour slot (1 to 9): its name is drawn in the colour the department has on every other screen. */
  slot?: number;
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
        data-tick={tick ? 'true' : undefined}
        onClick={onToggle}
      >
        <Group gap={SPACING.sm} wrap="nowrap" className={classes.side} style={{ minWidth: 0 }}>
          <Text
            {...TYPE.bodyStrong}
            className={classes.name}
            c={slot === undefined ? undefined : deptColour(slot)}
          >
            {name}
          </Text>
          {mark && (
            <span className={classes.mark}>
              <Tag meaning="info">{mark}</Tag>
            </span>
          )}
        </Group>
        <Group gap={SPACING.sm} wrap="nowrap" className={classes.side}>
          {note && (
            <Text {...TYPE.caption} className={classes.note}>
              {note}
            </Text>
          )}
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
