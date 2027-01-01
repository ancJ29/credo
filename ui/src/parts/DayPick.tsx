import type { Language } from '@credo/shared';
import { type ComponentProps, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DayPills } from '../components/molecules/DayPills';
import { localToday, weekdayDay } from '../day';
import { PRESET_WORDS } from '../dayPresets';
import { dayPills, opensOn, type PickKind, spanOf } from '../dayWheel';
import { usePhone } from '../usePhone';
import { DayBox } from './DayBox';
import { DaySheet } from './DayWheels';

type Props = {
  /** Which near days the phone's pills name. */
  offer: PickKind;
  label: string;
  value: string | null;
  onChange: (day: string | null) => void;
  minDate?: string;
  maxDate?: string;
  /** The day may be empty. */
  clearable?: boolean;
  /** What is said under an empty day that must be given. */
  needed?: string;
  /** Words for "no day" where it is an answer of its own ("Chưa hẹn"): a last pill, filled while there is no day, and
   * what the empty box says from 768. */
  undated?: string | undefined;
  error?: string | undefined;
} & Pick<ComponentProps<typeof DayBox>, 'w' | 'maw' | 'leftSection'>;

/** A day that is mostly today or next to it. On a phone: a press for each near day, and "Ngày khác" for the day wheels.
 * From 768 it is the typed `DayBox`. */
export function DayPick({ offer, undated, ...box }: Props) {
  return usePhone() ? (
    <PhonePick offer={offer} undated={undated} {...box} />
  ) : (
    <DayBox {...box} emptySays={undated} />
  );
}

function PhonePick({
  offer,
  label,
  value,
  onChange,
  minDate,
  maxDate,
  clearable,
  needed,
  error,
  undated,
}: Props) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  // The day on the wheels while the sheet is open.
  const [turning, setTurning] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const today = localToday();
  const bounds = { min: minDate, max: maxDate };
  const span = spanOf(bounds, today, value);
  const { named, filled } = dayPills(offer, bounds, today, value);
  const close = () => {
    setTurning(null);
    opener.current?.focus({ preventScroll: true });
  };
  const keep = (next: string | null) => {
    onChange(next);
    close();
  };
  const press = (key: string, pill: HTMLButtonElement) => {
    if (key === 'undated') {
      if (value) onChange(null);
      return;
    }
    const near = named.find((one) => one.key === key);
    if (!near) {
      opener.current = pill;
      setTurning(opensOn(value, today, span));
    } else if (near.day !== value) onChange(near.day);
    else if (clearable) onChange(null);
  };
  return (
    <>
      <DayPills
        label={label}
        day={value ? weekdayDay(value, language) : ''}
        pills={[
          ...named.map(({ key }) => ({ value: key, label: t(PRESET_WORDS[key]) })),
          { value: 'other', label: t('fields.dayOther') },
          ...(undated ? [{ value: 'undated', label: undated }] : []),
        ]}
        chosen={filled ?? (undated ? 'undated' : null)}
        onPress={press}
        error={error ?? (value ? undefined : needed)}
      />
      {turning !== null && (
        <DaySheet
          title={label}
          subject={weekdayDay(turning, language)}
          day={turning}
          span={span}
          onDay={setTurning}
          done={t('parts.done')}
          other={{ label: t('parts.cancel'), onClick: close }}
          also={
            clearable && value
              ? { label: t('fields.dayClear'), onClick: () => keep(null) }
              : undefined
          }
          onKeep={keep}
          onClose={close}
        />
      )}
    </>
  );
}
