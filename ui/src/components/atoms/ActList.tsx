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
import { ICON_SIZES, PHONE_QUERY, ROLES, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

// The kinds of act, one icon each.
export type ActKind = 'order' | 'delivery' | 'customer' | 'product' | 'person' | 'key' | 'setting';

const PRESS = 44;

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
  title: string;
  object?: ReactNode;
  changed?: string;
  at: ReactNode;
  // The day it was done, as its heading reads (already written): the rows of one day, next to each other, sit under one heading, and `at` is then the time alone. None: no heading.
  day?: string;
  // The page the act opens on a phone, where the whole row is the press (rule 19); none where the act names nothing, and the row is then no press. Ignored from the tablet.
  to?: string;
};

/** A record's acts one under another (each title a heading one level under the section's title, which on a phone is the section's own level: the history has no title over its rows there), newest first as it is given, each a plain row across the full width with a hairline between one and the next: the kind's icon, the act's words and what it was done to, the time at the row's end (under the words on a phone, muted), and under them the sentence of the fields a save changed. Rows given a `day` sit under a grey sentence-case heading a day, at every width. A row given `to` is, on a phone, one press of 44 px at least with a chevron at its end. It takes its words as props. */
export function ActList({ acts }: { acts: ActLine[] }) {
  const phone = useMatches(null, PHONE_QUERY);
  const grouped = acts.some((act) => act.day !== undefined);
  const level = phone ? 3 : 4;
  return (
    <Stack gap="sm" w="100%">
      {acts.map((act, at) => {
        const Icon = ICONS[act.kind];
        const heading = act.day !== undefined && act.day !== acts[at - 1]?.day;
        const target = phone ? act.to : undefined;
        const words = (
          <Group gap="xs" align="center" style={{ minWidth: 0 }}>
            <Text {...TYPE.bodyStrong} role="heading" aria-level={grouped ? level + 1 : level}>
              {act.title}
            </Text>
            {act.object}
          </Group>
        );
        const when = (
          <Text {...TYPE.caption} style={{ flex: 'none' }}>
            {act.at}
          </Text>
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
              <Icon size={ICON_SIZES.field} />
            </Box>
            <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
              {phone ? (
                <>
                  {words}
                  {when}
                </>
              ) : (
                <Group justify="space-between" wrap="nowrap" align="flex-start" w="100%">
                  {words}
                  {when}
                </Group>
              )}
              {act.changed !== undefined && act.changed !== '' && <Text>{act.changed}</Text>}
            </Stack>
            {target !== undefined && (
              <Box c="dimmed" style={{ flex: 'none', alignSelf: 'center' }} aria-hidden>
                <IconChevronRight size={ICON_SIZES.field} />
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
