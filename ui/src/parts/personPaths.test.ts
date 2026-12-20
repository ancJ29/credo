import type { OrderCustomer } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import type { PageProps } from '../page';
import { customerPathFor, staffPathFor } from './personPaths';

const who = (permissions: Record<string, boolean>) =>
  ({ root: false, permissions }) as unknown as PageProps['user'];
const regular = { id: 'c1', code: 'KH-1', name: 'Minh', extra: {} } as OrderCustomer;
const walkIn = { walkIn: true, name: 'Khách lẻ', extra: {} } as OrderCustomer;

describe('customerPathFor', () => {
  it('is the customer’s page for whoever may open customers', () => {
    expect(customerPathFor(who({ 'customers.canView': true }), regular)).toBe('/customers/c1');
  });

  it('is none for one who may not, and none for a walk-in buyer', () => {
    expect(customerPathFor(who({}), regular)).toBeUndefined();
    expect(customerPathFor(who({ 'customers.canView': true }), walkIn)).toBeUndefined();
  });
});

describe('staffPathFor', () => {
  it('is the person’s page for whoever may open staff, and none for one who may not', () => {
    expect(staffPathFor(who({ 'staff.canView': true }), 'e1')).toBe('/staff/e1');
    expect(staffPathFor(who({}), 'e1')).toBeUndefined();
  });
});
