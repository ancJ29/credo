import { type StoredUser, waitAfter } from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { verifyAgainstNobody, verifyPassword } from '../calling/password';
import { forbidden, HttpError } from '../errors';
import { clearWait, countTry, type waitKeyFrom } from '../records/sign-in-wait';
import type { SignedIn } from './request';

/** The 429 of a name that must wait, in the shape `waitReplySchema` says. */
export const waitError = (waitSeconds: number) => new HttpError(429, 'Wait', { waitSeconds });

/** Whether `password` is the one a sign-in record holds. A record with none (a person who has only
 * come in by a QR code) still spends the check, so it takes as long as a wrong one. */
async function holdsPassword(user: StoredUser, password: string) {
  if (!user.passwordHash) {
    await verifyAgainstNobody(password);
    return false;
  }
  return await verifyPassword(password, user.passwordHash);
}

/** The signed-in person's current password, asked again before an act on their own account: the try is
 * counted under their sign-in name, as at the door, a wrong one is a 403 (a 429 from the sixth), and a
 * right one clears the count. */
export async function mustKnowPassword(
  request: FastifyRequest,
  who: SignedIn,
  current: string,
  { waitKey, now }: { waitKey: ReturnType<typeof waitKeyFrom>; now: () => number },
) {
  const counted = await countTry(request.storage, waitKey, who.signInName, now);
  if ('refused' in counted) throw waitError(counted.refused);
  if (!(await holdsPassword(who.signIn.user, current))) {
    const seconds = waitAfter(counted.wrong);
    throw seconds > 0 ? waitError(seconds) : forbidden();
  }
  await clearWait(request.storage, waitKey, who.signInName);
}
