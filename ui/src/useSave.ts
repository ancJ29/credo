import { useState } from 'react';
import { ApiError } from './api';
import { type Refusal, refusal } from './page';

/** What a write left: nothing yet, a refusal or failure that kept what was typed, or someone's newer record. */
export type Outcome<Doc> =
  | { kind: 'forbidden' | 'refused' }
  /** `detail` is what the BFF's refusal marked in its `details`, for a page that says more than "failed". */
  | { kind: 'failed'; detail?: string | null }
  | { kind: 'conflict'; current: Doc | null }
  | null;

/** A write that met a newer record answers this; the doc is what is current, when the write knows it. */
type Conflict<Doc> = { kind: 'conflict'; current?: Doc | null };

/** A save as one state: busy through the call, the outcome of the last one. The answer that is not a conflict is
 * handed back for the screen to keep; a throw goes through `refusal`, and a 400 is `refused` only where the
 * screen asks (`refusedOn400`). */
export function useSave<Doc>(
  page: Refusal,
  { refusedOn400 = false }: { refusedOn400?: boolean } = {},
) {
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome<Doc>>(null);

  /** Runs the call; resolves to its done answer, or to null when the outcome says what happened. */
  async function run<R extends { kind: string }>(
    call: () => Promise<R | Conflict<Doc>>,
  ): Promise<Exclude<R, { kind: 'conflict' }> | null> {
    setBusy(true);
    setOutcome(null);
    let done: Exclude<R, { kind: 'conflict' }> | null = null;
    try {
      const result = await call();
      if (result.kind === 'conflict') {
        setOutcome({ kind: 'conflict', current: (result as Conflict<Doc>).current ?? null });
      } else {
        done = result as Exclude<R, { kind: 'conflict' }>;
      }
    } catch (error) {
      const how = refusal(error, page);
      const refused = refusedOn400 && error instanceof ApiError && error.status === 400;
      setOutcome(
        how === 'forbidden'
          ? { kind: 'forbidden' }
          : refused
            ? { kind: 'refused' }
            : { kind: 'failed', detail: error instanceof ApiError ? error.detail : null },
      );
    }
    setBusy(false);
    return done;
  }

  return { busy, outcome, run, clear: () => setOutcome(null) };
}
