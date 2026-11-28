import { Group, Stack, Text } from '@mantine/core';
import { FieldLabel } from '../atoms/FieldLabel';
import { Tag } from '../atoms/Tag';

// A mark beside a value: its words and the meaning it is drawn in.
export type Mark = { text: string; meaning: 'warning' | 'danger' };

/** A label over its value; with no value, a dash. A mark may stand beside the value, a tag in a meaning, as a licence’s days left. It takes its words as props. */
export function DetailField({
  label,
  value,
  mark,
}: {
  label: string;
  value?: string;
  mark?: Mark;
}) {
  return (
    <Stack gap={2}>
      <FieldLabel>{label}</FieldLabel>
      <Group gap="xs">
        <Text size="sm">{value === undefined || value === '' ? '—' : value}</Text>
        {mark && <Tag meaning={mark.meaning}>{mark.text}</Tag>}
      </Group>
    </Stack>
  );
}
