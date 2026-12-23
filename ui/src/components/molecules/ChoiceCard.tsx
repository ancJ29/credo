import { Group, Radio, Stack, Text } from '@mantine/core';
import { CHOICE_CARD, RADII, ROLES, WEIGHTS } from '../../design-system/tokens';

/** One choice of a group of radio cards: a card of at least 56 px holding the radio's circle and the choice's words, which wrap at any letter. The chosen one is framed in the brand's colour, its words weightier, on a pale ground. It stands inside a `Radio.Group`, which holds the value and the change. Given `disabled` the card is dimmed and cannot be picked. Given `small` its words are 14 px, for a short line that holds figures and must stay on one line on a phone (a box's free disk and companies). */
export function ChoiceCard({
  value,
  on,
  children,
  disabled,
  small,
}: {
  value: string;
  on: boolean;
  children: string;
  disabled?: boolean;
  small?: boolean;
}) {
  return (
    <Radio.Card
      value={value}
      radius={RADII.lg}
      p="sm"
      mih={56}
      disabled={disabled}
      style={{
        border: on
          ? '1.5px solid var(--mantine-primary-color-filled)'
          : `1px solid ${ROLES.border}`,
        background: on ? CHOICE_CARD.chosen : undefined,
      }}
    >
      <Group wrap="nowrap" gap="sm" align="center">
        <Radio.Indicator size={22} disabled={disabled} />
        <Stack gap={0} style={{ minWidth: 0 }}>
          <Text
            size={small ? 'sm' : 'md'}
            fw={on ? WEIGHTS.emphasis : undefined}
            c={disabled ? 'dimmed' : undefined}
            style={{ overflowWrap: 'anywhere' }}
          >
            {children}
          </Text>
        </Stack>
      </Group>
    </Radio.Card>
  );
}
