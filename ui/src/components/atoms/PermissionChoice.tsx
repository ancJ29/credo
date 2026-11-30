import { SegmentedControl } from '@mantine/core';
import { TONES } from '../../design-system/tokens';
import { usePhone } from '../../usePhone';

/** How one permission is decided: by the units above, allowed, or refused. */
export type Decision = 'follow' | 'allow' | 'refuse';

/** The three choices of one permission: follow the units above, allow, refuse. The chosen one is filled (green for allow, grey otherwise) and every segment is 44 px tall on a phone, the whole width of its row there. It holds nothing: the screen says which is chosen. */
export function PermissionChoice({
  label,
  value,
  words,
  onChange,
}: {
  label: string;
  value: Decision;
  /** The words of the three choices. */
  words: Record<Decision, string>;
  onChange: (value: Decision) => void;
}) {
  const phone = usePhone();
  return (
    <SegmentedControl
      size="xs"
      fullWidth={phone}
      aria-label={label}
      color={value === 'allow' ? TONES.success : 'gray'}
      styles={
        phone ? { label: { minHeight: 44, display: 'flex', alignItems: 'center' } } : undefined
      }
      value={value}
      onChange={(next) => onChange(next as Decision)}
      data={(['follow', 'allow', 'refuse'] as const).map((key) => ({
        value: key,
        label: words[key],
      }))}
    />
  );
}
