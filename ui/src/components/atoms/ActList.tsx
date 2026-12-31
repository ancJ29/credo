import { Box, Divider, Group, Stack, Text } from '@mantine/core';
import {
  IconBox,
  IconChevronRight,
  IconClipboardList,
  IconKey,
  IconSettings,
  IconTruckDelivery,
  IconUser,
  IconUsers,
} from '@tabler/icons-react';
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router';
import { PHONE_QUERY, PRESS, ROLES, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { useIconSizes } from '../../iconSizes';

// The kinds of act, one icon each.
export type ActKind = 'order' | 'delivery' | 'customer' | 'product' | 'person' | 'key' | 'setting';

const ICONS: Record<ActKind, typeof IconUser> = {
  order: IconClipboardList,
  delivery: IconTruckDelivery,
  customer: IconUsers,
  product: IconBox,
  person: IconUser,
  key: IconKey,
  setting: IconSettings,
};

// One act of a record's history: its kind, its words (a short verb phrase), what it was done to (already drawn: a person with their letter, or a record's code, a link), the sentence of what a save changed (already worded, none for an act that changed nothing) and when (already written).
export type ActLine = {
  id: string;
  kind: ActKind;
  title: ReactNode;
  object?: ReactNode;
  changed?: string;
  at: ReactNode;
  // The day it was done, as its heading reads (already written): the rows of one day, next to each other, sit under one heading, and `at` is then the time alone. None: no heading.
  day?: string;
  // The page the act opens on a phone, where the whole row is the press (rule 19); none where the act names nothing, and the row is then no press. Ignored from the tablet.
  to?: string;
};

/** See its gallery entry. */
export function ActList({ acts }: { acts: ActLine[] }) {
  const phone = useMatches(null, PHONE_QUERY);
  const icons = useIconSizes();
  const grouped = acts.some((act) => act.day !== undefined);
  const level = phone ? 3 : 4;
  return (
    <Stack gap="sm" w="100%">
      {acts.map((act, at) => {
        const Icon = ICONS[act.kind];
        const heading = act.day !== undefined && act.day !== acts[at - 1]?.day;
        const target = phone ? act.to : undefined;
        const title = (
          <Text {...TYPE.bodyStrong} role="heading" aria-level={grouped ? level + 1 : level}>
            {act.title}
          </Text>
        );
        const when = (
          <Text {...TYPE.caption} style={{ flex: 'none' }}>
            {act.at}
          </Text>
        );
        // A phone's second line: who (or what) and when, wrapping only where a name is long.
        const whoWhen = act.object ? (
          <Group gap="xs" align="center">
            <Group gap="xs" wrap="nowrap">
              {act.object}
              <Text {...TYPE.caption} aria-hidden>
                ·
              </Text>
            </Group>
            {when}
          </Group>
        ) : (
          when
        );
        const row = (
          <Group gap="sm" wrap="nowrap" align="flex-start" w="100%">
            <Box
              c={ROLES['on-brand-tint']}
              bg={ROLES['brand-tint']}
              w={28}
              h={28}
              style={{
                flex: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 'var(--mantine-radius-sm)',
              }}
              aria-hidden
            >
              <Icon size={icons.field} />
            </Box>
            <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
              {phone ? (
                <>
                  {title}
                  {whoWhen}
                </>
              ) : (
                <Group justify="space-between" wrap="nowrap" align="flex-start" w="100%">
                  <Group gap="xs" align="center" style={{ minWidth: 0 }}>
                    {title}
                    {act.object}
                  </Group>
                  {when}
                </Group>
              )}
              {act.changed !== undefined && act.changed !== '' && <Text>{act.changed}</Text>}
            </Stack>
            {target !== undefined && (
              <Box c="dimmed" style={{ flex: 'none', alignSelf: 'center' }} aria-hidden>
                <IconChevronRight size={icons.field} />
              </Box>
            )}
          </Group>
        );
        return (
          <Fragment key={act.id}>
            {heading && (
              <Text {...TYPE.caption} role="heading" aria-level={level}>
                {act.day}
              </Text>
            )}
            {at > 0 && !heading && <Divider color={ROLES.border} />}
            {target !== undefined ? (
              <Box
                component={Link}
                to={target}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  minHeight: PRESS,
                  color: 'inherit',
                  textDecoration: 'none',
                }}
              >
                {row}
              </Box>
            ) : (
              row
            )}
          </Fragment>
        );
      })}
    </Stack>
  );
}
