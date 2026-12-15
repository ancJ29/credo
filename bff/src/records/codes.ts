import {
  CODE_TAKEN,
  type Numbering,
  normaliseEmployeeCode,
  numberIn,
  ROOT_NAME,
} from '@credo/shared';
import { HttpError } from '../errors';

/** The code `ROOT`, in any case, which the owner's sign-in answers to and no person may hold. */
export const ROOT_CODE = normaliseEmployeeCode(ROOT_NAME);

/** The refusal of a code another record holds, or that no person may have: a 409 marked `CODE_TAKEN`,
 * which carries no `current` and so is told from a version that moved. */
export const codeTaken = () => new HttpError(409, 'That code is taken', { details: CODE_TAKEN });

/** The code of a record changed, judged over the list as it stands: held by another record, a 409 marked
 * `CODE_TAKEN`; `ROOT` too where `reserved` says so (a person's). A record that keeps its code is not judged. */
export function mustHoldCode(
  records: readonly { id: string; code: string }[],
  was: { id: string; code: string },
  code: string,
  { reserved = false }: { reserved?: boolean } = {},
) {
  if (code === was.code) return;
  const held = records.some((other) => other.id !== was.id && other.code === code);
  if ((reserved && code === ROOT_CODE) || held) throw codeTaken();
}

/** The last numbers given with a code's counted, so that a number freed by a change of the code is
 * never given again, whether it was typed or drawn. */
export const counting = (
  given: Record<string, number> | undefined,
  { prefix }: Numbering,
  code: string,
) => ({
  ...given,
  [prefix]: Math.max(given?.[prefix] ?? 0, numberIn(code, prefix)),
});
