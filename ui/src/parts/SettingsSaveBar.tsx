import { Box, Group, Paper, Text, ThemeIcon } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { TONES } from '../design-system/tokens';
import classes from './settings.module.css';

/** The bar a group shows while it holds unsaved changes: how many, in which group, which fields, why it cannot be saved yet if so, Undo (quiet) and the one Save of that group (on a phone, "Save"). */
export function SettingsSaveBar({
  group,
  fields,
  problem,
  saving,
  onUndo,
}: {
  /** The group's name, as the landing shows it. */
  group: string;
  /** The names of the fields that changed, in the order the group draws them. */
  fields: readonly string[];
  /** What is missing before it can be saved, or none. */
  problem: string | null;
  saving: boolean;
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  const save = (
    <ActionButton meaning="main" submit busy={saving} disabled={problem !== null}>
      {t('settings.save')}
    </ActionButton>
  );
  return (
    <Paper withBorder shadow="md" p="sm" className={classes.bar} data-testid="save-bar">
      <Group justify="space-between" gap="md">
        <Group gap="xs" wrap="nowrap">
          <ThemeIcon size={8} radius="xl" color={TONES.warning} aria-hidden>
            {null}
          </ThemeIcon>
          <div>
            <Text>
              {t(fields.length === 1 ? 'settings.dirty' : 'settings.dirtyMany', {
                count: fields.length,
                group,
                fields: fields.join(', '),
              })}
            </Text>
            {problem && (
              <Text size="sm" c={TONES.danger}>
                {problem}
              </Text>
            )}
          </div>
        </Group>
        <Group gap="xs">
          <ActionButton meaning="quiet" onClick={onUndo}>
            {t('settings.undo')}
          </ActionButton>
          <Box visibleFrom="sm">{save}</Box>
          <Box hiddenFrom="sm">
            <ActionButton meaning="main" submit busy={saving} disabled={problem !== null}>
              {t('settings.saveShort')}
            </ActionButton>
          </Box>
        </Group>
      </Group>
    </Paper>
  );
}
