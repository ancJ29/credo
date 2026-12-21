import type { TenantConfig } from '@credo/shared';
import { type Dispatch, type SetStateAction, useState } from 'react';
import { GROUPS, type GroupId, isSaved, sameValue, withGroup } from './settingsGroups';

type Outcome = 'saved' | 'failed' | 'refused' | 'conflict' | null;

/** The draft with every field this person has not touched taken from the settings now stored: another session's newer change is never shown as theirs, and a Save sent over it never writes the old value back. */
const rebased = (draft: TenantConfig, before: TenantConfig, now: TenantConfig): TenantConfig => {
  const next: Record<string, unknown> = { ...draft };
  for (const field of new Set([...Object.keys(before), ...Object.keys(now)]) as Set<
    keyof TenantConfig
  >)
    if (sameValue(draft[field], before[field])) next[field] = now[field];
  return next as TenantConfig;
};

/** The one draft of the form, every group's fields in it, kept above the page's loading state so a reload keeps it. It follows the stored settings as they change: a group's save that ended saved takes that group's stored values (what the back end trimmed is no longer "unsaved"), and a reload after a conflict takes the open group's newer values and keeps the other groups' changes. */
export function useDraft(
  config: TenantConfig,
  outcome: Outcome,
  group: GroupId | null,
  typed?: TenantConfig,
): [TenantConfig, Dispatch<SetStateAction<TenantConfig>>] {
  const [draft, setDraft] = useState(typed ?? config);
  const [seen, setSeen] = useState({ config, outcome });
  if (seen.config !== config || seen.outcome !== outcome) {
    setSeen({ config, outcome });
    const open = GROUPS.filter(isSaved).find((candidate) => candidate.id === group);
    const retake =
      open &&
      ((outcome === 'saved' && seen.outcome !== 'saved') ||
        // "Reload" ends the conflict as the settings move; a picture's save moves them too, with the
        // conflict still standing, and the typed text stays.
        (seen.outcome === 'conflict' && outcome !== 'conflict' && seen.config !== config));
    setDraft((was) => {
      const next = rebased(was, seen.config, config);
      return retake ? withGroup(next, config, open) : next;
    });
  }
  return [draft, setDraft];
}
