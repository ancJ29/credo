import {
  addDays,
  type DeliveryRequest,
  FLOW_KINDS,
  type FlowConfig,
  statusOf,
  numberOrder,
} from '@credo/shared';
import { flowRows } from './flowView';
import { isLate, isUrgent } from './deliveryMarks';

/** How many days back the driver's "delivered" and "not delivered" tabs read, today among them. */
const DONE_DAYS = 7;

/** The tab a delivery stands in: the key of its status (the waiting stage's own or a company's, then `delivered` or `cancelled`). */
export const tabOf = (flow: FlowConfig, request: DeliveryRequest) =>
  statusOf(FLOW_KINDS, flow, 'request', request);

/** Whether the company's driver takes the goods first, then reports (`reportFrom`). */
export const takesFirst = (flow: FlowConfig) => flow.kinds['request']?.reportFrom !== undefined;

/** The tabs of the driver's page in order: each status of the waiting stage in the path's order, then delivered, then
 * cancelled; where the driver takes the goods first, the cancelled stand under "delivered" and have no tab. */
export const driverTabKeys = (flow: FlowConfig) => [
  ...flowRows(FLOW_KINDS, flow, 'request')
    .filter(({ stage }) => stage === 'waiting')
    .map(({ key }) => key),
  'delivered',
  ...(takesFirst(flow) ? [] : ['cancelled']),
];

/** Whether a tab is one of a delivery still to do (it has groups by how soon, and "Lọc"). */
export const isWaitingTab = (tab: string) => tab !== 'delivered' && tab !== 'cancelled';

/** The groups of a waiting tab, in order: late, today, tomorrow, later. */
export const WAITING_GROUPS = ['late', 'today', 'tomorrow', 'later'] as const;
export type WaitingGroup = (typeof WAITING_GROUPS)[number];

/** The group a waiting delivery is in, today being `today`. */
export const groupOf = (request: DeliveryRequest, today: string): WaitingGroup =>
  isLate(request, today)
    ? 'late'
    : request.day === today
      ? 'today'
      : request.day === addDays(today, 1)
        ? 'tomorrow'
        : 'later';

/** What "Lọc" narrows a waiting tab by: the delivery day, one of the four groups (none is every day) and whether only the urgent show. */
export type DriverFilter = { day: '' | WaitingGroup; urgent: boolean };

/** No filter set. */
export const NO_FILTER: DriverFilter = { day: '', urgent: false };

/** Whether a waiting delivery passes the filter, today being `today`. */
export const passes = (request: DeliveryRequest, filter: DriverFilter, today: string) =>
  (filter.day === '' || groupOf(request, today) === filter.day) &&
  (!filter.urgent || isUrgent(request));

/** The deliveries of a tab: the waiting tabs hold every waiting delivery of that status, any day, by day then number; the others the last `DONE_DAYS` days by delivery day, the newest first. */
export function tabRows(
  flow: FlowConfig,
  all: readonly DeliveryRequest[],
  tab: string,
  today: string,
): DeliveryRequest[] {
  const mine = all.filter((one) => tabOf(flow, one) === tab);
  if (isWaitingTab(tab)) {
    return mine.sort((a, b) => a.day.localeCompare(b.day) || numberOrder(a.number, b.number));
  }
  const from = addDays(today, 1 - DONE_DAYS);
  return mine
    .filter((one) => one.day >= from)
    .sort((a, b) => b.day.localeCompare(a.day) || numberOrder(a.number, b.number));
}

/** The first tab holding a delivery, else the first. */
export const firstFilled = (tabs: readonly string[], count: (tab: string) => number) =>
  tabs.find((tab) => count(tab) > 0) ?? tabs[0];
