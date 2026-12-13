import { tokensFrom } from '@credo/shared';
import { monotonicFactory } from 'ulid';

/** Makes the id of every record the back end adds, and each version it gives: one factory for the
 * process, so two of one millisecond differ and come out in the order made. */
export const { newId, newVersion } = tokensFrom(monotonicFactory());
