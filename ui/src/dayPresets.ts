import dayjs from 'dayjs';

const ISO = 'YYYY-MM-DD';

/** A range of days, both ends counted, each `YYYY-MM-DD`. */
export type DayRange = { day: string; to: string };

/** A range as one text, `day..to`: how an address and a filter's draft hold it. */
export const rangeText = ({ day, to }: DayRange) => `${day}..${to}`;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The range a text written `day..to` holds (the first day not after the last); anything else is none. */
export function rangeOf(part: unknown): DayRange | null {
  const [day, to, ...rest] = (typeof part === 'string' ? part : '').split('..');
  return rest.length === 0 &&
    day !== undefined &&
    to !== undefined &&
    DAY.test(day) &&
    DAY.test(to) &&
    day <= to
    ? { day, to }
    : null;
}

/** The presets of a day range, in the order a list draws them. */
export const DAY_PRESETS = [
  'today',
  'yesterday',
  'tomorrow',
  'thisWeek',
  'lastWeek',
  'nextWeek',
] as const;
export type DayPreset = (typeof DAY_PRESETS)[number];

/** The dictionary key of a preset's words. */
export const PRESET_WORDS = {
  today: 'fields.presetToday',
  yesterday: 'fields.presetYesterday',
  tomorrow: 'fields.presetTomorrow',
  thisWeek: 'fields.presetThisWeek',
  lastWeek: 'fields.presetLastWeek',
  nextWeek: 'fields.presetNextWeek',
} as const satisfies Record<DayPreset, string>;

/** The Monday of the week a day is in: weeks run Monday to Sunday. */
const mondayOf = (day: string) => dayjs(day).subtract((dayjs(day).day() + 6) % 7, 'day');

/** The days a preset names against `today`: one day, or a week from its Monday to its Sunday. */
export function presetRange(preset: DayPreset, today: string): DayRange {
  const one = (offset: number) => {
    const day = dayjs(today).add(offset, 'day').format(ISO);
    return { day, to: day };
  };
  const week = (offset: number) => {
    const monday = mondayOf(today).add(offset * 7, 'day');
    return { day: monday.format(ISO), to: monday.add(6, 'day').format(ISO) };
  };
  switch (preset) {
    case 'today':
      return one(0);
    case 'yesterday':
      return one(-1);
    case 'tomorrow':
      return one(1);
    case 'thisWeek':
      return week(0);
    case 'lastWeek':
      return week(-1);
    case 'nextWeek':
      return week(1);
  }
}

/** Which of `among` a range is against `today`, the first that names exactly its days; none where it is no preset. */
export function presetOf(
  range: DayRange,
  today: string,
  among: readonly DayPreset[] = DAY_PRESETS,
): DayPreset | null {
  return (
    among.find((preset) => {
      const days = presetRange(preset, today);
      return days.day === range.day && days.to === range.to;
    }) ?? null
  );
}
