import { type ConfigDoc, type DeliverySlip, phoneIsValid } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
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

type FormProps = {
  saved: DeliverySlip | undefined;
  saving: boolean;
  outcome: RecordOutcome;
  onSave: (slip: DeliverySlip) => Promise<void>;
  onReload: () => void;
};

/** The tick of whether slips are printed and, once ticked, the shop's phone on them. A tick taken off keeps the phone. */
function SlipForm({ saved, saving, outcome, onSave, onReload }: FormProps) {
  const { t } = useTranslation();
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
        title={t('slip.setting')}
        split
        fold={{ line: saved?.on ? t('slip.tick') : undefined, opens: outcome !== null || refused }}
      >
        <Stack gap="sm">
          <SetupSays outcome={outcome} onReload={onReload} />
          <TickList
            items={[{ key: 'on', label: t('slip.tick'), ticked: on }]}
            onChange={(_key, ticked) => setOn(ticked)}
          />
          {on && (
            <>
              <PhoneInput
                label={t('slip.phone')}
                value={phone}
                onChange={setPhone}
                showError={refused}
              />
              <Caption>{t('slip.hint')}</Caption>
            </>
          )}
        </Stack>
      </SettingsSection>
    </form>
  );
}

/** The paper slip, a section of Settings > Delivery notes saved with the company's settings (`saveSetting`): the root's own, and the console's over a client's. */
export function SlipSettings({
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

  function send({ config }: ConfigDoc, slip: DeliverySlip) {
    return part.run(() => saveSetting({ read, save }, 'deliverySlip', config.deliverySlip, slip));
  }

  return (
    <Loaded status={part.status} onRetry={part.retry}>
      {doc && (
        <SlipForm
          key={doc.version}
          saved={doc.config.deliverySlip}
          saving={part.busy}
          outcome={part.outcome}
          onSave={(slip) => send(doc, slip)}
          onReload={part.reload}
        />
      )}
    </Loaded>
  );
}
