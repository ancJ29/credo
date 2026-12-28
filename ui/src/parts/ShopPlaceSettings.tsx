import {
  ADDRESS_MAX,
  type ConfigDoc,
  pinnedAt,
  pointOf,
  sameValue,
  type ShopPlace,
} from '@credo/shared';
import { Stack, TextInput } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Caption } from '../components/atoms/Caption';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { type RecordOutcome, SaveMessage } from '../components/organisms/SaveMessage';
import { Loaded } from '../frame/Loaded';
import { type Maps, useLoad } from '../page';
import { saveSetting } from '../saveSetting';
import { useSave } from '../useSave';
import { useSavePart } from './OneSaveBar';
import { PinPlace } from './PinPlace';
import type { SettingsCalls } from './SavedSettings';

type FormProps = {
  maps: Maps;
  /** The company's saved place, none where it saved none. */
  saved: ShopPlace | undefined;
  saving: boolean;
  outcome: RecordOutcome;
  onSave: (place: ShopPlace | undefined) => Promise<void>;
  onReload: () => void;
};

/** The shop's address and its pin. An emptied address takes the setting off; an address with no pin holds the save. */
function ShopPlaceForm({ maps, saved, saving, outcome, onSave, onReload }: FormProps) {
  const { t } = useTranslation();
  const [address, setAddress] = useState(saved?.address ?? '');
  const [pin, setPin] = useState(saved);
  const [refused, setRefused] = useState(false);
  const text = address.trim();
  const point = pinnedAt(pin, text);
  const unpinned = text !== '' && !point;
  const changed = text !== (saved?.address ?? '') || !sameValue(point, saved && pointOf(saved));
  const submit = useSavePart({
    changed,
    busy: saving,
    save: () => {
      setRefused(unpinned);
      if (unpinned) return undefined;
      return onSave(point && { address: text, ...point });
    },
    undo: () => {
      setAddress(saved?.address ?? '');
      setPin(saved);
      setRefused(false);
    },
  });

  return (
    <form onSubmit={submit} noValidate>
      <SettingsSection
        title={t('shop.title')}
        split
        fold={{ line: saved?.address, opens: outcome !== null || refused }}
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
          <Caption>{t('shop.hint')}</Caption>
          <TextInput
            label={t('shop.box')}
            maxLength={ADDRESS_MAX}
            autoComplete="off"
            value={address}
            error={refused && unpinned ? t('shop.needsPin') : undefined}
            onChange={(event) => setAddress(event.currentTarget.value)}
          />
          {/* with no shop's point to open around: this is where it is set */}
          <PinPlace
            on={{ maps }}
            address={address}
            pin={pin}
            onPin={setPin}
            noMap={t('pin.noMapRetry')}
          />
        </Stack>
      </SettingsSection>
    </form>
  );
}

/** Where a driver's round starts, a section of Settings > Delivery notes saved with the company's settings (`saveSetting`): the root's own, and the console's over a client's. */
export function ShopPlaceSettings({
  maps,
  readKey,
  read,
  save,
  onSaved,
  onSignedOut,
  onForbidden,
}: {
  maps: Maps;
  readKey: readonly string[];
  read: () => Promise<ConfigDoc>;
  save: SettingsCalls['save'];
  /** Has the open app read the settings again, so its lists are put in order at once. */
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

  async function send(doc: ConfigDoc, place: ShopPlace | undefined) {
    setSaved(false);
    const result = await write.run(() =>
      saveSetting({ read, save }, 'shopPlace', doc.config.shopPlace, place),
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
        <ShopPlaceForm
          key={doc.version}
          maps={maps}
          saved={doc.config.shopPlace}
          saving={write.busy}
          outcome={outcome}
          onSave={(place) => send(doc, place)}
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
