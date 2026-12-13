import { CStorageError } from '@credo/shared';
import type { z } from 'zod';

/** An answer the route chose, with the body a caller reads. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

/** A call that names no live session, or a way in that is not good: the one answer that signs the
 * UI out. */
export const unauthorized = () => new HttpError(401, 'Unauthorized');

/** A caller who is known and may not do this. */
export const forbidden = () => new HttpError(403, 'Forbidden');

/** A 409 holding what the caller's tag has moved to. */
export const conflict = (current: unknown) => new HttpError(409, 'Conflict', { current });

/** Only a 401 signs the UI out, so an outage must never read as one: any c-storage failure is
 * 503 and what no route expected is 500 with nothing of its cause. A c-storage 400 is the BFF's
 * own bug (a request it should have refused or formed better), so it is a 500 and logged. */
export function replyFor(error: unknown) {
  if (error instanceof HttpError) {
    return { status: error.status, body: { error: error.message, ...error.extra } };
  }
  if (error instanceof CStorageError && error.status !== 400) {
    return { status: 503, body: { error: 'Service unavailable' } };
  }
  const status =
    typeof error === 'object' && error !== null && 'statusCode' in error ? error.statusCode : null;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return { status, body: { error: 'Bad request' } };
  }
  return { status: 500, body: { error: 'Internal error' } };
}

/** A body or value read under its schema, or a 400 naming where it failed. */
export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const details = result.error.issues
    .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
    .join('; ');
  throw new HttpError(400, 'Bad request', { details });
}
