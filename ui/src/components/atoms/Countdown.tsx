import { Progress, Stack, Text } from '@mantine/core';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TONES, WEIGHTS } from '../../design-system/tokens';

/** The time left until an end, in words over a bar: whole minutes at first, then by the second under the threshold it is given, in the warning tone; at zero the ended words it is given. */
export function Countdown({
  endsAt,
  total,
  warnUnder,
  ended,
}: {
  endsAt: number;
  total: number;
  warnUnder: number;
  ended: string;
}) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  // Never more than the whole run: a clock that runs behind the one that set the end does not read longer than it.
  const left = Math.min(total, Math.max(0, endsAt - now));
  const warning = left <= warnUnder;
  const seconds = Math.ceil(left / 1000);
  const minutes = Math.ceil(left / 60_000);
  // The bar follows what the words say, so it stands still as long as they do.
  const shown = warning ? seconds * 1000 : minutes * 60_000;
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const words =
    left === 0
      ? ended
      : warning
        ? t('parts.countdownSeconds', { time: clock })
        : t('parts.countdownMinutes', { count: minutes });
  return (
    <Stack gap="xs">
      <Progress
        value={(shown / total) * 100}
        size="sm"
        color={warning ? TONES.warning : TONES.success}
        aria-hidden
      />
      <Text ta="center" fw={WEIGHTS.emphasis} c={warning ? TONES.warning : undefined}>
        {words}
      </Text>
    </Stack>
  );
}
