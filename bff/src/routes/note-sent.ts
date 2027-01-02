import { copySentTo, type DeliveryDoc } from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { HttpError } from '../errors';
import { whoOf } from '../guard';

/** An act on a note that an order's or a note's right lets a person do who may not be sent that note
 * (`copySentTo`, and not its driver): it is done and answered with no record, and a conflict's current record, where
 * it carries one, goes too. The rest of a refusal names no record and stays. */
export const noteAct =
  <T>(act: (request: FastifyRequest) => Promise<T>) =>
  async (request: FastifyRequest): Promise<T | null> => {
    const who = whoOf(request);
    if (copySentTo('deliveries', who)) return await act(request);
    // an answer or a conflict may hold anything: an order has no driver
    const theirs = (doc: unknown) =>
      (doc as { record?: Partial<DeliveryDoc['record']> } | null)?.record?.driver?.id ===
      who.employeeId;
    try {
      const answer = await act(request);
      return theirs(answer) ? answer : null;
    } catch (error) {
      if (!(error instanceof HttpError) || error.status !== 409) throw error;
      const { current } = error.extra;
      if (current === undefined || theirs(current)) throw error;
      throw new HttpError(409, error.message, { ...error.extra, current: null });
    }
  };
