import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type RecordOutcome, SaveMessage } from '../components/organisms/SaveMessage';
import { useLoad } from '../page';
import { useSave } from '../useSave';

/**
 * A section of a settings page that reads and saves a record by itself: its read, its save and what the save came
 * to. `run` takes the section's one save call and keeps the record it answers; `reload` is the conflict's, `retry`
 * the failed read's.
 */
export function useSettingPart<Doc extends { version: string }>({
  readKey,
  read,
  onSaved,
  onSignedOut,
  onForbidden,
}: {
  readKey: readonly string[];
  read: () => Promise<Doc>;
  /** Has the open app read the settings again, so its pages follow at once. */
  onSaved?: (() => Promise<void>) | undefined;
  onSignedOut: () => void;
  onForbidden?: (() => void) | undefined;
}) {
  const refusal = { onSignedOut, ...(onForbidden ? { onForbidden } : {}) };
  // Not kept once left: another section's save moves the record's version.
  const loaded = useLoad(readKey, read, refusal, { fresh: true });
  const write = useSave<Doc>(refusal, { refusedOn400: true });
  const [saved, setSaved] = useState(false);
  const doc = loaded.data;
  const outcome: RecordOutcome = write.outcome?.kind ?? (saved ? 'saved' : null);

  async function run(call: () => Promise<{ kind: 'saved'; doc: Doc } | { kind: 'conflict' }>) {
    setSaved(false);
    const result = await write.run(call);
    if (result) {
      loaded.put(result.doc);
      setSaved(true);
      await onSaved?.();
    }
  }

  return {
    status: doc ? 'ready' : loaded.status,
    doc,
    outcome,
    busy: write.busy,
    run,
    retry: loaded.reload,
    reload: () => {
      write.clear();
      setSaved(false);
      loaded.reload();
    },
  };
}

/** What a section's last save came to, in the settings' words. */
export function SetupSays({ outcome, onReload }: { outcome: RecordOutcome; onReload: () => void }) {
  const { t } = useTranslation();
  return (
    <SaveMessage
      outcome={outcome}
      words={{
        saved: t('settings.savedMark'),
        failed: t('setup.saveFailed'),
        forbidden: t('setup.saveFailed'),
        refused: t('setup.saveRefused'),
        conflict: t('setup.conflict'),
        reload: t('setup.conflictReload'),
      }}
      onReload={onReload}
    />
  );
}
