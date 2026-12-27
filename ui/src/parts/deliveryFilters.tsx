import { type DeliveryRequest, FLOW_KINDS, type FlowConfig } from '@credo/shared';
import { Select } from '@mantine/core';
import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CountSelect } from '../components/atoms/CountSelect';
import type { BarFilter } from '../components/molecules/FilterBar';
import {
  type FilterChoice,
  FilterDrawer,
  type FilterGroup,
} from '../components/organisms/FilterDrawer';
import type { DeliveryCriteria } from '../deliveryFilter';
import { MOST_DAYS } from '../copies';
import { DAY_PRESETS, PRESET_WORDS, presetRange, rangeOf, rangeText } from '../dayPresets';
import { flowRows } from '../flowView';
import { customerChoices, driverChoices } from '../listChoices';
import type { PlainPatch } from '../useListState';
import { RangeBox } from './RangeFilter';

/** The choices of the delivery notes' filters, each from the company's own records: its flow's statuses of the `request` kind in path order, and the drivers and customers the notes read name, by name order, the walk-in buyers as one choice. */
export type NoteChoices = {
  status: FilterChoice[];
  driver: FilterChoice[];
  customer: FilterChoice[];
};

/** The records' names a chosen driver or customer no note names is shown by, where the viewer holds the staff's or the customers' copy. */
export type NoteNames = {
  driver?: (id: string) => string | undefined;
  customer?: (id: string) => string | undefined;
};

export function noteChoices(
  notes: readonly DeliveryRequest[],
  flow: FlowConfig,
  statusWord: (key: string) => string,
  t: TFunction,
  chosen: { driver: string; customer: string } = { driver: '', customer: '' },
  names: NoteNames = {},
): NoteChoices {
  return {
    status: flowRows(FLOW_KINDS, flow, 'request').map(({ key }) => ({
      value: key,
      label: statusWord(key),
    })),
    driver: driverChoices(
      notes.map(({ driver }) => driver),
      chosen.driver,
      names.driver,
    ),
    customer: customerChoices(
      notes.map(({ customer }) => customer),
      chosen.customer,
      t('orders.walkIn'),
      names.customer,
    ),
  };
}

/** Every driver and customer a person may see, whatever days the list holds; none for a list whose records they may not read. */
export type EveryChoices = { driver?: FilterChoice[]; customer?: FilterChoice[] };

/** What the notes' filters set, as the criteria they make, and, from the drawer, the days with them in the one address. */
type Narrow = (next: Partial<DeliveryCriteria>, days?: PlainPatch) => void;

/** The id of the box the drawer's button is in: the empty day's act presses it. */
const FILTER_ID = 'notes-filter';

/** Opens "Lọc" on a phone, as a press on its button does. */
export const openFilter = () =>
  document
    .querySelector<HTMLButtonElement>(`#${FILTER_ID} button[aria-haspopup="dialog"]`)
    ?.click();

/** The draft's key of the days section. */
const DAYS = 'days';

/** What "Xem" counts when the draft names other days than the list holds: the notes of those days are not read yet, so no number is told. */
const OTHER_DAYS = Number.POSITIVE_INFINITY;

/** A filter's drop-down is drawn inside the "Thêm" popover below a PC, so its list is drawn there too. */
const IN_BAR = { withinPortal: false };

/** The bar's filters: the statuses counted in the row; the driver and the customer in the row from a PC's width and in "Thêm" below it, the customer in "Thêm" from a PC too where the line has no room for all three. */
export function noteBarFilters(
  criteria: DeliveryCriteria,
  choices: NoteChoices,
  t: TFunction,
  narrow: Narrow,
): BarFilter[] {
  const select = (
    label: string,
    all: string,
    data: FilterChoice[],
    value: string,
    onChange: (value: string) => void,
    searchable: boolean,
  ) => (
    <Select
      aria-label={label}
      searchable={searchable}
      allowDeselect={false}
      comboboxProps={IN_BAR}
      data={[{ value: '', label: all }, ...data]}
      value={value}
      onChange={(next) => onChange(next as string)}
    />
  );
  // A filter whose records the notes read none of is not drawn (a chosen one is among the choices, so it stays).
  return [
    {
      key: 'status',
      label: t('notesBar.status'),
      set: criteria.status.length > 0,
      row: 'always',
      control: (
        <CountSelect
          label={t('notesBar.status')}
          all={t('notesBar.statusAll')}
          many={(count) => t('notesBar.statusCount', { count })}
          data={choices.status}
          value={criteria.status}
          onChange={(status) => narrow({ status })}
        />
      ),
    },
    ...(choices.driver.length > 0
      ? [
          {
            key: 'driver',
            label: t('notesBar.driver'),
            set: criteria.driver !== '',
            row: 'wide' as const,
            control: select(
              t('notesBar.driver'),
              t('notesBar.driverAll'),
              choices.driver,
              criteria.driver,
              (driver) => narrow({ driver }),
              false,
            ),
          },
        ]
      : []),
    ...(choices.customer.length > 0
      ? [
          {
            key: 'customer',
            label: t('notesBar.customer'),
            set: criteria.customer !== '',
            row: 'wide' as const,
            gives: true as const,
            control: select(
              t('notesBar.customer'),
              t('notesBar.customerAll'),
              choices.customer,
              criteria.customer,
              (customer) => narrow({ customer }),
              true,
            ),
          },
        ]
      : []),
  ];
}

