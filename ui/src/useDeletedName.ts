import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

/** What a page carried to the list in the state of its address: the name of a person just deleted, or
 * how the quick naming went. */
export type Carried = {
  deleted?: string;
  saved?: { named: number; skipped: number };
};

const countOf = (value: unknown) => (typeof value === 'number' ? value : 0);

/**
 * What a page sent to the list as the state of the address it goes back to, to say once above it: the name of
 * a record just deleted from its own page (`{ deleted }`), or how many people the quick naming named and
 * left (`{ saved: { named, skipped } }`). It is taken when the list opens and held while the page
 * stays, and dropped from the browser's history entry (a `replace` that keeps the address), so a reload or a way
 * back to the entry says nothing. Call it before `useListState`: both replace the entry in the same commit, this one
 * with the address the page opened at and the list's with the kept narrowing written over a bare one, the later
 * winning, so the narrowing is written after the state is dropped.
 */
export function useCarried(): Carried {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as { deleted?: unknown; saved?: unknown } | null;
  const { deleted } = state ?? {};
  const saved = state?.saved as { named?: unknown; skipped?: unknown } | undefined;
  const [carried] = useState<Carried>(() => ({
    ...(typeof deleted === 'string' ? { deleted } : {}),
    ...(saved && typeof saved === 'object'
      ? { saved: { named: countOf(saved.named), skipped: countOf(saved.skipped) } }
      : {}),
  }));
  const { pathname, search, hash } = location;
  const sent = typeof deleted === 'string' || (!!saved && typeof saved === 'object');
  useEffect(() => {
    if (sent) void navigate({ pathname, search, hash }, { replace: true, state: null });
  }, [sent, navigate, pathname, search, hash]);
  return carried;
}

/** The name of a record just deleted from its own page, to say once above the list (`useCarried`). */
export const useDeletedName = (): string | undefined => useCarried().deleted;
