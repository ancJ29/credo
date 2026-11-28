import { Group, Paper, Text, ThemeIcon } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { useTranslation } from 'react-i18next';
import { PHONE_QUERY, TONES } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import classes from './SaveBar.module.css';

/** The bar a form shows while it holds unsaved changes: how many, in whom or in which group, which fields, why it cannot be saved yet if so, Undo (quiet) and the one Save (on a phone, "Save"). It stays at the foot of the screen while the form scrolls, above a phone's menu bar. */
export function SaveBar({
  subject,
  fields,
  problem,
  busy,
  onUndo,
}: {
  subject: string;
  fields: readonly string[];
  problem: string | null;
  busy: boolean;
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  /** On a phone the one main button reads "Save". */
  const phone = useMediaQuery(PHONE_QUERY);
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
                group: subject,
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
          <ActionButton meaning="main" submit busy={busy} disabled={problem !== null}>
            {t(phone ? 'settings.saveShort' : 'settings.save')}
          </ActionButton>
        </Group>
      </Group>
    </Paper>
  );
}
