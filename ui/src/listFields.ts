import { type CustomField, PICKS_REFUSED, type SetupList } from '@credo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useCopy } from './copies';
import type { PageProps } from './page';

const NONE: readonly CustomField[] = [];

/**
 * The own fields of one list, as the copy `list-fields` holds them, and whether it has answered. A page
 * that draws its boxes once, as it opens (a record's form), waits until the copy has `answered`, read or
 * failed: the device hands back a record and the fields a moment apart, and a form drawn before the
 * fields would never show them. Failed, the list has none for now, and a save keeps the values it did
 * not show. `version` is the copy's, which a form drawn from the fields holds in its key. A list's page
 * that draws columns waits for nothing: they come when they come. A read held back for want of a
 * network counts as answered too: a record the device holds opens offline, and the fields come with the line.
 */
export function useListFields(list: SetupList, page: PageProps) {
  const copy = useCopy('list-fields', page);
  return {
    fields: copy.data?.[list] ?? NONE,
    answered: copy.status !== 'loading' || copy.paused,
    failed: copy.status === 'failed',
    version: copy.data?.version ?? '',
    /** Reads the fields again after a first read that failed. */
    reload: copy.reload,
  };
}

/** A save refused for cells by a field no longer picked on orders reads the fields again, so the form drops them. */
export function useRereadOnRefused(detail: string | null) {
  const client = useQueryClient();
  useEffect(() => {
    if (detail === PICKS_REFUSED) void client.invalidateQueries({ queryKey: ['list-fields'] });
  }, [client, detail]);
}
