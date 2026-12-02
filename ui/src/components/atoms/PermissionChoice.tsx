import { SegmentedControl } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { PHONE_QUERY, TONES } from '../../design-system/tokens';

// How one permission is decided: by the units above, allowed, or refused.
export type Decision = 'follow' | 'allow' | 'refuse';

/** The three choices of one permission: follow the units above, allow, refuse. The chosen one is filled (green for allow, grey otherwise), its text at the small body size, every segment 44 px tall on a phone, and the whole width of the block it is put in (the row gives it a fixed column on a PC and the full width under the label on a phone). It holds nothing: the screen says which is chosen. */
export function PermissionChoice({
  label,
  value,
  words,
  onChange,
}: {
  label: string;
  value: Decision;
  words: Record<Decision, string>;
  onChange: (value: Decision) => void;
}) {
  const phone = useMediaQuery(PHONE_QUERY);
  return (
    <SegmentedControl
      size="sm"
      fullWidth
      aria-label={label}
      color={value === 'allow' ? TONES.success : 'gray'}
      styles={
        phone ? { label: { minHeight: 44, display: 'flex', alignItems: 'center' } } : undefined
      }
      value={value}
      onChange={(next) => onChange(next)}
      data={(['follow', 'allow', 'refuse'] as const).map((key) => ({
        value: key,
        label: words[key],
      }))}
    />
  );
}
