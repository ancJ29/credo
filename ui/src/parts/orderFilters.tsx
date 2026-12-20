import { FLOW_KINDS, type FlowConfig, PAYMENT_STATES, type PaymentState } from '@credo/shared';
import { MultiSelect, Select } from '@mantine/core';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { BarFilter } from '../components/molecules/FilterBar';
import {
  type FilterChoice,
  FilterDrawer,
  type FilterGroup,
} from '../components/organisms/FilterDrawer';
import { flowRows } from '../flowView';
import { ORDER_DAYS, ORDER_TURN, type OrderCriteria, type OrderDay } from '../orderFilter';
import type { ReactNode } from 'react';

/** One filter of the orders' list, said once: the bar's select and the phone's drawer both read it. `chosen` is the key chosen, none (empty) being "all"; a `multi` filter's is its keys joined by a comma. */
export type OrderFilter = {
  key: 'status' | 'day' | 'only' | 'payment';
  label: string;
  /** The words of "every one": the select's first choice. */
  all: string;
  /** The words of "every one" in the bar's select, naming what it filters ("Tất cả trạng thái"): the bar's boxes show only this word, so the drawer's plain `all` would leave five boxes reading alike. */
  barAll: string;
  choices: FilterChoice[];
  chosen: string;
  /** Whether several choices may be on at once (the status). */
  multi: boolean;
  set: boolean;
  /** What choosing a key (or none) gives. */
  choose: (value: string) => Partial<OrderCriteria>;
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

/** The three filters, in the bar's order: the status of the order kind in path order (`wordOf` says each by its key; "Cần bạn xử lý", the orders in the viewer's department's turn, comes first where `turns` says the viewer has one), the delivery day and the urgent ones alone. */
export function orderFilters(
  criteria: OrderCriteria,
  flow: FlowConfig,
  wordOf: (status: string) => string,
  t: TFunction,
  turns = false,
  payments = true,
): OrderFilter[] {
  const all = t('staff.pickAll');
  const dayWords: Record<OrderDay, string> = {
    late: t('orders.late'),
    today: t('orders.dayToday'),
    tomorrow: t('orders.dayTomorrow'),
    none: t('orders.dayNone'),
  };
  return [
    {
      key: 'status',
      label: t('orders.filterStatus'),
      all,
      barAll: t('orders.barAllStatus'),
      choices: orderStatusChoices(flow, wordOf, t, turns),
      chosen: criteria.status.join(','),
      multi: true,
      set: criteria.status.length > 0,
      choose: (value) => ({ status: value.split(',').filter((one) => one !== '') }),
    },
    {
      key: 'day',
      label: t('orders.filterDay'),
      all,
      barAll: t('orders.barAllDay'),
      choices: ORDER_DAYS.map((day) => ({ value: day, label: dayWords[day] })),
      chosen: criteria.day,
      multi: false,
      set: criteria.day !== '',
      choose: (value) => ({ day: ORDER_DAYS.find((day) => day === value) ?? '' }),
    },
    // The payment filter is drawn with the payment column: where no order holds a total there is no money to filter by.
    ...(payments
      ? [
          {
            key: 'payment' as const,
            label: t('payments.filter'),
            all,
            barAll: t('orders.barAllPayment'),
            choices: PAYMENT_STATES.map((state) => ({
              value: state,
              label: t(`payments.state.${state}`),
            })),
            chosen: criteria.payment.join(','),
            multi: true,
            set: criteria.payment.length > 0,
            choose: (value: string) => ({
              payment: value
                .split(',')
                .filter((one): one is PaymentState =>
                  PAYMENT_STATES.some((state) => state === one),
                ),
            }),
          },
        ]
      : []),
    {
      key: 'only',
      label: t('orders.filterOnly'),
      all,
      barAll: t('orders.barAllOrders'),
      choices: [{ value: 'urgent', label: t('orders.onlyUrgent') }],
      chosen: criteria.urgent ? 'urgent' : '',
      multi: false,
      set: criteria.urgent,
      choose: (value) => ({ urgent: value === 'urgent' }),
    },
  ];
}

/** The criteria a drawer's draft (the key chosen of each filter) gives, built on the filters' own choosing. */
const drafted = (filters: OrderFilter[], draft: Record<string, string>): Partial<OrderCriteria> =>
  filters.reduce<Partial<OrderCriteria>>(
    (made, filter) => ({ ...made, ...filter.choose(draft[filter.key]) }),
    {},
  );

/** The bar's selects from a tablet's width: the status in the row, the others in the row from a PC's width and in "More" below it. */
export const orderBarFilters = (
  filters: OrderFilter[],
  narrow: (next: Partial<OrderCriteria>) => void,
): BarFilter[] =>
  filters.map(({ key, label, barAll, choices, chosen, multi, set, choose }) => ({
    key,
    label,
    set,
    // The status stays in the row from a tablet's width; the others join it from a PC's, and below it are in "More", as the staff list's.
    row: key === 'status' ? 'always' : 'wide',
    control: multi ? (
      <MultiSelect
        aria-label={label}
        placeholder={chosen === '' ? barAll : undefined}
        value={chosen === '' ? [] : chosen.split(',')}
        onChange={(values) => narrow(choose(values.join(',')))}
        data={choices}
        clearable
      />
    ) : (
      <Select
        aria-label={label}
        allowDeselect={false}
        value={chosen}
        onChange={(value) => narrow(choose(value as string))}
        data={[{ value: '', label: barAll }, ...choices]}
      />
    ),
  }));

/** A phone's filters: the button beside the search (`lead`) and its drawer. `countOf` says how many orders a draft would keep. */
export function OrderFilterDrawer({
  filters,
  lead,
  countOf,
  narrow,
}: {
  filters: OrderFilter[];
  lead: ReactNode;
  countOf: (choosing: Partial<OrderCriteria>) => number;
  narrow: (next: Partial<OrderCriteria>) => void;
}) {
  const { t } = useTranslation();
  const groups: FilterGroup[] = filters.map(({ key, label, all, choices, chosen, multi }) => ({
    key,
    label,
    choices: [{ value: '', label: all }, ...choices],
    chosen,
    multi,
    reset: '',
  }));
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
      countOf={(draft) => countOf(drafted(filters, draft))}
      onApply={(draft) => narrow(drafted(filters, draft))}
    />
  );
}
