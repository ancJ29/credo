import { Accordion, Stack, Text } from '@mantine/core';
import { type ReactNode, useId } from 'react';
import { TYPE, WEIGHTS } from '../../design-system/tokens';

/** A folded block of a form, closed until a press opens it: its title, which names the press, and a line naming what it holds, which describes it, over what is inside. */
export function Fold({
  title,
  line,
  children,
}: {
  title: string;
  line: string;
  children: ReactNode;
}) {
  const lineId = useId();
  return (
    <Accordion variant="contained" chevronPosition="right">
      <Accordion.Item value="fold">
        <Accordion.Control aria-label={title} aria-describedby={lineId}>
          <Stack gap={0}>
            <Text fw={WEIGHTS.emphasis}>{title}</Text>
            <Text id={lineId} {...TYPE.caption}>
              {line}
            </Text>
          </Stack>
        </Accordion.Control>
        <Accordion.Panel>{children}</Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}
