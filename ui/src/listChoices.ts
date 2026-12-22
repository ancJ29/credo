import { isWalkIn, type OrderCustomer } from '@credo/shared';
import type { FilterChoice } from './components/organisms/FilterDrawer';

/** The customer choice that names the walk-in buyers ("Khách lẻ"): a value no customer's id can be, as ids are letters, digits and dashes. */
export const WALK_IN = '*walk-in';

/** The key a list's customer filter holds for a customer: the record's id, or `WALK_IN` for a walk-in buyer. */
export const customerKeyOf = (customer: OrderCustomer): string =>
  isWalkIn(customer) ? WALK_IN : customer.id;

/** Choices of a name map, by name. */
const byName = (named: Map<string, string>): FilterChoice[] =>
  [...named]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'vi'));

/** The drivers a list's records name, by name; a chosen one none names takes its name from the staff's copy (`nameOf`) where it is held, else its key. */
export function driverChoices(
  drivers: readonly { id: string; name: string }[],
  chosen: string,
  nameOf: (id: string) => string | undefined = () => undefined,
): FilterChoice[] {
  const named = new Map(drivers.map(({ id, name }) => [id, name] as const));
  if (chosen !== '' && !named.has(chosen)) named.set(chosen, nameOf(chosen) ?? chosen);
  return byName(named);
}

/** The customers a list's records name, by name, "Khách lẻ" (`walkIn`) last where any is a walk-in buyer or it is chosen; a chosen one none names takes its name from the customers' copy (`nameOf`) where it is held, else its key. */
export function customerChoices(
  customers: readonly OrderCustomer[],
  chosen: string,
  walkIn: string,
  nameOf: (id: string) => string | undefined = () => undefined,
): FilterChoice[] {
  const named = new Map(
    customers.flatMap((customer) =>
      isWalkIn(customer) ? [] : [[customer.id, customer.name] as const],
    ),
  );
  if (chosen !== '' && chosen !== WALK_IN && !named.has(chosen))
    named.set(chosen, nameOf(chosen) ?? chosen);
  const buyers =
    chosen === WALK_IN || customers.some(isWalkIn) ? [{ value: WALK_IN, label: walkIn }] : [];
  return [...byName(named), ...buyers];
}
