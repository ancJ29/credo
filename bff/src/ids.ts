import { tokensFrom } from '@credo/shared';
import { monotonicFactory } from 'ulid';

/** Makes the id of every record the back end adds: one factory for the process, so the ids of one
 * millisecond differ and come out in the order made. */
export const { newId } = tokensFrom(monotonicFactory());
