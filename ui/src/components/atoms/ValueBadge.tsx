import { Badge } from '@mantine/core';

/** A choice from a list (a contract type) as a small tone: the brand's light shade as the ground and its deep shade as the words, no solid fill, plain case at 12 px at every width, one tone for every value (the word says which). It takes the line's own height and its word is never cut: it is a `span`, so it may stand in a paragraph or a button, and one wider than its line is the line's width with an ellipsis. A person's department and position are never a badge: they are `UnitWords`. */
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
