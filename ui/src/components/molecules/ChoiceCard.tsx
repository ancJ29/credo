import { Group, Radio, Stack, Text } from '@mantine/core';
import { RADII, ROLES, WEIGHTS } from '../../design-system/tokens';

/** See its gallery entry. */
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
        background: on ? ROLES['brand-tint'] : undefined,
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
