import { type ListSetupDoc, type SaveListSetupRequest, type TenantConfig } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SaveListSetupResult } from '../api';
import { FormMessage } from '../components/molecules/FormMessage';
import { SettingsSection } from '../components/molecules/SettingsSection';
import type { RecordOutcome } from '../components/organisms/SaveMessage';
import { Loaded } from '../frame/Loaded';
import { sameWhateverTheKeyOrder } from '../rightsParent';
import { useSavePart } from './OneSaveBar';
import { SetupSays, useSettingPart } from './settingPart';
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
  /** The presses refused for the rows typed, nothing sent; 0 for none. */
  const [refused, setRefused] = useState(0);
  const changed = !sameWhateverTheKeyOrder(own, first);

  const submit = useSavePart({
    changed,
    busy: saving,
    save: () => {
      const kept = ownFieldsFrom(own);
      setRefused((times) => (kept.success ? 0 : times + 1));
      return kept.success ? onSave({ customFields: kept.data }) : undefined;
    },
    undo: () => {
      setOwn(first);
      setOpen(null);
      setRefused(0);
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
          opens: refused ? refused + 1 : outcome !== null,
        }}
      >
        <Stack gap="sm">
          <SetupSays outcome={outcome} onReload={onReload} />
          {refused > 0 && !ownSaidByBoxes(own) && (
            <FormMessage reveal={refused} kind="error">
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
  const part = useSettingPart({ readKey, read, onSignedOut, onForbidden });
  const { doc } = part;

  function send(setup: SaveListSetupRequest['setup'], version: string) {
    return part.run(() => save(setup, version));
  }

  return (
    <Loaded status={part.status} onRetry={part.retry}>
      {doc && (
        <FieldsForm
          key={doc.version}
          tick={tick}
          setup={doc.setup}
          saving={part.busy}
          outcome={part.outcome}
          onSave={(setup) => send(setup, doc.version)}
          onReload={part.reload}
        />
      )}
    </Loaded>
  );
}
