import { useTranslation } from 'react-i18next';
import { DaysFilter } from '../components/molecules/DaysFilter';
import {
  type DayPreset,
  type DayRange,
  PRESET_WORDS,
  presetOf,
  presetRange,
  rangeOf,
  rangeText,
} from '../dayPresets';
import { DaysBox } from './DaysBox';

/** "Tất cả …" is the box's value, in the text's colour (rule 36), not a grey hint. */
const AS_VALUE = { input: { '--input-placeholder-color': 'var(--credo-text)' } };

/** A range filter of the filter bar’s popover, whole: `DaysFilter` with its range box and the presets it names against `today` (`presets`, in order). A preset pressed sets its days; the lit one pressed again clears the range (`onChange(null)`); the box with no range says `placeholder`, pressed, never typed, its calendar drawn inside the popover; a range of more than `most` days is refused with its reason, and the calendar offers no day before `minDate`. */
export function RangeFilter({
  label,
  placeholder,
  range,
  today,
  presets,
  most,
  minDate,
  onChange,
}: {
  label: string;
  placeholder: string;
  range: DayRange | null;
  today: string;
  presets: DayPreset[];
  most: number;
  /** The first day the calendar offers, where the list reads no further back. */
  minDate?: string;
  onChange: (range: DayRange | null) => void;
}) {
  const { t } = useTranslation();
  const lit = range === null ? null : presetOf(range, today, presets);
  return (
    <DaysFilter
      label={label}
      box={
        <DaysBox
          aria-label={label}
          placeholder={placeholder}
          styles={AS_VALUE}
          day={range?.day ?? null}
          to={range?.to ?? null}
          // an empty box opens on the month of the page's own day, not of the clock's
          defaultDate={today}
          most={most}
          minDate={minDate}
          onChange={onChange}
          popoverProps={{ withinPortal: false }}
        />
      }
      presets={presets.map((preset) => ({
        key: preset,
        label: t(PRESET_WORDS[preset]),
        lit: preset === lit,
        onPress: () => onChange(preset === lit ? null : presetRange(preset, today)),
      }))}
    />
  );
}

/** The range box of a drawer's range section, whole: `DaysBox` (`most` days at most, none before `minDate`) over a draft kept as `day..to`, or as '' for no days; a pick is given back as the draft it makes. */
export function RangeBox({
  label,
  placeholder,
  draft,
  most,
  minDate,
  onChange,
}: {
  label: string;
  placeholder: string;
  draft: string;
  most: number;
  minDate?: string;
  onChange: (draft: string) => void;
}) {
  const { day, to } = rangeOf(draft) ?? { day: null, to: null };
  return (
    <DaysBox
      aria-label={label}
      placeholder={placeholder}
      styles={AS_VALUE}
      day={day}
      to={to}
      most={most}
      minDate={minDate}
      onChange={(range) => onChange(rangeText(range))}
    />
  );
}
