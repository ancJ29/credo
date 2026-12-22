import { Checkbox, Stack } from '@mantine/core';
import { SPACING } from '../../design-system/tokens';

/** The space between the ticks by how close they read: the usual one, closer inside a card, wider in a form's own column. */
const GAPS = { close: SPACING.xs, usual: SPACING.sm, wide: SPACING.lg } as const;

// One tick of a list: its key, its label, whether it is ticked, and where it has them a line under the label and a reason it cannot change.
export type TickLine = {
  key: string;
  label: string;
  ticked: boolean;
  description?: string;
  disabled?: boolean;
};

/** See its gallery entry. */
export function TickList({
  items,
  onChange,
  spacing = 'usual',
}: {
  items: TickLine[];
  onChange: (key: string, ticked: boolean) => void;
  spacing?: 'close' | 'usual' | 'wide';
}) {
  return (
    <Stack gap={GAPS[spacing]}>
      {items.map(({ key, label, ticked, description, disabled }) => (
        <Checkbox
          key={key}
          label={label}
          description={description}
          disabled={disabled}
          checked={ticked}
          onChange={(event) => onChange(key, event.currentTarget.checked)}
        />
      ))}
    </Stack>
  );
}
