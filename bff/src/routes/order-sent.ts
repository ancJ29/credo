import { copySentTo } from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { conflict, HttpError } from '../errors';
import { whoOf } from '../guard';

const sentOrders = (request: FastifyRequest) => copySentTo('orders', whoOf(request));

/** The order an act answers beside its own record: to who is sent orders (`copySentTo`), else null. */
export const orderSent = <T>(request: FastifyRequest, order: T): T | null =>
  sentOrders(request) ? order : null;

/** An act whose whole answer is its order, as {@link orderSent} answers one: null to who is not sent orders, and a
 * conflict's current record with it. */
export async function orderActSent<T>(request: FastifyRequest, act: () => Promise<T>) {
  if (sentOrders(request)) return await act();
  try {
    await act();
    return null;
  } catch (error) {
    throw error instanceof HttpError && error.status === 409 ? conflict(null) : error;
  }
}
