import { tokensFrom } from '@credo/shared';
import { monotonicFactory } from 'ulid';

/** Makes the id of every record the fake adds, as the back end's does. */
export const { newId } = tokensFrom(monotonicFactory());
