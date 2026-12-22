import { describe, expect, it } from 'vitest';
import {
  clientDeliverySetupRoute,
  clientOrderSetupRoute,
  DOCUMENT_SETUPS,
  documentSetupDocSchema,
  documentSetupSchema,
  NO_DOCUMENT_SETUPS,
  saveDocumentSetupRequestSchema,
} from './document-setup';
import { ROUTES } from './wire';

const TAG = '01JABCDEFGHJKMNPQRSTVWXYZ0';

describe('The setup of an order’s and a request’s code', () => {
  it('holds a prefix and digits checked as the staff’s are, and nothing besides', () => {
    const ok = (numbering: unknown) => documentSetupSchema.safeParse({ numbering }).success;
    expect(ok({ prefix: 'SO-', digits: 4 })).toBe(true);
    expect(ok({ prefix: '', digits: 3 })).toBe(true);
    expect(ok({ prefix: 'so-', digits: 3 })).toBe(false);
    expect(ok({ prefix: 'DH-', digits: 0 })).toBe(false);
    expect(ok({ prefix: 'DH-', digits: 9 })).toBe(false);
    expect(
      documentSetupSchema.safeParse({ numbering: NO_DOCUMENT_SETUPS.orders.numbering, x: 1 })
        .success,
    ).toBe(false);
    expect(documentSetupSchema.safeParse({}).success).toBe(false);
  });

  it('starts as DH- and GH- with three digits', () => {
    expect(NO_DOCUMENT_SETUPS.orders.numbering).toEqual({ prefix: 'DH-', digits: 3 });
    expect(NO_DOCUMENT_SETUPS.deliveries.numbering).toEqual({ prefix: 'GH-', digits: 3 });
    expect([...DOCUMENT_SETUPS]).toEqual(['orders', 'deliveries']);
  });

  it('is read with a version, and saved over the version read', () => {
    const setup = NO_DOCUMENT_SETUPS.orders;
    expect(documentSetupDocSchema.safeParse({ setup, version: '' }).success).toBe(true);
    const save = (version: unknown) =>
      saveDocumentSetupRequestSchema.safeParse({ setup, version }).success;
    expect(save(TAG)).toBe(true);
    expect(save('')).toBe(true);
    expect(save('v1')).toBe(false);
    expect(save(null)).toBe(false);
    expect(saveDocumentSetupRequestSchema.safeParse({ setup, version: '', id: 1 }).success).toBe(
      false,
    );
  });

  it('is the root’s routes', () => {
    expect(ROUTES.orderSetup).toBe('/api/order-setup');
    expect(ROUTES.deliverySetup).toBe('/api/delivery-setup');
  });

  it('is the operator’s routes, by the client’s code', () => {
    expect(clientOrderSetupRoute('acme-vn')).toBe('/api/operator/clients/acme-vn/order-setup');
    expect(clientDeliverySetupRoute('acme-vn')).toBe(
      '/api/operator/clients/acme-vn/delivery-setup',
    );
  });
});
