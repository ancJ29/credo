import {
  CLOSED_DAY_KIND,
  type Reconciliation,
  recordKeys,
  storedClosedDaysSchema,
} from '@credo/shared';
import type { TenantStorage } from './records';
import { readWhole, type WholeList } from './whole';

/** The drivers' days closed for one delivery day, one record a driver under the driver's id, kept whole
 * (`whole.ts`) and apart from the deliveries: closing sums waiting deliveries that may be filed in several
 * lists, and no write of the store joins two lists. */
export const closedDaysOf = (day: string): WholeList<Reconciliation> => ({
  name: 'closed days of a day',
  kind: CLOSED_DAY_KIND,
  key: (tenantId) => recordKeys.tenant(tenantId).closedDays(day),
  schema: storedClosedDaysSchema,
});

/** A driver's day as it was closed, or none while it is open. */
export async function closedDayOf(storage: TenantStorage, day: string, driverId: string) {
  const { records } = await readWhole(storage, closedDaysOf(day));
  return records.find(({ record }) => record.id === driverId)?.record;
}
