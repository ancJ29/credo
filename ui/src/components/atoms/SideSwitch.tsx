import { SegmentedControl, Text } from '@mantine/core';
import { PRESS, PRESS_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

// One side of the switch: its key and its words, and the count of what it holds where it has one.
export type Side = { value: string; label: string; count?: number };

/** See its gallery entry. */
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
  const phone = useMatches(null, PRESS_QUERY);
  return (
    <SegmentedControl
      fullWidth
      size="sm"
      aria-label={label}
      value={value}
      // Each segment is a press of 44 px (rule 26), inside the control’s own 4 px of padding.
      styles={
        phone
          ? {
              label: {
                minHeight: PRESS,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              },
            }
          : undefined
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
