import type { Language } from '@credo/shared';
import { Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import type { MadeKind } from '../copies';
import { shownDay } from '../day';
import { TYPE } from '../design-system/tokens';

/**
 * How far a page has read the days a kind filed by the day it was made may hold (`useMadeDays`), in one line
 * the page draws over its list. Growing: how far back the list is read and that it is not complete, spoken as a
 * status (the whole line is no news and is no status); stopped at a day that could not be read, with a press to try again (the minute's ask tries it too);
 * whole: no line (a hidden mark only). The kind names the noun in both languages, so a kind to come adds its noun and
 * nothing else.
 */
export function MadeDays({
  kind,
  readFrom,
  to,
  whole,
  stopped,
  onRetry,
}: {
  kind: MadeKind;
  /** The oldest day read from the newest without a gap; none before the first. */
  readFrom: string | null;
  /** The oldest day the list covers: no longer drawn (a whole list says nothing), kept until the gallery's contract stops passing it. */
  from?: string;
  /** The newest day the list covers. */
  to: string;
  /** Every day of the list is held: nothing is drawn. */
  whole: boolean;
  /** The reading stopped at a day it could not read. */
  stopped: boolean;
  onRetry: () => void;
}) {
  const { t, i18n } = useTranslation();
  const shown = (day: string) => shownDay(day, i18n.language as Language);
  const noun = t(`madeDays.noun.${kind}`);
  // The whole list is no news: no line is drawn, only a hidden mark for the walks and the tests to wait for.
  if (whole) return <span hidden data-made-days="whole" />;
  // The oldest day read from the newest without a gap: said only where there is one.
  const day = shown(readFrom ?? to);
  if (stopped) {
    return (
      <FormMessage
        kind="warning"
        act={
          <ActionButton meaning="other" onClick={onRetry}>
            {t('common.retry')}
          </ActionButton>
        }
      >
        {readFrom === null ? t('madeDays.stoppedNone') : t('madeDays.stopped', { noun, day })}
      </FormMessage>
    );
  }
  return (
    <Text {...TYPE.caption} c="dimmed" role="status">
      {readFrom === null ? t('madeDays.growingNone') : t('madeDays.growing', { noun, day })}
    </Text>
  );
}
