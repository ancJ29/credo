import { ULID } from '@credo/shared';
import { expect } from 'vitest';
import type { CreateOrderResult } from '../src/api';

/** The order a first save made, for a test whose save is the first: one the answer calls already saved fails the test. */
export async function firstMade(result: Promise<CreateOrderResult>) {
  const answer = await result;
  if (answer.kind !== 'done') throw new Error('the order was already saved by an earlier press');
  return answer.doc;
}

/** Any id as a page makes it for its own add: a ulid, which the add sends at every press. */
export const AN_ID = expect.stringMatching(ULID) as string;
