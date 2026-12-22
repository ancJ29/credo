import {
  addDays,
  FLOW_KINDS,
  type FlowConfig,
  isWalkIn,
  type Order,
  PAYMENT_STATES,
  type PaymentState,
} from '@credo/shared';
import { Select, Switch } from '@mantine/core';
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
import { type DayPreset, type DayRange, PRESET_WORDS, presetRange } from '../dayPresets';
import { flowRows } from '../flowView';
import {
  ORDER_TURN,
  ORDER_WALK_IN,
  ORDER_WAYS,
  type OrderCriteria,
  type OrderRange,
  type OrderWay,
} from '../orderFilter';
import { MOST_WEEKS } from '../orders';
import { RangeBox, RangeFilter } from './RangeFilter';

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
  /** Whether the viewer has a department's turn ("Cần bạn xử lý"). */
  turns: boolean;
  /** Whether money is shown: the payment filter goes with the payment column. */
  payments: boolean;
  rows: readonly Order[];
  today: string;
  /** A customer's name where the viewer holds the customers' copy, for a chosen one no order read names. */
  customerName: (id: string) => string | undefined;
};

/** The status filter's choices: the order kind's statuses in path order (`wordOf` says each by its key), "Cần bạn xử lý" first where `turns` says the viewer has a department's turn. */
export const orderStatusChoices = (
  flow: FlowConfig,
  wordOf: (status: string) => string,
  t: TFunction,
  turns = false,
): FilterChoice[] => [
  ...(turns ? [{ value: ORDER_TURN, label: t('orders.yourTurn') }] : []),
  ...flowRows(FLOW_KINDS, flow, 'order').map(({ key }) => ({ value: key, label: wordOf(key) })),
];

/** Choices of a name map, by name. */
const byName = (named: Map<string, string>): FilterChoice[] =>
  [...named]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'vi'));

/** The drivers the orders read name, by name; a chosen one none names keeps its id for its words. */
const driverChoices = (rows: readonly Order[], chosen: string): FilterChoice[] => {
  const named = new Map(
    rows.flatMap(({ request }) =>
      request ? [[request.driver.id, request.driver.name] as const] : [],
    ),
  );
  if (chosen !== '' && !named.has(chosen)) named.set(chosen, chosen);
  return byName(named);
};

/** The customers the orders read name, by name, "Khách lẻ" last where any is a walk-in buyer; a chosen one none names takes its name from the customers' copy where it is held. */
const customerChoices = (
  rows: readonly Order[],
  chosen: string,
  customerName: (id: string) => string | undefined,
  walkIn: string,
): FilterChoice[] => {
  const named = new Map(
    rows.flatMap(({ customer }) =>
      isWalkIn(customer) ? [] : [[customer.id, customer.name] as const],
    ),
  );
  if (chosen !== '' && chosen !== ORDER_WALK_IN && !named.has(chosen))
    named.set(chosen, customerName(chosen) ?? chosen);
  const buyers =
    chosen === ORDER_WALK_IN || rows.some(({ customer }) => isWalkIn(customer))
      ? [{ value: ORDER_WALK_IN, label: walkIn }]
      : [];
  return [...byName(named), ...buyers];
};

/** The presets each range names: the order's own date looks back, the delivery days both ways. */
const RANGE_PRESETS: Record<OrderRange, DayPreset[]> = {
  ordered: ['today', 'thisWeek', 'lastWeek'],
  delivery: ['today', 'thisWeek', 'nextWeek'],
  planned: ['today', 'thisWeek', 'nextWeek'],
};

/** The filters of the orders' list, in the bar's order: the status of the order kind in path order, the driver and the customer the orders read name, the way an order was delivered (where an order read left outside), the payment (where money is shown), the three switches, then the three ranges. */
export function orderFilters(criteria: OrderCriteria, context: OrderFilterContext): OrderFilter[] {
  const { flow, wordOf, t, turns, payments, rows, today } = context;
  const drivers = driverChoices(rows, criteria.driver);
  const customers = customerChoices(
    rows,
    criteria.customer,
    context.customerName,
    t('orders.walkIn'),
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
    ...(key === 'ordered' ? { minDate: addDays(today, 2 - MOST_WEEKS * 7) } : {}),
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
    ...(drivers.length > 0
      ? [
          {
            type: 'one' as const,
            key: 'driver' as const,
            label: t('orders.driver'),
            all: t('orders.barAllDriver'),
            choices: drivers,
            chosen: criteria.driver,
            set: criteria.driver !== '',
            choose: (chosen: string) => ({ driver: chosen }),
          },
        ]
      : []),
    ...(customers.length > 0
      ? [
          {
            type: 'one' as const,
            key: 'customer' as const,
            label: t('orders.customer'),
            all: t('orders.barAllCustomer'),
            choices: customers,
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
  return filters.map((filter): BarFilter => {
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
            <Switch
              label={label}
              checked={filter.on}
              onChange={(event) => narrow(filter.choose(event.currentTarget.checked))}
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
const draftOf = (range: DayRange | null) => (range === null ? '' : `${range.day}..${range.to}`);

/** The range a draft holds. */
const rangeOfDraft = (draft: string): DayRange | null => {
  const [day, to] = draft.split('..');
  return draft === '' ? null : { day, to };
};

/** The key of the drawer's one section of switches. */
const ONLY = 'only';

/** A phone's filters: the button beside the search (`lead`) and its drawer, a section for each filter ("Tất cả" first), the switches one section of chips several at once, the ranges last. `countOf` says how many orders a draft would keep. */
export function OrderFilterDrawer({
  filters,
  lead,
  today,
  countOf,
  narrow,
}: {
  filters: OrderFilter[];
  lead: ReactNode;
  today: string;
  countOf: (choosing: Partial<OrderCriteria>) => number;
  narrow: (next: Partial<OrderCriteria>) => void;
}) {
  const { t } = useTranslation();
  const all = t('staff.pickAll');
  const switches = filters.filter((filter): filter is Only => filter.type === 'switch');
  const sectioned = filters.filter(
    (filter): filter is Exclude<OrderFilter, Only> => filter.type !== 'switch',
  );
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
          return { ...made, ...filter.choose(rangeOfDraft(draft[filter.key])) };
      }
    }, {});
  };
  return (
    <FilterDrawer
      words={{
        button: t('staff.filterButton'),
        title: t('orders.filterTitle'),
        clear: t('staff.filtersClear'),
        show: (count) => t('orders.filterShow', { count }),
        none: t('orders.filterNone'),
        close: t('parts.close'),
      }}
      groups={groups}
      set={filters.filter(({ set }) => set).length}
      lead={lead}
      countOf={(draft) => countOf(drafted(draft))}
      onApply={(draft) => narrow(drafted(draft))}
    />
  );
}
