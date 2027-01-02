import { copySentTo, type DeliveryDoc } from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { conflict, HttpError } from '../errors';
import { whoOf } from '../guard';

/** An act on a note that an order's or a note's right lets a person do who may not be sent that note
 * (`copySentTo`, and not its driver): it is done and answered with no record, and a conflict carries none. */
export const noteAct =
  <T>(act: (request: FastifyRequest) => Promise<T>) =>
  async (request: FastifyRequest): Promise<T | null> => {
    const who = whoOf(request);
    if (copySentTo('deliveries', who)) return await act(request);
    const theirs = (doc: unknown) => (doc as DeliveryDoc).record.driver.id === who.employeeId;
    try {
      const answer = await act(request);
      return theirs(answer) ? answer : null;
    } catch (error) {
      if (!(error instanceof HttpError) || error.status !== 409) throw error;
      throw theirs(error.extra.current) ? error : conflict(null);
    }
  };
