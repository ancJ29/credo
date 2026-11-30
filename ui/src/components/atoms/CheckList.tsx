import { Group, List, Paper, Text, VisuallyHidden } from '@mantine/core';
import { IconCheck, IconSquareDashed } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, TONES } from '../../design-system/tokens';

// One rule, in words, and whether it is met now.
export type CheckLine = { text: string; met: boolean };

/** A framed list of rules, each ticked in the success tone when it is met and marked dimmed with a square dashed box when it is not, as a password is typed; a reader of the screen hears each one's state. */
export function CheckList({ lines }: { lines: CheckLine[] }) {
  const { t } = useTranslation();
  return (
    <Paper withBorder p="sm">
      <List spacing="xs" listStyleType="none">
        {lines.map(({ text, met }) => (
          <List.Item key={text} data-met={met}>
            <Group gap="xs" wrap="nowrap" c={met ? TONES.success : 'dimmed'}>
              {met ? (
                <IconCheck size={ICON_SIZES.field} aria-hidden />
              ) : (
                <IconSquareDashed size={ICON_SIZES.field} aria-hidden />
              )}
              <Text span inherit>
                {text}
              </Text>
              <VisuallyHidden>{met ? t('parts.met') : t('parts.unmet')}</VisuallyHidden>
            </Group>
          </List.Item>
        ))}
      </List>
    </Paper>
  );
}
