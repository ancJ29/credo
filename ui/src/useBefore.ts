import { useLayoutEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { historyPlace } from './historyPlace';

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

/** Whether the browser still stands on the entry the router drew under `key`. It does not between a way back and the
 * router hearing of it. A router in memory numbers no entry of the browser's: it stands where it drew. */
const standsOn = (key: string) =>
  // an entry that hands something on was written by the router, so it holds its key
  historyPlace() === undefined || (window.history.state as { key?: string }).key === key;

/**
 * What a new order's page hands the order's own page under `key` in the address's state. It is taken once, as the page
 * opens: held while the page stays and removed from the browser's history entry before anything else can happen, keeping
 * the address and the rest of its state, so a reload or a way back to the entry says nothing. An entry the person has
 * already gone back to is never rewritten.
 */
function useCarried<T>(key: string, read: (sent: unknown) => T | null): T | null {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as Record<string, unknown> | null;
  const sent = state?.[key];
  const [carried] = useState(() => read(sent));
  const { pathname, search, hash, key: entry } = location;
  // in the commit that draws the page: a passive effect on a slow phone runs after a way back, and would rewrite
  // the entry gone back to
  useLayoutEffect(() => {
    if (sent === undefined || !standsOn(entry)) return;
    const { [key]: _gone, ...rest } = state as Record<string, unknown>;
    void navigate({ pathname, search, hash }, { replace: true, state: rest });
  }, [key, sent, state, pathname, search, hash, entry, navigate]);
  return carried;
}

/** Why a new order's "Lưu" saved the draft and did not move it on. */
export type NotMoved = 'refused' | 'forbidden' | 'failed' | 'photos';

/** The reason a new order's page hands on (`{ notMoved }`), taken once (`useCarried`). */
export const useNotMoved = () =>
  useCarried<NotMoved>('notMoved', (sent) =>
    sent === 'refused' || sent === 'forbidden' || sent === 'failed' || sent === 'photos'
      ? sent
      : null,
  );

/** What a new order's save made: `made` saved and confirmed, `saved` a draft; `v` the version it left. */
export type Made = { what: 'made' | 'saved'; v: string };

/** What a new order's page says its save made (`{ made }`), taken once (`useCarried`). */
export const useMade = () => useCarried<Made>('made', (sent) => (sent ? (sent as Made) : null));
