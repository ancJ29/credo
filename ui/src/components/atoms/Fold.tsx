import { Accordion, Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { TYPE, WEIGHTS } from '../../design-system/tokens';

/** A folded block of a form, closed until a press opens it: its title and a line naming what it holds, over what is inside. */
export function Fold({
  title,
  line,
  children,
}: {
  title: string;
  line: string;
  children: ReactNode;
}) {
  return (
    <Accordion variant="contained" chevronPosition="right">
      <Accordion.Item value="fold">
        <Accordion.Control>
          <Stack gap={0}>
            <Text fw={WEIGHTS.emphasis}>{title}</Text>
            <Text {...TYPE.caption}>{line}</Text>
          </Stack>
        </Accordion.Control>
        <Accordion.Panel>{children}</Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}
