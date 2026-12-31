import {
  type ConfigDoc,
  type CustomerTracking,
  type DeliverySlip,
  phoneIsValid,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { Caption } from '../components/atoms/Caption';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { TickList } from '../components/atoms/TickList';
import { SettingsSection } from '../components/molecules/SettingsSection';
import type { RecordOutcome } from '../components/organisms/SaveMessage';
import { Loaded } from '../frame/Loaded';
import { saveSetting } from '../saveSetting';
import { useSavePart } from './OneSaveBar';
import { SetupSays, useSettingPart } from './settingPart';
import type { SettingsCalls } from './SavedSettings';

/** A setting that is a tick and, once ticked, a phone. */
type PhoneTick = DeliverySlip & CustomerTracking;

type Words = {
  /** The section's title. */
  title: string;
  tick: string;
  phone: string;
  /** Under the phone's box, only where one is a must. */
  hint?: string;
};

type FormProps = {
  words: Words;
  saved: PhoneTick | undefined;
  saving: boolean;
  outcome: RecordOutcome;
  onSave: (setting: PhoneTick) => Promise<void>;
  onReload: () => void;
};

/** The tick and, once ticked, the phone. A tick taken off keeps the phone. */
function PhoneTickForm({ words, saved, saving, outcome, onSave, onReload }: FormProps) {
  const [on, setOn] = useState(saved?.on === true);
  const [phone, setPhone] = useState(saved?.phone ?? '');
  const [refused, setRefused] = useState(false);
  const wrong = phone !== '' && !phoneIsValid(phone);
  const submit = useSavePart({
    changed: on !== (saved?.on === true) || (on && phone !== (saved?.phone ?? '')),
    busy: saving,
    save: () => {
      setRefused(on && wrong);
      if (on && wrong) return undefined;
      // a box hidden by the tick taken off keeps what was saved
      const kept = on ? phone : (saved?.phone ?? '');
      return onSave({ on, ...(kept ? { phone: kept } : {}) });
    },
    undo: () => {
      setOn(saved?.on === true);
      setPhone(saved?.phone ?? '');
      setRefused(false);
    },
  });

  return (
    <form onSubmit={submit} noValidate>
      <SettingsSection
        title={words.title}
        split
        fold={{ line: saved?.on ? words.tick : undefined, opens: outcome !== null || refused }}
      >
        <Stack gap="sm">
          <SetupSays outcome={outcome} onReload={onReload} />
          <TickList
            items={[{ key: 'on', label: words.tick, ticked: on }]}
            onChange={(_key, ticked) => setOn(ticked)}
          />
          {on && (
            <>
              <PhoneInput
                label={words.phone}
                value={phone}
                onChange={setPhone}
                showError={refused}
              />
              {words.hint && <Caption>{words.hint}</Caption>}
            </>
          )}
        </Stack>
      </SettingsSection>
    </form>
  );
}

/** A section saved with the company's settings (`saveSetting`): the root's own, and the console's over a client's. */
export type PhoneTickProps = {
  readKey: readonly string[];
  read: () => Promise<ConfigDoc>;
  save: SettingsCalls['save'];
  /** Has the open app read the settings again, so its pages follow at once. */
  onSaved?: (() => Promise<void>) | undefined;
  onSignedOut: () => void;
  onForbidden?: () => void;
};

/** The section of one such setting of the company's, `field`, in its `words`. */
export function PhoneTickSettings({
  field,
  words,
  readKey,
  read,
  save,
  onSaved,
  onSignedOut,
  onForbidden,
}: PhoneTickProps & { field: 'deliverySlip' | 'customerTracking'; words: Words }) {
  const part = useSettingPart({ readKey, read, onSaved, onSignedOut, onForbidden });
  const { doc } = part;

  function send({ config }: ConfigDoc, setting: PhoneTick) {
    return part.run(() => saveSetting({ read, save }, field, config[field], setting));
  }

  return (
    <Loaded status={part.status} onRetry={part.retry}>
      {doc && (
        <PhoneTickForm
          key={doc.version}
          words={words}
          saved={doc.config[field]}
          saving={part.busy}
          outcome={part.outcome}
          onSave={(setting) => send(doc, setting)}
          onReload={part.reload}
        />
      )}
    </Loaded>
  );
}
