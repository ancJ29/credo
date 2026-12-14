import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

/** What an add pressed again met: `saved`, the record was saved by an earlier press with other content than this press
 * sent; `password`, the same for a person the root added, whose first password was shown once and cannot be shown again; `both`, the two together (the root's second press held other content). */
export type Before = 'saved' | 'password' | 'both';

/**
 * The message a record's page says once, after an add that met its own earlier press: the add sends it as the state of
 * the address it opens (`{ before }`, `navigate(path, { state: beforeState(kind) })`). It is taken when the page opens and
 * held while the page stays; `drop` ends it (the record was saved there) and removes it from the browser's history
 * entry, keeping the address and the rest of its state, so a reload or a way back to the entry says nothing.
 */
export function useBefore(): { before: Before | null; drop: () => void } {
  const location = useLocation();
  const navigate = useNavigate();
  const sent = (location.state as { before?: unknown } | null)?.before;
  const [before, setBefore] = useState<Before | null>(
    sent === 'saved' || sent === 'password' || sent === 'both' ? sent : null,
  );
  const { pathname, search, hash } = location;
  return {
    before,
    drop: () => {
      if (before === null) return;
      setBefore(null);
      const { before: _gone, ...rest } = location.state as Record<string, unknown>;
      void navigate({ pathname, search, hash }, { replace: true, state: rest });
    },
  };
}

/** The state an add hands the page it opens when it met its own earlier press. */
export const beforeState = (before: Before) => ({ state: { before } });
