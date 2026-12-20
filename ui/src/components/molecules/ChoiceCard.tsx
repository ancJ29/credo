import { Group, Radio, Stack, Text } from '@mantine/core';
import { CHOICE_CARD, RADII, ROLES, WEIGHTS } from '../../design-system/tokens';

/** One choice of a group of radio cards: a card of at least 56 px holding the radio's circle and the choice's words (they wrap at any letter), framed in the brand's colour and weightier words, on a pale ground, while it is the one chosen. It stands inside a `Radio.Group`, which holds the value and the change. */
export function ChoiceCard({
  value,
  on,
  children,
}: {
  value: string;
  on: boolean;
  children: string;
}) {
  return (
    <Radio.Card
      value={value}
      radius={RADII.lg}
      p="sm"
      mih={56}
      style={{
        border: on
          ? '1.5px solid var(--mantine-primary-color-filled)'
          : `1px solid ${ROLES.border}`,
        background: on ? CHOICE_CARD.chosen : undefined,
      }}
    >
      <Group wrap="nowrap" gap="sm" align="center">
        <Radio.Indicator size={22} />
        <Stack gap={0} style={{ minWidth: 0 }}>
          <Text size="md" fw={on ? WEIGHTS.emphasis : undefined} style={{ overflowWrap: 'anywhere' }}>
            {children}
          </Text>
        </Stack>
      </Group>
    </Radio.Card>
  );
}
