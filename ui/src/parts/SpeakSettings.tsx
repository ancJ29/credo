import { type ConfigDoc, speaksToType } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Caption } from '../components/atoms/Caption';
import { TickList } from '../components/atoms/TickList';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { type RecordOutcome, SaveMessage } from '../components/organisms/SaveMessage';
import { Loaded } from '../frame/Loaded';
import { useLoad } from '../page';
import { saveSetting } from '../saveSetting';
import { useSave } from '../useSave';
import { useSavePart } from './OneSaveBar';
import type { SettingsCalls } from './SavedSettings';

type FormProps = {
  saved: boolean;
  saving: boolean;
  outcome: RecordOutcome;
  onSave: (on: boolean) => Promise<void>;
  onReload: () => void;
};

/** The one tick of whether words may be said in place of typed, with what the company must know before it ticks. */
function SpeakForm({ saved, saving, outcome, onSave, onReload }: FormProps) {
  const { t } = useTranslation();
  const [on, setOn] = useState(saved);
  const submit = useSavePart({
    changed: on !== saved,
    busy: saving,
    save: () => onSave(on),
    undo: () => setOn(saved),
  });

  return (
    <form onSubmit={submit} noValidate>
      <SettingsSection
        title={t('speakSetting.title')}
        split
        fold={{ line: saved ? t('speakSetting.tick') : undefined, opens: outcome !== null }}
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
          <Caption>{t('speakSetting.hint')}</Caption>
          <TickList
            items={[{ key: 'speakToType', label: t('speakSetting.tick'), ticked: on }]}
            onChange={(_key, ticked) => setOn(ticked)}
          />
        </Stack>
      </SettingsSection>
    </form>
  );
}

/** Speaking in place of typing, a section of Settings > Delivery notes saved with the company's settings (`saveSetting`): the root's own, and the console's over a client's. */
export function SpeakSettings({
  readKey,
  read,
  save,
  onSaved,
  onSignedOut,
  onForbidden,
}: {
  readKey: readonly string[];
  read: () => Promise<ConfigDoc>;
  save: SettingsCalls['save'];
  /** Has the open app read the settings again, so its pages follow at once. */
  onSaved?: (() => Promise<void>) | undefined;
  onSignedOut: () => void;
  onForbidden?: () => void;
}) {
  const refusal = { onSignedOut, ...(onForbidden ? { onForbidden } : {}) };
  const loaded = useLoad(readKey, read, refusal, { fresh: true });
  const write = useSave<ConfigDoc>(refusal, { refusedOn400: true });
  const [saved, setSaved] = useState(false);
  const doc = loaded.data;
  const outcome: RecordOutcome = write.outcome?.kind ?? (saved ? 'saved' : null);

  async function send(doc: ConfigDoc, on: boolean) {
    setSaved(false);
    const result = await write.run(() =>
      saveSetting({ read, save }, 'speakToType', doc.config.speakToType, on),
    );
    if (result) {
      loaded.put(result.doc);
      setSaved(true);
      await onSaved?.();
    }
  }

  return (
    <Loaded status={doc ? 'ready' : loaded.status} onRetry={loaded.reload}>
      {doc && (
        <SpeakForm
          key={doc.version}
          saved={speaksToType(doc.config)}
          saving={write.busy}
          outcome={outcome}
          onSave={(on) => send(doc, on)}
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
