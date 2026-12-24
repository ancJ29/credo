import { Text, Title } from '@mantine/core';
import { TOKENS, TYPE, WEIGHTS } from '../../design-system/tokens';

/** See its gallery entry. */
export function DoorHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <>
      <Title order={2} size="h3" fw={WEIGHTS.title} ta="center">
        {title}
      </Title>
      {subtitle !== undefined && (
        <Text {...TYPE.caption} ta="center" mb={TOKENS.doorSubtitleGap}>
          {subtitle}
        </Text>
      )}
    </>
  );
}
