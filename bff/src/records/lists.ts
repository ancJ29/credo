import {
  type Customer,
  CUSTOMER_KIND,
  type Product,
  PRODUCT_KIND,
  recordKeys,
  storedCustomersSchema,
  storedProductsSchema,
} from '@credo/shared';
import type { WholeList } from './whole';

/** The company's customers and its products, each kept whole (`whole.ts`). */
export const CUSTOMER_LIST: WholeList<Customer> = {
  name: 'customers',
  kind: CUSTOMER_KIND,
  key: (tenantId) => recordKeys.tenant(tenantId).customers,
  schema: storedCustomersSchema,
};
export const PRODUCT_LIST: WholeList<Product> = {
  name: 'products',
  kind: PRODUCT_KIND,
  key: (tenantId) => recordKeys.tenant(tenantId).products,
  schema: storedProductsSchema,
};
