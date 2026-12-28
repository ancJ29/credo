import { can, customerIdOf, type OrderCustomer } from '@credo/shared';
import type { PageProps } from '../page';

/** The page of a customer an order names, for whoever may open customers; none for a walk-in buyer. */
export const customerPathFor = (user: PageProps['user'], customer: OrderCustomer) => {
  const id = customerIdOf(customer);
  return id !== null && can(user, 'customers.canView') ? `/customers/${id}` : undefined;
};

/** The page of a person an order names (its driver), for whoever may open staff. */
export const staffPathFor = (user: PageProps['user'], id: string) =>
  can(user, 'staff.canView') ? `/staff/${id}` : undefined;

/** The page of a product a line names, for whoever may open products. */
export const productPathFor = (user: PageProps['user'], id: string) =>
  can(user, 'products.canView') ? `/products/${id}` : undefined;

/** The page of an order named by its number, for whoever may open orders. */
export const orderPathFor = (user: PageProps['user'], id: string) =>
  can(user, 'orders.canView') ? `/orders/${id}` : undefined;

/** The page of a delivery note named by its number (the office's), for whoever may open deliveries. */
export const deliveryPathFor = (user: PageProps['user'], id: string) =>
  can(user, 'deliveries.canView') ? `/deliveries/${id}` : undefined;
