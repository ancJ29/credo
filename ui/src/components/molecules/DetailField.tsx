import { Box, Group, Stack, Text } from '@mantine/core';
import { IconPencil } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { ActionButton } from '../atoms/ActionButton';
import { IconAction } from '../atoms/IconAction';
import { FieldLabel } from '../atoms/FieldLabel';
import { Tag } from '../atoms/Tag';
import { ValueBadge } from '../atoms/ValueBadge';
import { ICON_SIZES, PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

/** A mark beside a value: its words and the meaning it is drawn in. */
export type Mark = { text: string; meaning: 'warning' | 'danger' };

/** A value's own act: its words and what a press does. Given `pencil`, it is the change of the value beside it: a pencil, its words the accessible name. */
export type FieldAct = { words: string; onPress: () => void; pencil?: boolean };

/** See its gallery entry. */
export function DetailField({
  label,
  value,
  mark,
  badge,
  act,
  children,
}: {
  label: string;
  value?: ReactNode;
  mark?: Mark;
  /** The value is a choice from a list (a contract type), drawn as its tone, its `value` then its words. */
  badge?: boolean;
  /** The value's own act (a code's change, an email's): a pencil right beside the value, or a button beside it on a phone, under it from 768. */
  act?: FieldAct;
  children?: ReactNode;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const pencil = act?.pencil ? act : undefined;
  const field = (
    <Stack gap={2} miw={0}>
      <FieldLabel>{label}</FieldLabel>
      {/* a pencil never leaves its value's line: a long value wraps inside the room left of it */}
      <Group gap="xs" wrap={pencil && 'nowrap'} align={pencil && !phone ? 'flex-start' : undefined}>
        {children ??
          (badge && value ? (
            <ValueBadge value={value as string} />
          ) : (
            <Text
              {...(phone ? TYPE.fieldValuePhone : { size: 'sm' })}
              style={{ overflowWrap: 'anywhere' }}
            >
              {value === undefined || value === '' ? '—' : value}
            </Text>
          ))}
        {mark && <Tag meaning={mark.meaning}>{mark.text}</Tag>}
        {pencil && (
          // The press stands over and under its line, never making it taller than the value's own.
          // From 768 that line is the value's first, of the value's own height.
          <Box
            fz={phone ? undefined : 'sm'}
            lh={phone ? undefined : 'sm'}
            style={{ display: 'flex', alignItems: 'center', height: '1lh' }}
          >
            <IconAction
              label={pencil.words}
              icon={<IconPencil size={ICON_SIZES.field} />}
              onClick={pencil.onPress}
            />
          </Box>
        )}
      </Group>
    </Stack>
  );
  if (!act || pencil) return field;
  return phone ? (
    <Group justify="space-between" wrap="nowrap" align="center">
      {field}
      <Box style={{ flexShrink: 0 }}>
        <ActionButton meaning="quiet" onClick={act.onPress}>
          {act.words}
        </ActionButton>
      </Box>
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
