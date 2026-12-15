import { ActionIcon, Group, TextInput } from '@mantine/core';
import { IconMinus, IconPlus } from '@tabler/icons-react';
import { PRESS, PRESS_QUERY } from '../../design-system/tokens';
import { useIconSizes } from '../../iconSizes';
import { useMatches } from '../../useMatches';

/** The most a box takes: three figures, so that no typed number grows past what a page can say. */
export const COUNT_MAX = 999;

/** A number she gives by pressing, or by typing in the box between the two presses: a minus, a box and a plus. An empty box is none (`null`) and shows a dash; the minus stops at none, and the plus from none gives one. What is typed is only figures, and the number keyboard opens on a phone. A press is 44 px below 1200 and the height of a small input from 1200, as every press. */
export function CountBox({
  value,
  onChange,
  label,
  lessLabel,
  moreLabel,
  invalid,
  disabled,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  label: string;
  lessLabel: string;
  moreLabel: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const press = useMatches(null, PRESS_QUERY);
  const icons = useIconSizes();
  const size = press ? PRESS : 'input-sm';
  return (
    <Group gap={4} wrap="nowrap">
      <ActionIcon
        variant="default"
        size={size}
        aria-label={lessLabel}
        disabled={disabled || value === null || value === 0}
        onClick={() => onChange(Math.max(Number(value) - 1, 0))}
      >
        <IconMinus size={icons.button} aria-hidden />
      </ActionIcon>
      <TextInput
        aria-label={label}
        inputMode="numeric"
        placeholder="—"
        value={value === null ? '' : String(value)}
        error={invalid ? true : undefined}
        disabled={disabled}
        w={64}
        styles={{ input: { textAlign: 'center', height: press ? PRESS : undefined } }}
        onChange={(event) => {
          const figures = event.currentTarget.value.replace(/\D/g, '');
          onChange(figures === '' ? null : Math.min(Number(figures), COUNT_MAX));
        }}
      />
      <ActionIcon
        variant="default"
        size={size}
        aria-label={moreLabel}
        disabled={disabled || value === COUNT_MAX}
        onClick={() => onChange(value === null ? 1 : value + 1)}
      >
        <IconPlus size={icons.button} aria-hidden />
      </ActionIcon>
    </Group>
  );
}
