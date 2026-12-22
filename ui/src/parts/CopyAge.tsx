import { Group, Text } from '@mantine/core';
import { IconRefresh } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconAction } from '../components/atoms/IconAction';
import { ICON_SIZES, TONES, TYPE } from '../design-system/tokens';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** How often the words are read again: a minute's change shows within this. */
const TICK_MS = 15_000;

/** The icon that checks a copy now, and, once the copy is a minute old or more, when it was last checked in words that grow with the age: a fresh copy says nothing. A check that failed says so: the copy drawn is the one before it. */
export function CopyAge({
  checkedAt,
  failed,
  checking,
  onRefresh,
  quiet,
}: {
  /** The time of the last check, in milliseconds. */
  checkedAt: number;
  failed: boolean;
  checking: boolean;
  onRefresh: () => void;
  /** Where the page refreshes by a pull (a phone): the words alone, with no icon. */
  quiet?: boolean;
}) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(tick);
  }, []);
  const age = Math.max(0, now - checkedAt);
  const words =
    age < MINUTE
      ? t('common.copyNow')
      : age < HOUR
        ? t('common.copyMinutes', { count: Math.floor(age / MINUTE) })
        : age < DAY
          ? t('common.copyHours', { count: Math.floor(age / HOUR) })
          : t('common.copyDays', { count: Math.floor(age / DAY) });
  const said = (
    <Text {...TYPE.caption} c={failed ? TONES.danger : TYPE.caption.c}>
      {failed ? `${words}. ${t('common.copyFailed')}` : words}
    </Text>
  );
  // Words only when they tell something: a copy a minute old or more, or a check that failed.
  const tells = failed || age >= MINUTE;
  if (quiet) {
    return tells ? <div data-testid="copy-age">{said}</div> : null;
  }
  return (
    <Group gap={4} wrap="nowrap" data-testid="copy-age">
      {tells && said}
      <IconAction
        label={t('common.copyRefresh')}
        icon={<IconRefresh size={ICON_SIZES.field} aria-hidden />}
        busy={checking}
        onClick={() => {
          setNow(Date.now());
          onRefresh();
        }}
      />
    </Group>
  );
}

/** The failure alone, for a page whose re-read failed and that shows no age: the data drawn is the one held before it. A day that was never read and could not be now (`missed`) says so in its own line, since there is no saved copy of it. Nothing while reads succeed. */
export function CopyFailed({ failed, missed = false }: { failed: boolean; missed?: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      {missed && (
        <Text {...TYPE.caption} c={TONES.danger} data-testid="day-missed">
          {t('common.dayMissed')}
        </Text>
      )}
      {failed && (
        <Text {...TYPE.caption} c={TONES.danger} data-testid="copy-failed">
          {t('common.copyFailed')}
        </Text>
      )}
    </>
  );
}
