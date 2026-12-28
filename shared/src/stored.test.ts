import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import * as everything from './index';
import { CUSTOMER_KIND, customerSchema, storedCustomersSchema } from './lists';
import { ORDER_KIND, orderSchema, storedOrdersSchema } from './orders';
import { newestOf } from './schema-forms';
import { employeeSchema } from './staff';
import { storedAs, storedOf } from './stored';

const customer = { id: 'c1', code: 'KH-001', name: 'Công ty A', extra: {} };

describe('storedOf', () => {
  it('derives from every schema the package exports', () => {
    const schemas = Object.entries(everything as Record<string, unknown>).flatMap(
      ([name, value]) => (value instanceof z.ZodType ? [[name, value] as const] : []),
    );
    expect(schemas.length).toBeGreaterThan(100);
    for (const [name, schema] of schemas) {
      expect(() => storedOf(schema), name).not.toThrow();
    }
  });

  it('keeps the unknown fields of a list, a doc, a record, an order’s line and a licence', () => {
    const list = {
      later: 1,
      records: [{ v: 'v1', later: 2, record: { ...customer, later: 3 } }],
    };
    // a customer read back takes its newest form, and the unknown fields stay
    expect(storedOf(storedCustomersSchema).parse(list)).toEqual({
      later: 1,
      records: [
        {
          v: 'v1',
          later: 2,
          record: { ...customer, later: 3, schemaVersion: newestOf(CUSTOMER_KIND) },
        },
      ],
    });

    const line = {
      productId: 'p1',
      code: 'SP-001',
      name: 'Xi măng',
      unit: 'bao',
      price: 5,
      quantity: 2,
      amount: 10,
      later: 4,
    };
    const order = {
      id: 'o1',
      number: 'DH-00001',
      day: '2026-12-14',
      state: 'draft',
      customer,
      lines: [line],
      total: 10,
      request: null,
      madeAt: 1,
      extra: {},
    };
    expect(storedOf(orderSchema).parse(order)).toEqual(order);
    // a record with no form is read as the first and stamped with the kind's newest, the rest kept
    const stamped = {
      ...order,
      // the customer the order holds takes its own kind's newest form
      customer: { ...customer, schemaVersion: newestOf(CUSTOMER_KIND) },
      schemaVersion: newestOf(ORDER_KIND),
    };
    expect(storedOf(storedOrdersSchema).parse({ records: [{ v: 'v', record: order }] })).toEqual({
      records: [{ v: 'v', record: stamped }],
    });

    const person = {
      id: 'e1',
      code: 'EMP-0001',
      name: 'A',
      department: null,
      position: null,
      personal: { licence: { number: 'A1', later: 5 }, later: 6 },
    };
    expect(storedOf(employeeSchema).parse(person)).toMatchObject({
      personal: { licence: { number: 'A1', later: 5 }, later: 6 },
      archived: false,
      permissions: {},
      extra: {},
    });
  });

  it('does not check a limit, a pattern, a refinement or a closed list of words again', () => {
    const tooLong = { ...customer, name: 'x'.repeat(500), code: 'not a code' };
    expect(customerSchema.safeParse(tooLong).success).toBe(false);
    expect(storedOf(customerSchema).parse(tooLong).name).toHaveLength(500);

    const order = {
      id: 'o1',
      number: 'later',
      day: 'not a day',
      state: 'a state of later',
      customer,
      lines: [],
      total: -1,
      request: null,
      madeAt: 1,
    };
    expect(storedOf(orderSchema).parse(order).state).toBe('a state of later');
    const heavy = { ...customer, extra: { note: 'x'.repeat(20_000) } };
    expect(storedOf(customerSchema).parse(heavy).extra.note).toHaveLength(20_000);
  });

  it('still refuses a field missing or of another type, and keeps the defaults', () => {
    const stored = storedOf(customerSchema);
    expect(stored.safeParse({ id: 'c1', code: 'KH-001', extra: {} }).success).toBe(false);
    expect(stored.safeParse({ ...customer, name: 7 }).success).toBe(false);
    expect(stored.safeParse({ ...customer, extra: 'text' }).success).toBe(false);
    expect(stored.parse({ id: 'c1', code: 'KH-001', name: 'A' }).extra).toEqual({});
    const priced = z.strictObject({ price: z.number().int().min(1) });
    expect(storedOf(priced).safeParse({ price: '5' }).success).toBe(false);
  });

  it('reads a union, a record, an optional and a nullable member by the loosened members', () => {
    const shape = z.strictObject({
      kind: z.enum(['a', 'b']),
      either: z.union([z.strictObject({ one: z.string() }), z.strictObject({ two: z.number() })]),
      by: z.record(z.enum(['x', 'y']), z.strictObject({ n: z.number().max(1) })),
      maybe: z.string().max(2).optional(),
      nothing: z.string().nullable(),
    });
    const read = storedOf(shape).parse({
      kind: 'c',
      either: { two: 9, more: 1 },
      by: { z: { n: 5, more: 2 } },
      maybe: 'long',
      nothing: null,
    });
    expect(read).toEqual({
      kind: 'c',
      either: { two: 9, more: 1 },
      by: { z: { n: 5, more: 2 } },
      maybe: 'long',
      nothing: null,
    });
  });

  it('keeps a discriminator and a literal, so a copy’s two shapes stay apart', () => {
    const reply = storedOf(
      z.discriminatedUnion('changed', [
        z.strictObject({ changed: z.literal(false), version: z.string() }),
        z.strictObject({ changed: z.literal(true), data: z.number() }),
      ]),
    );
    expect(reply.parse({ changed: true, data: 1, more: 1 })).toEqual({
      changed: true,
      data: 1,
      more: 1,
    });
    expect(reply.safeParse({ changed: 'maybe' }).success).toBe(false);
  });

  it('reads through a pipe, and leaves what it cannot loosen as it is', () => {
    const piped = z.strictObject({ at: z.string().pipe(z.string().min(5)) });
    expect(storedOf(piped).parse({ at: 'ab', more: 1 })).toEqual({ at: 'ab', more: 1 });
    const upper = z.strictObject({ name: z.string().transform((text) => text.toUpperCase()) });
    expect(storedOf(upper).parse({ name: 'ab' }).name).toBe('AB');
    expect(storedOf(z.custom<number>(() => false)).parse('anything')).toBe('anything');
  });

  it('reads once: the same schema gives the same reading, and a reading named by hand wins', () => {
    expect(storedOf(customerSchema)).toBe(storedOf(customerSchema));
    const hand = z.string();
    const reading = z.number();
    expect(storedAs(hand, reading)).toBe(hand);
    expect(storedOf(hand)).toBe(reading);
  });
});
