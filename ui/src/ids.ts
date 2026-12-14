import { tokensFrom } from '@credo/shared';
import { monotonicFactory } from 'ulid';

/** Makes the id of every add (the id a page sends with it, which a second press of the same add repeats), and the version of each record the fake saves, as the back end's does. */
export const { newId, newVersion } = tokensFrom(monotonicFactory());
