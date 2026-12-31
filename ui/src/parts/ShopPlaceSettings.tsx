import { ADDRESS_MAX, type ConfigDoc, pointOf, sameValue, type ShopPlace } from '@credo/shared';
import { Stack, Textarea } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Caption } from '../components/atoms/Caption';
import { SettingsSection } from '../components/molecules/SettingsSection';
import type { RecordOutcome } from '../components/organisms/SaveMessage';
import { Loaded } from '../frame/Loaded';
import { oneLineBox } from '../oneLineBox';
import type { Maps } from '../page';
import { pinAlone, type PinOn } from '../pin';
import { saveSetting } from '../saveSetting';
import { useSavePart } from './OneSaveBar';
import { SetupSays, useSettingPart } from './settingPart';
import { PinPlace } from './PinPlace';
import type { SettingsCalls } from './SavedSettings';

type FormProps = {
  maps: Maps;
  words: PinOn['words'];
  /** The company's saved place, none where it saved none. */
  saved: ShopPlace | undefined;
  saving: boolean;
  outcome: RecordOutcome;
  onSave: (place: ShopPlace | undefined) => Promise<void>;
  onReload: () => void;
};

/** The shop's address and its pin. No address and no pin takes the setting off; either without the other holds the save. */
function ShopPlaceForm({ maps, words, saved, saving, outcome, onSave, onReload }: FormProps) {
  const { t } = useTranslation();
  const [address, setAddress] = useState(saved?.address ?? '');
  const [pin, setPin] = useState(saved);
  const [refused, setRefused] = useState(false);
  const text = address.trim();
  const point = pin && pointOf(pin);
  const unpinned = text !== '' && !point;
  const alone = pinAlone(text, pin);
  const changed = text !== (saved?.address ?? '') || !sameValue(point, saved && pointOf(saved));
  const submit = useSavePart({
    changed,
    busy: saving,
    save: () => {
      setRefused(unpinned || alone);
      if (unpinned || alone) return undefined;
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
          <SetupSays outcome={outcome} onReload={onReload} />
          <Caption>{t('shop.hint')}</Caption>
          <Textarea
            label={t('shop.box')}
            maxLength={ADDRESS_MAX}
            autoComplete="off"
            error={
              !refused
                ? undefined
                : unpinned
                  ? t('shop.needsPin')
                  : alone
                    ? t('pin.needsAddress')
                    : undefined
            }
            {...oneLineBox(address, setAddress)}
          />
          {/* with no shop's point to open around: this is where it is set */}
          <PinPlace
            on={{ maps, words }}
            address={address}
            pin={pin}
            onPin={setPin}
            onAddress={setAddress}
            saved={saved}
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
  words,
  readKey,
  read,
  save,
  onSaved,
  onSignedOut,
  onForbidden,
}: {
  maps: Maps;
  /** The lookup of a point's words; none, its numbers stand as the address. */
  words?: PinOn['words'];
  readKey: readonly string[];
  read: () => Promise<ConfigDoc>;
  save: SettingsCalls['save'];
  /** Has the open app read the settings again, so its lists are put in order at once. */
  onSaved?: (() => Promise<void>) | undefined;
  onSignedOut: () => void;
  onForbidden?: () => void;
}) {
  const part = useSettingPart({ readKey, read, onSaved, onSignedOut, onForbidden });
  const { doc } = part;

  function send(doc: ConfigDoc, place: ShopPlace | undefined) {
    return part.run(() => saveSetting({ read, save }, 'shopPlace', doc.config.shopPlace, place));
  }

  return (
    <Loaded status={part.status} onRetry={part.retry}>
      {doc && (
        <ShopPlaceForm
          key={doc.version}
          maps={maps}
          words={words}
          saved={doc.config.shopPlace}
          saving={part.busy}
          outcome={part.outcome}
          onSave={(place) => send(doc, place)}
          onReload={part.reload}
        />
      )}
    </Loaded>
  );
}
