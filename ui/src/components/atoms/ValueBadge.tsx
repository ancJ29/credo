import { Badge, Group, Stack } from '@mantine/core';
import { hashFrom } from '../../design-system/tokens';

/** A value of a record (a department, a position, a choice) as a small solid chip: its tone is made from the value alone (`hashFrom`), so the same value reads the same everywhere. It takes the line's own height and its word is never cut. */
export function ValueBadge({ value }: { value: string }) {
  const { color, ink } = hashFrom(value);
  return (
    <Badge size="sm" variant="filled" color={color} c={ink} style={{ flexShrink: 0 }}>
      {value}
    </Badge>
  );
}

/** A head's line under a name: its plain words (a short name, a code) and then the values that are badges, the missing ones left out. With `below` (a phone's head) the badges sit on a line of their own under the words, left-aligned with them and wrapping where they do not fit. */
export function ValueLine({
  text,
  values,
  below,
}: {
  text: string;
  values: (string | null)[];
  below?: boolean;
}) {
  const shown = values.filter((value): value is string => !!value);
  const badges = shown.map((value) => <ValueBadge key={value} value={value} />);
  if (below) {
    return (
      <Stack component="span" gap={4} align="flex-start">
        {text}
        {badges.length > 0 && (
          <Group component="span" gap={6} wrap="wrap">
            {badges}
          </Group>
        )}
      </Stack>
    );
  }
  return (
    <Group component="span" gap={6} wrap="wrap" display="inline-flex">
      {text}
      {badges}
    </Group>
  );
}
