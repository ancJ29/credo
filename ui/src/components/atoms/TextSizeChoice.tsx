import { SegmentedControl, Text } from '@mantine/core';
import { WEIGHTS } from '../../design-system/tokens';

/** The user menu's text-size row on a phone: its name and the sizes as a segmented control, each segment 44 px tall; a press applies at once. It holds nothing: the screen gives the choices and says which is chosen. */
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
            minHeight: 'calc(44px * var(--credo-scale, 1))',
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