/** The criteria a drawer's draft gives. A driver or customer section not drawn (no note to choose from) has no draft, and then no note is kept, so nothing is applied. */
const drafted = (draft: Record<string, string>): Partial<DeliveryCriteria> => ({
  status: draft['status'].split(',').filter((one) => one !== ''),
  driver: draft['driver'],
  customer: draft['customer'],
});

/** A phone's filters: the button beside the search (`lead`) and its drawer, "Ngày" first (the day or the range, the presets as chips and the range box under them), then "Trạng thái", "Tài xế" and "Khách hàng". While the draft names other days than the list holds, the drivers and customers offered are `every` one, not those of the days held. `countOf` says how many notes a draft would keep, of the days the list holds. */
export function NoteFilterDrawer({
  criteria,
  choices,
  every = {},
  days,
  today,
  lead,
  countOf,
  narrow,
}: {
  criteria: DeliveryCriteria;
  choices: NoteChoices;
  every?: EveryChoices;
  days: { day: string; to: string };
  today: string;
  lead: ReactNode;
  countOf: (choosing: Partial<DeliveryCriteria>) => number;
  narrow: Narrow;
}) {
  const { t } = useTranslation();
  const all = { value: '', label: t('staff.pickAll') };
  const label = t('notesBar.days');
  const held = rangeText(days);
  // The choices of a section of people: those of the days held, or everyone once the draft names other days (a person picked there stays offered when the days are put back).
  const people = (key: 'driver' | 'customer', draft: Record<string, string>) => {
    const known = every[key];
    const list = draft[DAYS] !== held && known ? known : choices[key];
    const lost = list.some(({ value }) => value === draft[key])
      ? []
      : (known ?? []).filter(({ value }) => value === draft[key]);
    return list.length + lost.length === 0 ? [] : [all, ...list, ...lost];
  };
  const drawn = (key: 'driver' | 'customer') =>
    choices[key].length > 0 || (every[key]?.length ?? 0) > 0;
  const groups: FilterGroup[] = [
    {
      key: DAYS,
      label,
      kind: 'range',
      choices: DAY_PRESETS.map((preset) => {
        const { day, to } = presetRange(preset, today);
        return { value: rangeText({ day, to }), label: t(PRESET_WORDS[preset]) };
      }),
      chosen: held,
      box: (draft, change) => (
        <RangeBox
          label={t('orders.sendDay')}
          placeholder={label}
          draft={draft}
          most={MOST_DAYS}
          onChange={change}
        />
      ),
    },
    {
      key: 'status',
      label: t('notesBar.status'),
      choices: [all, ...choices.status],
      chosen: criteria.status.join(','),
      multi: true,
      reset: '',
    },
    ...(drawn('driver')
      ? [
          {
            key: 'driver',
            label: t('notesBar.driver'),
            choices: [all, ...choices.driver],
            choicesFor: (draft: Record<string, string>) => people('driver', draft),
            chosen: criteria.driver,
            reset: '',
          },
        ]
      : []),
    ...(drawn('customer')
      ? [
          {
            key: 'customer',
            kind: 'select' as const,
            label: t('notesBar.customer'),
            choices: [all, ...choices.customer],
            choicesFor: (draft: Record<string, string>) => people('customer', draft),
            chosen: criteria.customer,
            reset: '',
          },
        ]
      : []),
  ];
  return (
    <div id={FILTER_ID}>
      <FilterDrawer
        words={{
          button: t('staff.filterButton'),
          title: t('notesBar.filterTitle'),
          clear: t('staff.filtersClear'),
          show: (count) =>
            count === OTHER_DAYS
              ? t('notesBar.filterShowDays')
              : t('notesBar.filterShow', { count }),
          none: t('notesBar.filterNone'),
          close: t('parts.close'),
        }}
        groups={groups}
        set={
          Number(criteria.status.length > 0) +
          Number(criteria.driver !== '') +
          Number(criteria.customer !== '')
        }
        lead={lead}
        countOf={(draft) => (draft[DAYS] === held ? countOf(drafted(draft)) : OTHER_DAYS)}
        onApply={(draft) => {
          // every draft of this section is a range's text: a preset's, the box's or the held one
          const { day, to } = rangeOf(draft[DAYS])!;
          narrow(drafted(draft), { day, to: to > day ? to : null });
        }}
      />
    </div>
  );
}
