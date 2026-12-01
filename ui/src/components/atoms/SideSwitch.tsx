import { SegmentedControl, Text } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { PHONE_QUERY } from '../../design-system/tokens';

// One side of the switch: its key and its words, and the count of what it holds where it has one.
export type Side = { value: string; label: string; count?: number };

/** A switch between the sides of one card: one of a few sides shown at a time, the chosen one marked, each side’s words on its own segment across the card’s width, and after them its count (what the side holds, in muted text) where it is given one. It is 44 px tall on a phone. It holds nothing: the screen says which side is chosen. */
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
  const phone = useMediaQuery(PHONE_QUERY);
  return (
    <SegmentedControl
      fullWidth
      size="sm"
      aria-label={label}
      value={value}
      // The control’s own padding is 4 px each side, so its segments are 36 px for 44 in all.
      styles={
        phone ? { label: { minHeight: 36, display: 'flex', alignItems: 'center' } } : undefined
      }
      data={sides.map(({ value: key, label: words, count }) => ({
        value: key,
        label:
          count === undefined ? (
            words
          ) : (
            <>
              {words}{' '}
              <Text span inherit c="var(--credo-text-muted)">
                {count}
              </Text>
            </>
          ),
      }))}
      onChange={onChange}
    />
  );
}
