import { type QueryKey, QueryClient } from '@tanstack/react-query';
import type { Api } from './api';

/** A new query client, its defaults keeping what the app did before it had one: no retry, no read on
 * the tab's focus or the network's return, and every mount reads again (`staleTime: 0`), the last
 * data drawn meanwhile. One per signed-in app, and one per test and per gallery scene, since each
 * draws its own app. */
export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        staleTime: 0,
      },
    },
  });
}

const PEOPLE: QueryKey[] = [
  ['employees'],
  ['employee'],
  ['import-staff'],
  ['staff-setup'],
  ['staff-setup-doc'],
  ['drivers'],
];
const LISTS: QueryKey[] = [['list'], ['list-codes'], ['record'], ['order-lists']];
const ORDERS: QueryKey[] = [
  ['orders'],
  ['order'],
  ['deliveries'],
  ['driver-day'],
  ['delivery'],
  ['my-deliveries'],
];
const CLIENTS: QueryKey[] = [['clients'], ['clients-boxes']];
const OPERATORS: QueryKey[] = [['operators']];

/** Which reads a write makes stale, by the call's name: what another screen shows after it. */
const STALE_AFTER: Partial<Record<keyof Api, QueryKey[]>> = {
  addEmployee: PEOPLE,
  importEmployees: PEOPLE,
  saveEmployee: PEOPLE,
  setPassword: PEOPLE,
  changeCode: PEOPLE,
  setEmail: PEOPLE,
  savePhoto: PEOPLE,
  removePersonPasskeys: PEOPLE,
  archiveEmployee: PEOPLE,
  restoreEmployee: PEOPLE,
  saveStaffSetup: PEOPLE,
  addCustomer: LISTS,
  saveCustomer: LISTS,
  importCustomers: LISTS,
  addProduct: LISTS,
  saveProduct: LISTS,
  importProducts: LISTS,
  createOrder: ORDERS,
  saveOrder: ORDERS,
  confirmOrder: ORDERS,
  sendOrder: ORDERS,
  cancelOrder: ORDERS,
  cancelDelivery: ORDERS,
  deliver: ORDERS,
  closeDay: ORDERS,
  putPhoto: [['delivery-photo']],
  ownPasskeyAdd: [['own-passkeys']],
  ownPasskeyRemove: [['own-passkeys']],
  makeClient: CLIENTS,
  deleteClient: CLIENTS,
  moveClient: CLIENTS,
  setRootPassword: CLIENTS,
  addOperator: OPERATORS,
  deleteOperator: OPERATORS,
  newOperatorLink: OPERATORS,
  operatorPasskeyAdd: [['operator-passkeys']],
  operatorPasskeyRemove: [['operator-passkeys']],
};

/** The api, each write followed by marking the reads it changes stale, so a screen that holds them
 * reads again at its next visit. Marked only: a page open now reads again when it says so. */
export function withStaleMarks(api: Api, client: QueryClient): Api {
  return new Proxy(api, {
    get(target, name: string, receiver) {
      const call = Reflect.get(target, name, receiver) as (...args: unknown[]) => unknown;
      const keys = STALE_AFTER[name as keyof Api];
      if (!keys) return call;
      return async (...args: unknown[]) => {
        try {
          return await call.apply(target, args);
        } finally {
          for (const queryKey of keys) {
            void client.invalidateQueries({ queryKey, refetchType: 'none' });
          }
        }
      };
    },
  });
}
