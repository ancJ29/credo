import { SegmentedControl } from '@mantine/core';

// One side of the switch: its key and its words.
export type Side = { value: string; label: string };

/** A switch between the sides of one card: one of a few sides shown at a time, the chosen one marked, each side's words on its own segment across the card's width. It holds nothing: the screen says which side is chosen. */
export function SideSwitch({
  label,
  value,
  sides,
  onChange,
}: {
  label: string;
  value: string;
  sides: Side[];
  onChange: (value: string) => void;
}) {
  return (
    <SegmentedControl
      fullWidth
      size="sm"
      aria-label={label}
      value={value}
      data={sides}
      onChange={onChange}
    />
  );
}
