import {
  FLOW_KINDS,
  type FlowConfig,
  type Order,
  PAYMENT_STATES,
  type PaymentState,
} from '@credo/shared';
import { Select } from '@mantine/core';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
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
import { MOST_DAYS } from '../copies';
import {
  type DayPreset,
  type DayRange,
  PRESET_WORDS,
  presetRange,
  rangeOf,
  rangeText,
} from '../dayPresets';
import { flowRows } from '../flowView';
import {
  customerChoices,
  driverChoices,
  type EveryChoices,
  OTHER_DAYS,
  peopleChoices,
} from '../listChoices';
import {
  ORDER_TURN,
  ORDER_WAYS,
  type OrderCriteria,
  type OrderRange,
  type OrderWay,
} from '../orderFilter';
import { firstDayReached } from '../orders';
import { RangeBox, RangeFilter } from './RangeFilter';
import { DrawerPick } from './PickBox';

/** What every filter of the orders' list holds: its key, its name, and whether it is set. */
type Base = { label: string; set: boolean };

/** A filter of several choices at once (the statuses, the payment states): `chosen` their keys, none being "all"; the bar says `many(count)` for more than one. */
type Several = Base & {
  type: 'several';
  key: 'status' | 'payment';
  all: string;
  many: (count: number) => string;
  choices: FilterChoice[];
  chosen: string[];
  choose: (chosen: string[]) => Partial<OrderCriteria>;
};

/** A filter of one choice (the driver, the customer, the way): `chosen` its key, none ('') being "all". */
type One = Base & {
  type: 'one';
  key: 'driver' | 'customer' | 'way';
  all: string;
  choices: FilterChoice[];
  /** A driver or customer: everyone the viewer may see, for a drawer's draft of days the list has not read. */
  every?: FilterChoice[] | undefined;
  chosen: string;
  choose: (chosen: string) => Partial<OrderCriteria>;
};

/** A switch with its own sentence (`label`): on or off. */
type Only = Base & {
  type: 'switch';
  key: 'none' | 'late' | 'urgent';
  on: boolean;
  choose: (on: boolean) => Partial<OrderCriteria>;
};

/** A range of days with the presets it names, the calendar no earlier than `minDate`, its box saying `placeholder` while it holds none. */
type Days = Base & {
  type: 'range';
  key: OrderRange;
  placeholder: string;
  range: DayRange | null;
  presets: DayPreset[];
  minDate?: string;
  choose: (range: DayRange | null) => Partial<OrderCriteria>;
};

/** One filter of the orders' list, said once: the bar draws it as its own control and the phone's drawer as its own section. */
export type OrderFilter = Several | One | Only | Days;

/** What the filters are drawn from: the company's own flow and words, what the orders read name (`rows`), the day the presets are named against. */
export type OrderFilterContext = {
  flow: FlowConfig;
  wordOf: (status: string) => string;
  t: TFunction;
  /** Whether the viewer has a department's turn ("Đang xử lý"). */
  turns: boolean;
  /** Whether money is shown: the payment filter goes with the payment column. */
  payments: boolean;
  rows: readonly Order[];
  today: string;
  /** Everyone the drawer may offer beyond the orders read; left out, those alone. */
  every?: EveryChoices;
  /** A customer's name where the viewer holds the customers' copy, for a chosen one no order read names. */
  customerName: (id: string) => string | undefined;
  /** A person's name where the viewer holds the staff's copy, for a chosen driver no order read names. */
  driverName: (id: string) => string | undefined;
};

/** The status filter's choices: the order kind's statuses in path order (`wordOf` says each by its key), "Đang xử lý" first where `turns` says the viewer has a department's turn. */
export const orderStatusChoices = (
  flow: FlowConfig,
  wordOf: (status: string) => string,
  t: TFunction,
  turns: boolean,
): FilterChoice[] => [
  ...(turns ? [{ value: ORDER_TURN, label: t('orders.yourTurn') }] : []),
  // an order delivered in part reads so, where the company names it: one more choice, before the ends
  ...flowRows(FLOW_KINDS, flow, 'order')
    .flatMap(({ key }) => [
      ...(key === 'fulfilled' && flow.kinds['order']?.parted ? ['parted'] : []),
      key,
    ])
    .map((key) => ({ value: key, label: wordOf(key) })),
];

