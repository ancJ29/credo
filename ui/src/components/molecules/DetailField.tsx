import { Group, Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { FieldLabel } from '../atoms/FieldLabel';
import { Tag } from '../atoms/Tag';
import { ValueBadge } from '../atoms/ValueBadge';
import { PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

// A mark beside a value: its words and the meaning it is drawn in.
export type Mark = { text: string; meaning: 'warning' | 'danger' };

/** A label over its value; with no value, a dash. A mark may stand beside the value, a tag in a meaning, as a licence’s days left; `children` stand in place of the text where the value is a part of its own (a phone with its call button). It takes its words as props. */
export function DetailField({
  label,
  value,
  mark,
  badge,
  children,
}: {
  label: string;
  value?: string;
  mark?: Mark;
  /** The value is a value of a record (a department, a position, a choice), drawn as its badge. */
  badge?: boolean;
  children?: ReactNode;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  return (
    <Stack gap={2}>
      <FieldLabel>{label}</FieldLabel>
      <Group gap="xs">
        {children ??
          (badge && value ? (
            <ValueBadge value={value} />
          ) : (
            <Text {...(phone ? TYPE.fieldValuePhone : { size: 'sm' })}>
              {value === undefined || value === '' ? '—' : value}
            </Text>
          ))}
        {mark && <Tag meaning={mark.meaning}>{mark.text}</Tag>}
      </Group>
    </Stack>
  );
}
