import { useTranslation } from 'react-i18next';
import { DaysFilter } from '../components/molecules/DaysFilter';
import { type DayPreset, type DayRange, PRESET_WORDS, presetOf, presetRange } from '../dayPresets';
import { DaysBox } from './DaysBox';

/** A range filter of the filter bar’s popover, whole: `DaysFilter` with its range box and the presets it names against `today` (`presets`, in order). A preset pressed sets its days; the lit one pressed again clears the range (`onChange(null)`); the box with no range says `placeholder`, pressed, never typed, its calendar drawn inside the popover; a range of more than `most` days is refused with its reason. */
export function RangeFilter({
  label,
  placeholder,
  range,
  today,
  presets,
  most,
  onChange,
}: {
  label: string;
  placeholder: string;
  range: DayRange | null;
  today: string;
  presets: DayPreset[];
  most: number;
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
          day={range?.day ?? null}
          to={range?.to ?? null}
          most={most}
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

/** The range box of a drawer's range section, whole: `DaysBox` (`most` days at most) over a draft kept as `day..to`, or as '' for no days; a pick is given back as the draft it makes. */
export function RangeBox({
  label,
  placeholder,
  draft,
  most,
  onChange,
}: {
  label: string;
  placeholder: string;
  draft: string;
  most: number;
  onChange: (draft: string) => void;
}) {
  const [day, to] = draft === '' ? [null, null] : draft.split('..');
  return (
    <DaysBox
      aria-label={label}
      placeholder={placeholder}
      day={day}
      to={to}
      most={most}
      onChange={(range) => onChange(`${range.day}..${range.to}`)}
    />
  );
}
