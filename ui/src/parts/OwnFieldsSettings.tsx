import { type ListSetupDoc, type SaveListSetupRequest, type TenantConfig } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SaveListSetupResult } from '../api';
import { FormMessage } from '../components/molecules/FormMessage';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { type RecordOutcome, SaveMessage } from '../components/organisms/SaveMessage';
import { Loaded } from '../frame/Loaded';
import { useLoad } from '../page';
import { sameWhateverTheKeyOrder } from '../rightsParent';
import { useSave } from '../useSave';
import { useSavePart } from './OneSaveBar';
import { OwnFieldsEditor, ownDraftsOf, ownFieldsFrom, ownSaidByBoxes } from './OwnFieldsEditor';

type FormProps = {
  /** An order's rows hold the tick "on the note"; a delivery note's hold none. */
  tick: 'onNote' | 'none';
  setup: ListSetupDoc['setup'];
  saving: boolean;
  outcome: RecordOutcome;
  onSave: (setup: SaveListSetupRequest['setup']) => Promise<void>;
  onReload: () => void;
};

/** The section's form: the rows, saved by the page's bar once something changed. */
function FieldsForm({ tick, setup, saving, outcome, onSave, onReload }: FormProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as TenantConfig['defaultLanguage'];
  const [first] = useState(() => ownDraftsOf(setup.customFields));
  const [own, setOwn] = useState(first);
  const [open, setOpen] = useState<string | null>(null);
  const [counter, setCounter] = useState(3000);
  const nextKey = () => {
    setCounter((n) => n + 1);
    return counter;
  };
  /** Set once the rows typed were refused: nothing is sent. */
  const [refused, setRefused] = useState(false);
  const changed = !sameWhateverTheKeyOrder(own, first);

  const submit = useSavePart({
    changed,
    busy: saving,
    save: () => {
      const kept = ownFieldsFrom(own);
      setRefused(!kept.success);
      return kept.success ? onSave({ customFields: kept.data }) : undefined;
    },
    undo: () => {
      setOwn(first);
      setOpen(null);
      setRefused(false);
    },
  });

  return (
    <form onSubmit={submit} noValidate>
      <SettingsSection
        title={t('lists.ownTitle')}
        split
        // A save draws the form anew (its version): what it came to is inside, so the fold opens on it.
        fold={{
          line: setup.customFields.map((field) => field.label[language]).join(', '),
          opens: outcome !== null || refused,
        }}
      >
        <Stack gap="sm">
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
          {refused && !ownSaidByBoxes(own) && (
            <FormMessage reveal kind="error">
              {t('setup.ownInvalid')}
            </FormMessage>
          )}
          <OwnFieldsEditor
            fields={own}
            refused={refused}
            tick={tick}
            onChange={setOwn}
            nextKey={nextKey}
            open={open}
            onOpen={setOpen}
          />
        </Stack>
      </SettingsSection>
    </form>
  );
}

/** The own fields of a kind of transaction, a section of its settings page saved over its own version: the root's, and the console's over a client's. */
export function OwnFieldsSettings({
  tick,
  readKey,
  read,
  save,
  onSignedOut,
  onForbidden,
}: {
  tick: FormProps['tick'];
  readKey: readonly string[];
  read: () => Promise<ListSetupDoc>;
  save: (setup: SaveListSetupRequest['setup'], version: string) => Promise<SaveListSetupResult>;
  onSignedOut: () => void;
  onForbidden?: (() => void) | undefined;
}) {
  const refusal = { onSignedOut, ...(onForbidden ? { onForbidden } : {}) };
  const loaded = useLoad(readKey, read, refusal, { fresh: true });
  const write = useSave<ListSetupDoc>(refusal, { refusedOn400: true });
  const [saved, setSaved] = useState(false);
  const doc = loaded.data;
  const outcome: RecordOutcome = write.outcome?.kind ?? (saved ? 'saved' : null);

  async function send(setup: SaveListSetupRequest['setup'], version: string) {
    setSaved(false);
    const result = await write.run(() => save(setup, version));
    if (result) {
      loaded.put(result.doc);
      setSaved(true);
    }
  }

  return (
    <Loaded status={doc ? 'ready' : loaded.status} onRetry={loaded.reload}>
      {doc && (
        <FieldsForm
          key={doc.version}
          tick={tick}
          setup={doc.setup}
          saving={write.busy}
          outcome={outcome}
          onSave={(setup) => send(setup, doc.version)}
          onReload={() => {
            write.clear();
            setSaved(false);
            loaded.reload();
          }}
        />
      )}
    </Loaded>
  );
}
