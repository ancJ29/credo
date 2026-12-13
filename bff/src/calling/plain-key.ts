import { hkdfSync } from 'node:crypto';

/** The plain key of an environment: the one value that lets a call go plain to an `on` back end. It is
 * derived from the environment's internal key with a purpose of its own (as `waitKeyFrom` derives
 * the sign-in wait's key), so each environment has a key of its own, a renewed internal key makes a new
 * one, and nothing more is set at a deploy. It opens the 406 gate and nothing else. An empty secret makes
 * none: a key worked out from nothing is a key anybody can work out. */
export const plainKeyFrom = (secret: string) =>
  secret === ''
    ? undefined
    : Buffer.from(hkdfSync('sha256', secret, '', 'credo plain key', 32)).toString('hex');
