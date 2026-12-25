import { Group, Paper, Text, ThemeIcon } from '@mantine/core';
import { useElementSize } from '@mantine/hooks';
import { useTranslation } from 'react-i18next';
import { TONES } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import classes from './SaveBar.module.css';

/** See its gallery entry. */
export function SaveBar({
  fields,
  problem,
  count = true,
  busy,
  onUndo,
}: {
  fields: readonly string[];
  problem: string | null;
  count?: boolean;
  busy: boolean;
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  const { ref, height } = useElementSize();
  return (
    <>
      {/* In the page's flow, as tall as the pinned bar, so the last box can scroll clear of it. */}
      <div aria-hidden style={{ height }} />
      <Paper ref={ref} withBorder shadow="md" p="sm" className={classes.bar} data-testid="save-bar">
        <Group justify="space-between" gap="md">
          <Group gap="xs" wrap="nowrap">
            <ThemeIcon size={8} radius="xl" color={TONES.warning} aria-hidden>
              {null}
            </ThemeIcon>
            <div>
              <Text>
                {count
                  ? t(fields.length === 1 ? 'settings.dirty' : 'settings.dirtyMany', {
                      count: fields.length,
                    })
                  : t('settings.dirtyAny')}
              </Text>
              {problem && (
                <Text size="sm" c={TONES.danger} role="alert">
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
              {t('settings.save')}
            </ActionButton>
          </Group>
        </Group>
      </Paper>
    </>
  );
}
