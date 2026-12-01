import { Divider, Stack, Text } from '@mantine/core';
import { Fragment, type ReactNode } from 'react';
import { ROLES, TYPE } from '../../design-system/tokens';

// One act of a record's history: its words, the sentence of what a save changed (already worded, none for an act that changed nothing), and what the screen adds under them: who did it and when, or the other person.
export type ActLine = { id: string; title: string; changed?: string; children: ReactNode };

/** A record's acts one under another, newest first as it is given: each a bold title, the sentence of the fields it changed and the lines under them, with a line between one act and the next. It takes its words as props. */
export function ActList({ acts }: { acts: ActLine[] }) {
  return (
    <Stack gap="sm">
      {acts.map((act, at) => (
        <Fragment key={act.id}>
          {at > 0 && <Divider color={ROLES.border} />}
          <Stack gap={2}>
            <Text {...TYPE.bodyStrong} role="heading" aria-level={4}>
              {act.title}
            </Text>
            {act.changed !== undefined && act.changed !== '' && <Text>{act.changed}</Text>}
            {act.children}
          </Stack>
        </Fragment>
      ))}
    </Stack>
  );
}
