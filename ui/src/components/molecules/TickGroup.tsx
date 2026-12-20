import { Checkbox, Paper, Stack } from '@mantine/core';
import { ROLES, SPACING } from '../../design-system/tokens';

// One item of a group: its key, its label and whether it is ticked.
type TickItem = { key: string; label: string; ticked: boolean };

/** A tick for a whole group over its items: ticked when every item is, a dash when some are, empty when none; pressed, it ticks all, or clears all when all were ticked. The items sit indented in a tinted box under it, each its own tick. */
export function TickGroup({
  label,
  items,
  onChange,
}: {
  label: string;
  items: TickItem[];
  onChange: (key: string, ticked: boolean) => void;
}) {
  const all = items.every((item) => item.ticked);
  const some = items.some((item) => item.ticked);
  return (
    <Stack gap={SPACING.xs}>
      <Checkbox
        label={label}
        checked={all}
        indeterminate={some && !all}
        onChange={() => items.forEach((item) => onChange(item.key, !all))}
      />
      <Paper p={SPACING.sm} ml={SPACING.lg} style={{ background: ROLES['surface-sunken'] }}>
        <Stack gap={SPACING.xs}>
          {items.map((item) => (
            <Checkbox
              key={item.key}
              label={item.label}
              checked={item.ticked}
              onChange={(event) => onChange(item.key, event.currentTarget.checked)}
            />
          ))}
        </Stack>
      </Paper>
    </Stack>
  );
}
