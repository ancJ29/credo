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
import { flowRows } from '../flowView';
import { customerChoices, driverChoices } from '../listChoices';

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

/** What the notes' filters set, as the criteria they make. */
type Narrow = (next: Partial<DeliveryCriteria>) => void;

/** A filter's drop-down is drawn inside the "Thêm" popover below a PC, so its list is drawn there too. */
const IN_BAR = { withinPortal: false };

/** The bar's filters: the statuses counted in the row; the driver and the customer in the row from a PC's width and in "Thêm" below it. */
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

/** The criteria a drawer's draft gives: a section the drawer does not draw (no driver or no customer to choose) is left as it is. */
const drafted = (draft: Record<string, string>): Partial<DeliveryCriteria> => ({
  status: draft['status'].split(',').filter((one) => one !== ''),
  ...(draft['driver'] === undefined ? {} : { driver: draft['driver'] }),
  ...(draft['customer'] === undefined ? {} : { customer: draft['customer'] }),
});

/** A phone's filters: the button beside the search (`lead`) and its drawer, "Trạng thái", "Tài xế" and "Khách hàng". `countOf` says how many notes a draft would keep. */
export function NoteFilterDrawer({
  criteria,
  choices,
  lead,
  countOf,
  narrow,
}: {
  criteria: DeliveryCriteria;
  choices: NoteChoices;
  lead: ReactNode;
  countOf: (choosing: Partial<DeliveryCriteria>) => number;
  narrow: Narrow;
}) {
  const { t } = useTranslation();
  const all = { value: '', label: t('staff.pickAll') };
  const groups: FilterGroup[] = [
    {
      key: 'status',
      label: t('notesBar.status'),
      choices: [all, ...choices.status],
      chosen: criteria.status.join(','),
      multi: true,
      reset: '',
    },
    ...(choices.driver.length > 0
      ? [
          {
            key: 'driver',
            label: t('notesBar.driver'),
            choices: [all, ...choices.driver],
            chosen: criteria.driver,
            reset: '',
          },
        ]
      : []),
    ...(choices.customer.length > 0
      ? [
          {
            key: 'customer',
            kind: 'select' as const,
            label: t('notesBar.customer'),
            choices: [all, ...choices.customer],
            chosen: criteria.customer,
            reset: '',
          },
        ]
      : []),
  ];
  return (
    <FilterDrawer
      words={{
        button: t('staff.filterButton'),
        title: t('notesBar.filterTitle'),
        clear: t('staff.filtersClear'),
        show: (count) => t('notesBar.filterShow', { count }),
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
      countOf={(draft) => countOf(drafted(draft))}
      onApply={(draft) => narrow(drafted(draft))}
    />
  );
}
