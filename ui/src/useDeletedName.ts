import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

/**
 * The name of a record just deleted from its own page, to say once above the list: the page sends it as the
 * state of the address it goes back to (`{ deleted }`). It is taken when the list opens and held while the page
 * stays, and dropped from the browser's history entry (a `replace` that keeps the address), so a reload or a way
 * back to the entry says nothing. Call it before `useListState`: both replace the entry in the same commit, this one
 * with the address the page opened at and the list's with the kept narrowing written over a bare one, the later
 * winning, so the narrowing is written after the state is dropped.
 */
export function useDeletedName(): string | undefined {
  const location = useLocation();
  const navigate = useNavigate();
  const deleted = (location.state as { deleted?: unknown } | null)?.deleted;
  const [name] = useState(() => (typeof deleted === 'string' ? deleted : undefined));
  const { pathname, search, hash } = location;
  const carried = typeof deleted === 'string';
  useEffect(() => {
    if (carried) void navigate({ pathname, search, hash }, { replace: true, state: null });
  }, [carried, navigate, pathname, search, hash]);
  return name;
}
