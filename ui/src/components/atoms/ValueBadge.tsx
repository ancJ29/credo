import type { ReactNode } from 'react';
import { Badge, Group, Stack } from '@mantine/core';
import { hashFrom, PHONE_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import classes from './ValueBadge.module.css';

/** A department as a badge draws it: its name and its colour slot (1 to 9). */
export type DepartmentValue = { name: string; slot: number };

/** A value of a record (a department, a position, a choice) as a small solid chip. A department, given its `slot`, is filled with its own colour (`--credo-dept-<slot>`, white words); any other value has its tone made from the value alone (`hashFrom`), so the same value reads the same everywhere. On a phone its word is plain case at 12 px, on a PC small capitals. It takes the line's own height and its word is never cut: it is a `span`, so it may stand in a paragraph or a button, and one wider than its line is the line's width with an ellipsis; with `whole` it keeps its whole word at any width (a table cell's), never the line's width. */
export function ValueBadge({
  value,
  slot,
  whole,
}: {
  value: string;
  slot?: number;
  whole?: boolean;
}) {
  const { color, ink } = hashFrom(value);
  const phone = useMatches(null, PHONE_QUERY);
  return (
    <Badge
      component="span"
      // On a phone the word is plain case at the theme's `xs` (12 px), one step larger than the PC's capitals.
      size={phone ? 'md' : 'sm'}
      fz={phone ? 'xs' : undefined}
      tt={phone ? 'none' : undefined}
      variant="filled"
      color={slot === undefined ? color : undefined}
      bg={slot === undefined ? undefined : `var(--credo-dept-${slot})`}
      c={slot === undefined ? ink : 'white'}
      style={whole ? undefined : { flexShrink: 0, maxWidth: '100%' }}
      classNames={whole ? { root: classes.root, label: classes.label } : undefined}
    >
      {value}
    </Badge>
  );
}

/** A head's line under a name: its plain words (a short name, a code) and then the values that are badges (a department given as its `{ name, slot }`, drawn in its colour), the missing ones left out; the badges wrap onto a second line where they do not fit. With `below` (a phone's head) the badges sit on a line of their own under the words, left-aligned with them and wrapping where they do not fit. */
export function ValueLine({
  text,
  values,
  below,
}: {
  text: ReactNode;
  values: (string | DepartmentValue | null)[];
  below?: boolean;
}) {
  const shown = values.filter((value): value is string | DepartmentValue => !!value);
  const badges = shown.map((value, at) =>
    typeof value === 'string' ? (
      <ValueBadge key={`${at}-${value}`} value={value} />
    ) : (
      <ValueBadge key={`${at}-${value.name}`} value={value.name} slot={value.slot} />
    ),
  );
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

/** A head's line, or nothing where there is nothing to show (no words and no value), so a head draws no empty line under a name; `below` as `ValueLine`'s. */
export const valueLine = (
  text: ReactNode,
  values: (string | DepartmentValue | null)[],
  below?: boolean,
) =>
  text || values.some(Boolean) ? <ValueLine text={text} values={values} below={below} /> : null;
