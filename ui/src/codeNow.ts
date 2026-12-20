import {
  can,
  isDeleted,
  isWalkIn,
  notNamed,
  type OrderCustomer,
  type PermissionId,
} from '@credo/shared';
import { useMemo } from 'react';
import { useCopy } from './copies';
import type { PageProps } from './page';
import { useStaff } from './sees';

/** The lists a code is read from: the one a document's pointer names. */
export type CodeKind = 'customers' | 'products' | 'staff';

/** The right that lets a person see each list; with none, the list is never asked for and the kept code is shown. */
const SEEN_WITH: Record<CodeKind, PermissionId> = {
  customers: 'customers.canView',
  products: 'products.canView',
  staff: 'staff.canView',
};

/** What a screen draws for a record a document points at: today's code, found by the record's id, or the code the document kept. */
export type CodesNow = (kind: CodeKind, kept: { id: string; code: string }) => string;

/**
 * The one place a document's customer, product or person is shown by today's code (`memos/links-by-id.md`, "Shown as
 * of today, or as written"). A record is found by its id, never by its code, so a code given to another record since
 * never names the wrong one. The kept code is shown where the person may not see the list (it is then never asked for),
 * where the device does not hold the list yet or could not read it, and where the record is gone or deleted; today's
 * takes its place as soon as the list is held, and no page waits for it. Only the lists in `kinds` are asked.
 */
export function useCodesNow(page: PageProps, kinds: readonly CodeKind[]): CodesNow {
  const asked = (kind: CodeKind) => kinds.includes(kind) && can(page.user, SEEN_WITH[kind]);
  const customers = useCopy('customers', page, { enabled: asked('customers') });
  const products = useCopy('products', page, { enabled: asked('products') });
  const staff = useStaff(page, { enabled: asked('staff') });
  const customersHeld = asked('customers') ? customers.data : null;
  const productsHeld = asked('products') ? products.data : null;
  const staffHeld = asked('staff') ? staff.data : null;
  return useMemo(() => {
    const now: Record<CodeKind, Map<string, string>> = {
      customers: new Map(
        (customersHeld?.records ?? []).map(({ record }) => [record.id, record.code]),
      ),
      products: new Map(
        (productsHeld?.records ?? []).map(({ record }) => [record.id, record.code]),
      ),
      staff: new Map(
        (staffHeld?.people ?? [])
          .filter(({ employee }) => !isDeleted(employee))
          .map(({ employee }) => [employee.id, employee.code]),
      ),
    };
    return (kind, kept) => now[kind].get(kept.id) ?? kept.code;
  }, [customersHeld, productsHeld, staffHeld]);
}

/** The code an order's or a delivery's customer is shown by today; none (empty) for a walk-in buyer, who has no record and no code. */
export const customerCodeNow = (codes: CodesNow, customer: OrderCustomer) =>
  isWalkIn(customer) ? '' : codes('customers', customer);

/**
 * A person a document names, as a line: their code as it is today, then the name as the document wrote it. A person not
 * named yet has their code for a name (`notNamed`), and a document written then keeps that old code as the name, so the
 * line says today's code once and never two codes as two people.
 */
export const personWords = (person: { id: string; code: string; name: string }, codes: CodesNow) =>
  notNamed(person) ? codes('staff', person) : `${codes('staff', person)} · ${person.name}`;
