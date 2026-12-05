import { Box, Divider, Group, Stack, Text } from '@mantine/core';
import {
  IconBox,
  IconClipboardList,
  IconKey,
  IconSettings,
  IconTruckDelivery,
  IconUser,
  IconUsers,
} from '@tabler/icons-react';
import { Fragment, type ReactNode } from 'react';
import { ICON_SIZES, PHONE_QUERY, ROLES, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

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
  title: string;
  object?: ReactNode;
  changed?: string;
  at: ReactNode;
};

/** A record's acts one under another (each title a heading one level under the section's title, which on a phone is the section's own level: the history has no title over its rows there), newest first as it is given, each a plain row across the full width with a hairline between one and the next: the kind's icon, the act's words and what it was done to, the time at the row's end (under the words on a phone, muted), and under them the sentence of the fields a save changed. It takes its words as props. */
export function ActList({ acts }: { acts: ActLine[] }) {
  const phone = useMatches(null, PHONE_QUERY);
  return (
    <Stack gap="sm" w="100%">
      {acts.map((act, at) => {
        const Icon = ICONS[act.kind];
        const words = (
          <Group gap="xs" align="center" style={{ minWidth: 0 }}>
            <Text {...TYPE.bodyStrong} role="heading" aria-level={phone ? 3 : 4}>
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
        return (
          <Fragment key={act.id}>
            {at > 0 && <Divider color={ROLES.border} />}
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
            </Group>
          </Fragment>
        );
      })}
    </Stack>
  );
}
