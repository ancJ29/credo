import { Group, Paper, Text, ThemeIcon } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { TONES } from '../design-system/tokens';
import classes from './settings.module.css';

/** The bar a group shows while it holds unsaved changes: the group named, why it cannot be saved yet if so, Undo, and the one Save of that group. */
export function SettingsSaveBar({
  group,
  problem,
  saving,
  onUndo,
}: {
  /** The group's name, as the list shows it. */
  group: string;
  /** What is missing before it can be saved, or none. */
  problem: string | null;
  saving: boolean;
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Paper withBorder shadow="md" p="sm" className={classes.bar} data-testid="save-bar">
      <Group justify="space-between" gap="md">
        <Group gap="xs" wrap="nowrap">
          <ThemeIcon size={8} radius="xl" color={TONES.warning} aria-hidden>
            {null}
          </ThemeIcon>
          <div>
            <Text>{t('settings.dirty', { group })}</Text>
            {problem && (
              <Text size="sm" c={TONES.danger}>
                {problem}
              </Text>
            )}
          </div>
        </Group>
        <Group gap="xs">
          <ActionButton meaning="other" onClick={onUndo}>
            {t('settings.undo')}
          </ActionButton>
          <ActionButton meaning="main" submit busy={saving} disabled={problem !== null}>
            {t('settings.save')}
          </ActionButton>
        </Group>
      </Group>
    </Paper>
  );
}
