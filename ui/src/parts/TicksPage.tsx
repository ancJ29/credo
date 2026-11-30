import { Stack, Text } from '@mantine/core';
import { type ReactNode, type SubmitEvent, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { BackLink } from '../components/atoms/BackLink';
import { FormMessage } from '../components/molecules/FormMessage';
import { PageHeader } from '../components/organisms/PageHeader';
import { SaveBar } from '../components/organisms/SaveBar';
import { TONES, WEIGHTS } from '../design-system/tokens';
import { SAVED_SHOWN_MS } from '../settingsGroups';
import classes from './settings.module.css';

/** Clears an outcome that reads `saved` after the mark has been shown for `SAVED_SHOWN_MS`; `clear` is the state's own setter, so it is the same every render. */
export function useSavedFades(outcome: string | null, clear: (outcome: null) => void) {
  useEffect(() => {
    if (outcome !== 'saved') return;
    const timer = setTimeout(() => clear(null), SAVED_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [outcome, clear]);
}

/**
 * A page of ticks saved as the root's settings are, as the operator draws the staff record's items
 * and a company's sign-in methods: the way back above the title, the intro as its subtitle, the
 * "Saved" mark by the title for a few seconds after a save, what the last save said, then the ticks
 * in the settings' column, and the save bar at the foot while a tick differs from what is saved.
 * The ticks are the caller's, and so are the words.
 */
export function TicksPage({
  title,
  intro,
  back,
  saved,
  message,
  subject,
  changed,
  busy,
  onUndo,
  onSubmit,
  children,
}: {
  title: string;
  intro: string;
  back: { href: string; children: string };
  /** Whether the "Saved" mark is by the title. */
  saved: boolean;
  /** What the last save said, in a message above the ticks; none draws none. */
  message?: { kind: 'success' | 'error' | 'warning'; text: string };
  /** The group the bar names, and the ticks that differ from what is saved, each by its name; none hides the bar. */
  subject: string;
  changed: readonly string[];
  busy: boolean;
  onUndo: () => void;
  onSubmit: (event: SubmitEvent) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="lg">
      <BackLink {...back} />
      <PageHeader
        title={title}
        subtitle={intro}
        actions={
          saved && (
            <Text role="status" fw={WEIGHTS.label} c={TONES.success}>
              {t('settings.savedMark')}
            </Text>
          )
        }
      />
      {message && <FormMessage kind={message.kind}>{message.text}</FormMessage>}
      <form onSubmit={onSubmit}>
        <Stack gap="lg">
          <div className={classes.page}>{children}</div>
          {changed.length > 0 && (
            <SaveBar
              subject={subject}
              fields={changed}
              problem={null}
              busy={busy}
              onUndo={onUndo}
            />
          )}
        </Stack>
      </form>
    </Stack>
  );
}