/** The presets each range names: the order's own date looks back, the delivery days both ways. */
const RANGE_PRESETS: Record<OrderRange, DayPreset[]> = {
  ordered: ['today', 'thisWeek', 'lastWeek'],
  delivery: ['today', 'thisWeek', 'nextWeek'],
  planned: ['today', 'thisWeek', 'nextWeek'],
};

/** The filters of the orders' list, in the bar's order: the status of the order kind in path order, the driver and the customer the orders read name, the way an order was delivered (where an order read left outside), the payment (where money is shown), the three switches, then the three ranges. */
export function orderFilters(criteria: OrderCriteria, context: OrderFilterContext): OrderFilter[] {
  const { flow, wordOf, t, turns, payments, rows, today, every = {} } = context;
  const drivers = driverChoices(
    rows.flatMap(({ request }) => (request ? [request.driver] : [])),
    criteria.driver,
    context.driverName,
  );
  const customers = customerChoices(
    rows.map(({ customer }) => customer),
    criteria.customer,
    t('orders.walkIn'),
    context.customerName,
  );
  const wayWords: Record<OrderWay, string> = {
    company: t('orders.wayCompany'),
    counter: t('orders.outsideCounter'),
    carrier: t('orders.outsideCarrier'),
  };
  const only = (key: Only['key'], label: string, on: boolean): Only => ({
    type: 'switch',
    key,
    label,
    set: on,
    on,
    choose: (now) => ({ [key]: now }),
  });
  const days = (key: OrderRange, label: string): Days => ({
    type: 'range',
    key,
    label,
    placeholder: t('staff.pickAll'),
    set: criteria[key] !== null,
    range: criteria[key],
    presets: RANGE_PRESETS[key],
    // An order's own date is read back as far as the list reaches, and no further.
    ...(key === 'ordered' ? { minDate: firstDayReached(today) } : {}),
    choose: (next) => ({ [key]: next }),
  });
  return [
    {
      type: 'several',
      key: 'status',
      label: t('orders.filterStatus'),
      all: t('orders.barAllStatus'),
      many: (count) => t('orders.statusMany', { count }),
      choices: orderStatusChoices(flow, wordOf, t, turns),
      chosen: criteria.status,
      set: criteria.status.length > 0,
      choose: (chosen) => ({ status: chosen }),
    },
    ...(drivers.length > 0 || (every.driver?.length ?? 0) > 0
      ? [
          {
            type: 'one' as const,
            key: 'driver' as const,
            label: t('orders.driver'),
            all: t('orders.barAllDriver'),
            choices: drivers,
            every: every.driver,
            chosen: criteria.driver,
            set: criteria.driver !== '',
            choose: (chosen: string) => ({ driver: chosen }),
          },
        ]
      : []),
    ...(customers.length > 0 || (every.customer?.length ?? 0) > 0
      ? [
          {
            type: 'one' as const,
            key: 'customer' as const,
            label: t('orders.customer'),
            all: t('orders.barAllCustomer'),
            choices: customers,
            every: every.customer,
            chosen: criteria.customer,
            set: criteria.customer !== '',
            choose: (chosen: string) => ({ customer: chosen }),
          },
        ]
      : []),
    // The way is drawn where some order read left outside; with none, every order is the company's own.
    ...(rows.some(({ outside }) => outside !== undefined)
      ? [
          {
            type: 'one' as const,
            key: 'way' as const,
            label: t('orders.filterWay'),
            all: t('orders.barAllWay'),
            choices: ORDER_WAYS.map((way) => ({ value: way, label: wayWords[way] })),
            chosen: criteria.way,
            set: criteria.way !== '',
            choose: (chosen: string) => ({
              way: ORDER_WAYS.find((way) => way === chosen) ?? ('' as const),
            }),
          },
        ]
      : []),
    // The payment filter is drawn with the payment column: where no order holds a total there is no money to filter by.
    ...(payments
      ? [
          {
            type: 'several' as const,
            key: 'payment' as const,
            label: t('payments.filter'),
            all: t('orders.barAllPayment'),
            many: (count: number) => t('orders.paymentMany', { count }),
            choices: PAYMENT_STATES.map((state) => ({
              value: state,
              label: t(`payments.state.${state}`),
            })),
            chosen: criteria.payment,
            set: criteria.payment.length > 0,
            choose: (chosen: string[]) => ({
              payment: chosen.filter((one): one is PaymentState =>
                PAYMENT_STATES.some((state) => state === one),
              ),
            }),
          },
        ]
      : []),
    only('none', t('orders.onlyNoNote'), criteria.none),
    only('late', t('orders.onlyLate'), criteria.late),
    only('urgent', t('orders.onlyUrgent'), criteria.urgent),
    days('ordered', t('orders.filterOrdered')),
    days('delivery', t('orders.filterDay')),
    days('planned', t('orders.deliverOn')),
  ];
}

