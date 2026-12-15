import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

/** What a page carried to the list in the state of its address: the name of a person just deleted, or
 * how the quick naming went, or what the first setup made. */
export type Carried = {
  deleted?: string;
  saved?: { named: number; skipped: number };
  /** What the first setup made, or `none` where the company had a department or a second person already. */
  made?: { departments: number; people: number } | 'none';
};

const countOf = (value: unknown) => (typeof value === 'number' ? value : 0);
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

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
  const state = location.state as { deleted?: unknown; saved?: unknown; made?: unknown } | null;
  const { deleted, saved, made } = state ?? {};
  const [carried] = useState<Carried>(() => ({
    ...(typeof deleted === 'string' ? { deleted } : {}),
    ...(isObject(saved)
      ? { saved: { named: countOf(saved.named), skipped: countOf(saved.skipped) } }
      : {}),
    ...(isObject(made)
      ? { made: { departments: countOf(made.departments), people: countOf(made.people) } }
      : made === 'none'
        ? { made }
        : {}),
  }));
  const { pathname, search, hash } = location;
  const sent = typeof deleted === 'string' || isObject(saved) || isObject(made) || made === 'none';
  useEffect(() => {
    if (sent) void navigate({ pathname, search, hash }, { replace: true, state: null });
  }, [sent, navigate, pathname, search, hash]);
  return carried;
}

/** The name of a record just deleted from its own page, to say once above the list (`useCarried`). */
export const useDeletedName = (): string | undefined => useCarried().deleted;
