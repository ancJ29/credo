import { Badge } from '@mantine/core';

/** See its gallery entry. */
export function ValueBadge({ value }: { value: string }) {
  return (
    <Badge
      component="span"
      size="md"
      fz="xs"
      tt="none"
      variant="light"
      style={{ flexShrink: 0, maxWidth: '100%' }}
    >
      {value}
    </Badge>
  );
}
