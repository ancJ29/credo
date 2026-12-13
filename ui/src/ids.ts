import { tokensFrom } from '@credo/shared';
import { monotonicFactory } from 'ulid';

/** Makes the id of every record the fake adds, and the version of each it saves, as the back end's does. */
export const { newId, newVersion } = tokensFrom(monotonicFactory());
