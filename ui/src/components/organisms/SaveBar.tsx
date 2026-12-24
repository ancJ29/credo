import { Group, Paper, Text, ThemeIcon } from '@mantine/core';
import { useElementSize } from '@mantine/hooks';
import { useTranslation } from 'react-i18next';
import { TONES } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import classes from './SaveBar.module.css';

/** A press beside a problem: its words, the name a reader of the screen hears for it, and what it does. */
type ProblemAct = { label: string; name: string; onPress: () => void };

/** See its gallery entry. */
export function SaveBar({
  fields,
  problem,
  problemAct,
  count = true,
  busy,
  onUndo,
}: {
  fields: readonly string[];
  problem: string | null;
  problemAct?: ProblemAct;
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
              {problem && !problemAct && (
                <Text size="sm" c={TONES.danger} role="alert">
                  {problem}
                </Text>
              )}
              {problem && problemAct && (
                <Group gap="xs" wrap="wrap">
                  <Text size="sm" c={TONES.danger} role="alert">
                    {problem}
                  </Text>
                  <ActionButton
                    meaning="quiet"
                    label={problemAct.name}
                    onClick={problemAct.onPress}
                  >
                    {problemAct.label}
                  </ActionButton>
                </Group>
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
