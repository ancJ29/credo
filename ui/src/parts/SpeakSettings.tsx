import { type ConfigDoc, speaksToType } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Caption } from '../components/atoms/Caption';
import { TickList } from '../components/atoms/TickList';
import { SettingsSection } from '../components/molecules/SettingsSection';
import type { RecordOutcome } from '../components/organisms/SaveMessage';
import { Loaded } from '../frame/Loaded';
import { saveSetting } from '../saveSetting';
import { useSavePart } from './OneSaveBar';
import { SetupSays, useSettingPart } from './settingPart';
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
          <SetupSays outcome={outcome} onReload={onReload} />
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
  const part = useSettingPart({ readKey, read, onSaved, onSignedOut, onForbidden });
  const { doc } = part;

  function send(doc: ConfigDoc, on: boolean) {
    return part.run(() => saveSetting({ read, save }, 'speakToType', doc.config.speakToType, on));
  }

  return (
    <Loaded status={part.status} onRetry={part.retry}>
      {doc && (
        <SpeakForm
          key={doc.version}
          saved={speaksToType(doc.config)}
          saving={part.busy}
          outcome={part.outcome}
          onSave={(on) => send(doc, on)}
          onReload={part.reload}
        />
      )}
    </Loaded>
  );
}