/** The bar's controls from a tablet's width: the status in the row, the driver in the row from a PC's width and in "Thêm" below it, every other filter in "Thêm" alone. */
export function orderBarFilters(
  filters: OrderFilter[],
  narrow: (next: Partial<OrderCriteria>) => void,
  today: string,
): BarFilter[] {
  // A driver or customer the orders read name none of has no control: only a phone's drawer may offer one.
  const named = filters.filter((filter) => filter.type !== 'one' || filter.choices.length > 0);
  return named.map((filter): BarFilter => {
    const { key, label, set } = filter;
    switch (filter.type) {
      case 'several':
        return {
          key,
          label,
          set,
          row: key === 'status' ? 'always' : 'never',
          control: (
            <CountSelect
              label={label}
              all={filter.all}
              many={filter.many}
              data={filter.choices}
              value={filter.chosen}
              onChange={(chosen) => narrow(filter.choose(chosen))}
              inPopover={key !== 'status'}
            />
          ),
        };
      case 'one':
        return {
          key,
          label,
          set,
          row: key === 'driver' ? 'wide' : 'never',
          control: (
            <Select
              aria-label={label}
              comboboxProps={{ withinPortal: false }}
              allowDeselect={false}
              searchable={key === 'customer'}
              value={filter.chosen}
              onChange={(chosen) => narrow(filter.choose(chosen as string))}
              data={[{ value: '', label: filter.all }, ...filter.choices]}
            />
          ),
        };
      case 'switch':
        return {
          key,
          label,
          set,
          row: 'never',
          look: 'switch',
          control: (
            <SettingSwitch
              label={label}
              checked={filter.on}
              onChange={(on) => narrow(filter.choose(on))}
            />
          ),
        };
      case 'range':
        return {
          key,
          label,
          set,
          row: 'never',
          look: 'range',
          control: (
            <RangeFilter
              label={label}
              placeholder={filter.placeholder}
              range={filter.range}
              today={today}
              presets={filter.presets}
              most={MOST_DAYS}
              minDate={filter.minDate}
              onChange={(range) => narrow(filter.choose(range))}
            />
          ),
        };
    }
  });
}

/** The draft of a range section: `day..to`, or '' for none. */
const draftOf = (range: DayRange | null) => (range === null ? '' : rangeText(range));

/** The key of the drawer's one section of switches. */
const ONLY = 'only';

