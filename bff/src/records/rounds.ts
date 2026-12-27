import { recordKeys, ROUND_KIND, type Round, storedRoundsSchema } from '@credo/shared';
import type { WholeList } from './whole';

/** Every driver's stored orders, one record a driver, kept whole (`whole.ts`) in one list. */
export const ROUND_LIST: WholeList<Round> = {
  name: 'stored orders',
  kind: ROUND_KIND,
  key: (tenantId) => recordKeys.tenant(tenantId).rounds,
  schema: storedRoundsSchema,
};
