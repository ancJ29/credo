import { Box, Select, Switch } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CountSelect } from '../components/atoms/CountSelect';
import { SearchBox } from '../components/atoms/SearchBox';
import { type BarFilter, FilterBar } from '../components/molecules/FilterBar';
import type { DayRange } from '../dayPresets';
import { RangeFilter } from '../parts/RangeFilter';
import { contractOf } from './Contract';
import { NOTHING, useLanguage } from './samples';

/** The day the samples' presets are named against: a sample's own, never the clock's, so a picture of a state is the same on any day. */
export const SAMPLE_TODAY = '2026-12-22';

/** What the filter samples list: their own values, in both languages (nothing of the data set is imported). */
const CHOICES = {
  vi: {
    statuses: [
      { value: 'new', label: 'Mới' },
      { value: 'delivering', label: 'Đang giao' },
      { value: 'delivered', label: 'Đã giao' },
    ],
    many: (count: number) => `${count} trạng thái`,
    drivers: ['Tất cả tài xế', 'Nguyễn Văn An'],
  },
  en: {
    statuses: [
      { value: 'new', label: 'New' },
      { value: 'delivering', label: 'Delivering' },
      { value: 'delivered', label: 'Delivered' },
    ],
    many: (count: number) => `${count} statuses`,
    drivers: ['All drivers', 'Nguyễn Văn An'],
  },
};

/** The several-at-once select at each state its contract names, pressed. */
function CountSelectSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const own = CHOICES[useLanguage()];
  const [chosen, setChosen] = useState<string[]>(
    { 'None chosen': [], 'One chosen': ['new'], 'Several chosen': ['new', 'delivering'] }[
      name as 'None chosen'
    ],
  );
  return (
    <Box w={200} mih={name === 'None chosen' ? 200 : undefined}>
      <CountSelect
        label={t('orders.filterStatus')}
        all={t('staff.statusAll')}
        many={own.many}
        data={own.statuses}
        value={chosen}
        onChange={setChosen}
      />
    </Box>
  );
}

export const CountSelectStates = contractOf('CountSelect')!.states.map(({ name }) => ({
  name,
  node: <CountSelectSample name={name} />,
  pc: true as const,
}));

/** The range filter at each state its contract names, pressed. */
function DaysFilterSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const [range, setRange] = useState<DayRange | null>(
    name === 'A preset'
      ? { day: '2026-12-21', to: '2026-12-27' }
      : name === 'Its own days'
        ? { day: '2026-12-02', to: '2026-12-04' }
        : null,
  );
  return (
    <Box w={330}>
      <RangeFilter
        label={t('orders.day')}
        placeholder={t('staff.pickAll')}
        range={range}
        today={SAMPLE_TODAY}
        presets={['today', 'thisWeek', 'lastWeek']}
        most={31}
        onChange={setRange}
      />
    </Box>
  );
}

export const DaysFilterStates = contractOf('DaysFilter')!.states.map(({ name }) => ({
  name,
  node: <DaysFilterSample name={name} />,
  tablet: true as const,
}));

/** The filter bar of the three states that draw its newer looks: the statuses counted in the row, “More” holding a switch and two ranges in two columns, and the link icon. Its own values: NOTHING of the data set is imported. */
export function FilterBarMoreSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const own = CHOICES[useLanguage()];
  const [typed, setTyped] = useState('');
  const [statuses, setStatuses] = useState(['new', 'delivering']);
  const [driver, setDriver] = useState(own.drivers[0]);
  const [late, setLate] = useState(true);
  const [ordered, setOrdered] = useState<DayRange | null>({ day: '2026-12-21', to: '2026-12-27' });
  const [delivery, setDelivery] = useState<DayRange | null>(null);
  const days = (
    label: string,
    range: DayRange | null,
    change: (range: DayRange | null) => void,
  ) => (
    <RangeFilter
      label={label}
      placeholder={t('staff.pickAll')}
      range={range}
      today={SAMPLE_TODAY}
      presets={['today', 'thisWeek', 'lastWeek']}
      most={31}
      onChange={change}
    />
  );
  const filters: BarFilter[] = [
    {
      key: 'status',
      label: t('orders.filterStatus'),
      set: statuses.length > 0,
      row: 'always',
      control: (
        <CountSelect
          label={t('orders.filterStatus')}
          all={t('staff.statusAll')}
          many={own.many}
          data={own.statuses}
          value={statuses}
          onChange={setStatuses}
        />
      ),
    },
    {
      key: 'driver',
      label: t('orders.driver'),
      set: driver !== own.drivers[0],
      row: 'wide',
      control: (
        <Select
          aria-label={t('orders.driver')}
          comboboxProps={{ withinPortal: false }}
          allowDeselect={false}
          value={driver}
          onChange={(value) => setDriver(value as string)}
          data={own.drivers}
        />
      ),
    },
    ...(name === 'More with ranges'
      ? ([
          {
            key: 'late',
            label: t('orders.late'),
            set: late,
            row: 'never',
            look: 'switch',
            control: (
              <Switch label={t('orders.late')} checked={late} onChange={() => setLate(!late)} />
            ),
          },
          {
            key: 'ordered',
            label: t('orders.day'),
            set: ordered !== null,
            row: 'never',
            look: 'range',
            control: days(t('orders.day'), ordered, setOrdered),
          },
          {
            key: 'delivery',
            label: t('orders.deliverOn'),
            set: delivery !== null,
            row: 'never',
            look: 'range',
            control: days(t('orders.deliverOn'), delivery, setDelivery),
          },
        ] satisfies BarFilter[])
      : []),
  ];
  return (
    <Box w={736} maw="100%" mih={name === 'More with ranges' ? 560 : undefined}>
      <FilterBar
        search={
          <SearchBox
            label={t('staff.search')}
            hint={t('staff.searchPlaceholder')}
            typed={typed}
            onType={setTyped}
            onSearch={NOTHING}
          />
        }
        filters={filters}
        {...(name === 'The link' ? { link: () => 'https://app.example/orders?f=sample' } : {})}
        clear={
          filters.some(({ set }) => set)
            ? () => {
                setTyped('');
                setStatuses([]);
                setDriver(own.drivers[0]);
                setLate(false);
                setOrdered(null);
                setDelivery(null);
              }
            : undefined
        }
      />
    </Box>
  );
}
