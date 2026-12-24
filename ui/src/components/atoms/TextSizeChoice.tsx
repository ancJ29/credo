import { SegmentedControl, Text } from '@mantine/core';
import { PRESS, WEIGHTS } from '../../design-system/tokens';

/** See its gallery entry. */
export function TextSizeChoice({
  label,
  value,
  data,
  onChange,
}: {
  label: string;
  value: string;
  data: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div style={{ padding: '0.5rem 1rem 0.75rem' }}>
      <Text fw={WEIGHTS.emphasis} mb={6}>
        {label}
      </Text>
      <SegmentedControl
        fullWidth
        aria-label={label}
        styles={{
          label: {
            minHeight: PRESS,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          },
        }}
        value={value}
        onChange={onChange}
        data={data}
      />
    </div>
  );
}
