import { Group, List, Paper, Text, VisuallyHidden } from '@mantine/core';
import { IconCheck, IconSquareDashed } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { TONES } from '../../design-system/tokens';
import { useIconSizes } from '../../iconSizes';

// One rule, in words, and whether it is met now.
export type CheckLine = { text: string; met: boolean };

/** See its gallery entry. */
export function CheckList({ lines }: { lines: CheckLine[] }) {
  const { t } = useTranslation();
  const icons = useIconSizes();
  return (
    <Paper withBorder p="sm">
      <List spacing="xs" listStyleType="none">
        {lines.map(({ text, met }) => (
          <List.Item key={text} data-met={met}>
            <Group gap="xs" wrap="nowrap" c={met ? TONES.success : 'dimmed'}>
              {met ? (
                <IconCheck size={icons.field} aria-hidden />
              ) : (
                <IconSquareDashed size={icons.field} aria-hidden />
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
