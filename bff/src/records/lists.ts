import {
  type Customer,
  type Product,
  recordKeys,
  storedCustomersSchema,
  storedProductsSchema,
} from '@credo/shared';
import type { WholeList } from './whole';

/** The company's customers and its products, each kept whole (`whole.ts`). */
export const CUSTOMER_LIST: WholeList<Customer> = {
  name: 'customers',
  key: (tenantId) => recordKeys.tenant(tenantId).customers,
  schema: storedCustomersSchema,
};
export const PRODUCT_LIST: WholeList<Product> = {
  name: 'products',
  key: (tenantId) => recordKeys.tenant(tenantId).products,
  schema: storedProductsSchema,
};
