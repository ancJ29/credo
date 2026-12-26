import { useState } from 'react';
import { ApiError } from './api';
import { type Refusal, refusal } from './page';
import { PasskeyNotGiven } from './passkeys';

/** What a write left: nothing yet, a refusal or failure that kept what was typed, or someone's newer record. */
export type Outcome<Doc> =
  | { kind: 'forbidden' }
  | { kind: 'refused'; detail?: string }
  /** For a page that says more than "failed": `detail` is what the BFF's refusal marked in its `details`, and `why`
   * names two failures apart: the passkey the write asked for was not given, or the record it was for is gone. */
  | { kind: 'failed'; detail?: string | null; why?: 'notGiven' | 'gone' }
  | { kind: 'conflict'; current: Doc | null }
  | null;

/** A write that met a newer record answers this; the doc is what is current, when the write knows it. */
type Conflict<Doc> = { kind: 'conflict'; current?: Doc | null };

/** A save as one state: busy through the call, the outcome of the last one. The answer that is not a conflict is
 * handed back for the screen to keep; a throw goes through `refusal`, and a 400 is `refused` only where the
 * screen asks (`refusedOn400`), as a 409 where the route's 409 means it refused before it changed anything
 * (`refusedOn409`). */
export function useSave<Doc>(
  page: Refusal,
  {
    refusedOn400 = false,
    refusedOn409 = false,
  }: { refusedOn400?: boolean; refusedOn409?: boolean } = {},
) {
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome<Doc>>(null);

  /** Runs the call; resolves to its done answer, or to null when the outcome says what happened. `onConflict` is
   * handed the newer record a conflict met, or null where the write does not know it. */
  async function run<R extends { kind: string }>(
    call: () => Promise<R | Conflict<Doc>>,
    onConflict?: (current: Doc | null) => void,
  ): Promise<Exclude<R, { kind: 'conflict' }> | null> {
    setBusy(true);
    setOutcome(null);
    let done: Exclude<R, { kind: 'conflict' }> | null = null;
    try {
      const result = await call();
      if (result.kind === 'conflict') {
        const current = (result as Conflict<Doc>).current ?? null;
        setOutcome({ kind: 'conflict', current });
        onConflict?.(current);
      } else {
        done = result as Exclude<R, { kind: 'conflict' }>;
      }
    } catch (error) {
      const how = refusal(error, page);
      const { status, detail } = error instanceof ApiError ? error : { status: null, detail: null };
      if (how === 'forbidden') setOutcome({ kind: 'forbidden' });
      else if (refusedOn400 && status === 400)
        setOutcome({ kind: 'refused', ...(detail === null ? {} : { detail }) });
      else if (refusedOn409 && status === 409) setOutcome({ kind: 'refused' });
      else if (error instanceof PasskeyNotGiven) setOutcome({ kind: 'failed', why: 'notGiven' });
      else if (status === 404) setOutcome({ kind: 'failed', detail, why: 'gone' });
      else setOutcome({ kind: 'failed', detail });
    }
    setBusy(false);
    return done;
  }

  return {
    busy,
    outcome,
    /** What the BFF's refusal marked, where the write failed with one that did; null otherwise. */
    detail:
      outcome?.kind === 'failed' || outcome?.kind === 'refused' ? (outcome.detail ?? null) : null,
    run,
    clear: () => setOutcome(null),
  };
}
