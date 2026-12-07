import { SegmentedControl, VisuallyHidden } from '@mantine/core';
import { IconCheck, IconMinus, IconX } from '@tabler/icons-react';
import { ICON_SIZES, PRESS_QUERY, TONES } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

// How one permission is decided: by the units above, allowed, or refused.
export type Decision = 'follow' | 'allow' | 'refuse';

// The icon of each choice, as the compact form draws it: a dash for follow, a tick for allow, a cross for refuse.
export const DECISION_ICONS = { follow: IconMinus, allow: IconCheck, refuse: IconX } as const;

/** The three choices of one permission: follow the units above, allow, refuse. The chosen one is filled by hand only: green for allow, dark grey for refuse; the default (follow) is drawn pale, light grey with dark words, so a choice made by hand stands out on a page of defaults. Its text at the small body size, every segment 44 px tall below 1200, and the whole width of the block it is put in (the row gives it a fixed column on a PC and the full width under the label on a phone). Given `compact`, each choice is an icon (a dash, a tick, a cross) named by its word for a reader of the screen and on hover, for a table's cell; the default is still drawn pale, and each segment is 44 px wide and tall where a finger presses. It holds nothing: the screen says which is chosen. */
export function PermissionChoice({
  label,
  value,
  words,
  onChange,
  compact,
}: {
  label: string;
  value: Decision;
  words: Record<Decision, string>;
  onChange: (value: Decision) => void;
  compact?: boolean;
}) {
  const press = useMatches(null, PRESS_QUERY);
  return (
    <SegmentedControl
      size="sm"
      fullWidth
      aria-label={label}
      color={value === 'allow' ? TONES.success : value === 'refuse' ? 'gray' : undefined}
      // Mantine writes its own colour variables (the root's, the label's) from the `color` prop after
      // `styles`, so the default sets no colour and the root's variables below are the only ones.
      styles={{
        ...(value === 'follow'
          ? {
              root: {
                '--sc-color': 'var(--credo-border)',
                '--sc-label-color': 'var(--credo-text)',
              },
            }
          : {}),
        ...(press
          ? {
              label: {
                minHeight: 44,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                ...(compact ? { minWidth: 44 } : {}),
              },
            }
          : {}),
      }}
      value={value}
      onChange={(next) => onChange(next)}
      data={(['follow', 'allow', 'refuse'] as const).map((key) => {
        const Icon = DECISION_ICONS[key];
        return {
          value: key,
          label: compact ? (
            <span title={words[key]} style={{ display: 'inline-flex' }}>
              <Icon size={ICON_SIZES.field} aria-hidden />
              <VisuallyHidden>{words[key]}</VisuallyHidden>
            </span>
          ) : (
            words[key]
          ),
        };
      })}
    />
  );
}
