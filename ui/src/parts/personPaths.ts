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
