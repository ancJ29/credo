import { Group, Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { ActionButton } from '../atoms/ActionButton';
import { FieldLabel } from '../atoms/FieldLabel';
import { Tag } from '../atoms/Tag';
import { ValueBadge } from '../atoms/ValueBadge';
import { PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

// A mark beside a value: its words and the meaning it is drawn in.
export type Mark = { text: string; meaning: 'warning' | 'danger' };

// A value's own act: its words and what a press does.
export type FieldAct = { words: string; onPress: () => void };

/** A label over its value; with no value, a dash. A mark may stand beside the value, a tag in a meaning, as a licence’s days left; `children` stand in place of the text where the value is a part of its own (a phone with its call button). A value's own act (`act`) is a button: on a phone the field and a quiet button in one row, the act at its end; from 768 the field, then a button under it. It takes its words as props. */
export function DetailField({
  label,
  value,
  mark,
  badge,
  slot,
  act,
  children,
}: {
  label: string;
  value?: string;
  mark?: Mark;
  /** The value is a value of a record (a department, a position, a choice), drawn as its badge. */
  badge?: boolean;
  /** A department's colour slot (1 to 9), as its badge elsewhere on the page is drawn (not given, the badge's tone is made from the value). */
  slot?: number;
  /** The value's own act (a code's change, an email's): a button beside the value on a phone, under it from 768. */
  act?: FieldAct;
  children?: ReactNode;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const field = (
    <Stack gap={2}>
      <FieldLabel>{label}</FieldLabel>
      <Group gap="xs">
        {children ??
          (badge && value ? (
            <ValueBadge value={value} slot={slot} />
          ) : (
            <Text {...(phone ? TYPE.fieldValuePhone : { size: 'sm' })}>
              {value === undefined || value === '' ? '—' : value}
            </Text>
          ))}
        {mark && <Tag meaning={mark.meaning}>{mark.text}</Tag>}
      </Group>
    </Stack>
  );
  if (!act) return field;
  return phone ? (
    <Group justify="space-between" wrap="nowrap" align="center">
      {field}
      <ActionButton meaning="quiet" onClick={act.onPress}>
        {act.words}
      </ActionButton>
    </Group>
  ) : (
    <>
      {field}
      <ActionButton meaning="other" onClick={act.onPress}>
        {act.words}
      </ActionButton>
    </>
  );
}