/** A phone's filters: the button beside the search (`lead`) and its drawer, a section for each filter ("Tất cả" first), the switches one section of chips several at once, the ranges last. While the draft's order date reaches before the orders read (`unread`), the drivers and customers offered are everyone, and no number is told. `countOf` says how many of the orders read a draft would keep. */
export function OrderFilterDrawer({
  filters,
  lead,
  today,
  unread,
  countOf,
  narrow,
}: {
  filters: OrderFilter[];
  lead: ReactNode;
  today: string;
  /** Whether a range of the order's own date names days the list has not read. The delivery and planned ranges only narrow what is read. */
  unread: (range: DayRange) => boolean;
  countOf: (choosing: Partial<OrderCriteria>) => number;
  narrow: (next: Partial<OrderCriteria>) => void;
}) {
  const { t } = useTranslation();
  const all = t('staff.pickAll');
  const switches = filters.filter((filter): filter is Only => filter.type === 'switch');
  const sectioned = filters.filter(
    (filter): filter is Exclude<OrderFilter, Only> => filter.type !== 'switch',
  );
  const otherDays = (draft: Record<string, string>) => {
    const range = rangeOf(draft['ordered']);
    return range !== null && unread(range);
  };
  const section = (filter: Exclude<OrderFilter, Only>): FilterGroup[] => {
    const { key, label } = filter;
    switch (filter.type) {
      case 'several':
        return [
          {
            key,
            label,
            choices: [{ value: '', label: all }, ...filter.choices],
            chosen: filter.chosen.join(','),
            multi: true,
            reset: '',
          },
        ];
      case 'one':
        return [
          {
            key,
            label,
            choices: [{ value: '', label: all }, ...filter.choices],
            ...(key !== 'way'
              ? {
                  choicesFor: (draft: Record<string, string>) => {
                    const list = peopleChoices(
                      filter.choices,
                      filter.every,
                      otherDays(draft),
                      draft[key],
                    );
                    return list.length === 0 ? [] : [{ value: '', label: all }, ...list];
                  },
                }
              : {}),
            chosen: filter.chosen,
            reset: '',
            ...(key === 'way' ? {} : { kind: 'select' as const }),
          },
        ];
      case 'range':
        return [
          {
            key,
            label,
            kind: 'range',
            choices: [
              { value: '', label: all },
              ...filter.presets.map((preset) => ({
                value: draftOf(presetRange(preset, today)),
                label: t(PRESET_WORDS[preset]),
              })),
            ],
            chosen: draftOf(filter.range),
            reset: '',
            box: (draft, change) => (
              <RangeBox
                label={label}
                placeholder={filter.placeholder}
                draft={draft}
                most={MOST_DAYS}
                minDate={filter.minDate}
                onChange={change}
              />
            ),
          },
        ];
    }
  };
  const groups: FilterGroup[] = [
    ...sectioned.filter(({ type }) => type !== 'range').flatMap(section),
    {
      key: ONLY,
      label: t('orders.filterOnly'),
      choices: [
        { value: '', label: all },
        ...switches.map(({ key, label }) => ({ value: key, label })),
      ],
      chosen: switches
        .filter(({ on }) => on)
        .map(({ key }) => key)
        .join(','),
      multi: true,
      reset: '',
    },
    ...sectioned.filter(({ type }) => type === 'range').flatMap(section),
  ];
  /** The criteria a drawer's draft (the value of each section) gives. */
  const drafted = (draft: Record<string, string>): Partial<OrderCriteria> => {
    const on = draft[ONLY].split(',');
    return filters.reduce<Partial<OrderCriteria>>((made, filter) => {
      switch (filter.type) {
        case 'several':
          return {
            ...made,
            ...filter.choose(draft[filter.key].split(',').filter((one) => one !== '')),
          };
        case 'one':
          return { ...made, ...filter.choose(draft[filter.key]) };
        case 'switch':
          return { ...made, ...filter.choose(on.includes(filter.key)) };
        case 'range':
          return { ...made, ...filter.choose(rangeOf(draft[filter.key])) };
      }
    }, {});
  };
  return (
    <FilterDrawer
      selectBox={DrawerPick}
      words={{
        button: t('staff.filterButton'),
        title: t('orders.filterTitle'),
        clear: t('staff.filtersClear'),
        show: (count) =>
          count === OTHER_DAYS ? t('orders.filterShowDays') : t('orders.filterShow', { count }),
        none: t('orders.filterNone'),
        close: t('parts.close'),
      }}
      groups={groups}
      set={filters.filter(({ set }) => set).length}
      lead={lead}
      countOf={(draft) => (otherDays(draft) ? OTHER_DAYS : countOf(drafted(draft)))}
      onApply={(draft) => narrow(drafted(draft))}
    />
  );
}
