import { SegmentedControl } from '@mantine/core';

/** A switch between the sides of one card: one of a few sides shown at a time, the chosen one marked, each side's words on its own segment across the card's width. */
export function SideSwitch({
  label,
  value,
  sides,
  onChange,
}: {
  label: string;
  value: string;
  sides: { value: string; label: string }[];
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
