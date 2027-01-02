import {
  type Customer,
  driversOf,
  type Employee,
  isWalkIn,
  type OrderCustomer,
  phoneShown,
  type StaffSetup,
} from '@credo/shared';
import type { FilterChoice } from './components/organisms/FilterDrawer';
import { textIn } from './listSheet';
import { byLetters } from './order';

/** The customer choice that names the walk-in buyers ("Khách lẻ"): a value no customer's id can be, as ids are letters, digits and dashes. */
export const WALK_IN = '*walk-in';

/** The key a list's customer filter holds for a customer: the record's id, or `WALK_IN` for a walk-in buyer. */
export const customerKeyOf = (customer: OrderCustomer): string =>
  isWalkIn(customer) ? WALK_IN : customer.id;

/** Choices of a name map, by name. */
const byName = (named: Map<string, string>): FilterChoice[] =>
  [...named]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => byLetters(a.label, b.label));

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

/** The customers a list's records name, by name, each with its first record's phone, which the filter finds it by; "Khách lẻ" (`walkIn`) last where any is a walk-in buyer or it is chosen; a chosen one none names takes its name from the customers' copy (`nameOf`) where it is held, else its key. */
export function customerChoices(
  customers: readonly OrderCustomer[],
  chosen: string,
  walkIn: string,
  nameOf: (id: string) => string | undefined = () => undefined,
): FilterChoice[] {
  const named = new Map<string, string>();
  const phones = new Map<string, string>();
  for (const customer of customers) {
    if (isWalkIn(customer)) continue;
    named.set(customer.id, customer.name);
    const phone = phoneShown(textIn(customer.extra['phone']));
    if (phone !== '' && !phones.has(customer.id)) phones.set(customer.id, phone);
  }
  if (chosen !== '' && chosen !== WALK_IN && !named.has(chosen))
    named.set(chosen, nameOf(chosen) ?? chosen);
  const buyers =
    chosen === WALK_IN || customers.some(isWalkIn) ? [{ value: WALK_IN, label: walkIn }] : [];
  const choices = byName(named).map((one) => {
    const phone = phones.get(one.value);
    return phone === undefined ? one : { ...one, phone };
  });
  return [...choices, ...buyers];
}

/** Every driver and customer a person may see, whatever days a list holds; none for a list whose records they may not read. */
export type EveryChoices = {
  driver?: FilterChoice[] | undefined;
  customer?: FilterChoice[] | undefined;
};

/** What a phone's drawer offers while its draft names days the list has not read: everyone the copies held hold (null: none held), one who has left among the drivers, beside those the list's records name (`drivers`); "Khách lẻ" is always among the customers, as a walk-in buyer may be on any day. */
export function everyChoices({
  customers,
  staff,
  drivers,
  chosen,
  walkIn,
}: {
  customers: { records: readonly { record: Customer }[] } | null;
  staff: {
    setup: Pick<StaffSetup, 'base' | 'departments' | 'positions'>;
    people: readonly { employee: Employee }[];
  } | null;
  drivers: readonly { id: string; name: string }[];
  /** The driver chosen now. */
  chosen: string;
  walkIn: string;
}): EveryChoices {
  return {
    driver:
      staff === null
        ? undefined
        : driverChoices(
            [
              ...driversOf(
                staff.setup,
                staff.people.map(({ employee }) => ({ ...employee, archived: false })),
              ),
              ...drivers,
            ],
            chosen,
            (id) => staff.people.find(({ employee }) => employee.id === id)?.employee.name,
          ),
    customer:
      customers === null
        ? undefined
        : customerChoices(
            customers.records.map(({ record }) => record),
            WALK_IN,
            walkIn,
          ),
  };
}

/** What "Xem" counts when a drawer's draft names days the list has not read: the records of those days are not there to count, so no number is told. */
export const OTHER_DAYS = Number.POSITIVE_INFINITY;

/** The choices of a drawer's section of people, "All" not among them: those of the days held (`held`), or everyone (`every`) once the draft names other days; the one chosen in the draft stays offered when the days are put back. A person who may not read the list (`every` none) is offered no name of the old days: the one chosen alone. */
export function peopleChoices(
  held: readonly FilterChoice[],
  every: readonly FilterChoice[] | undefined,
  otherDays: boolean,
  chosen: string,
): FilterChoice[] {
  const list = !otherDays ? held : (every ?? held.filter(({ value }) => value === chosen));
  const lost = list.some(({ value }) => value === chosen)
    ? []
    : (every ?? []).filter(({ value }) => value === chosen);
  return [...list, ...lost];
}
