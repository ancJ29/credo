import { type ConfigDoc, PHOTO_YEARS, type PhotoYears, photoYearsOf } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import type { TFunction } from 'i18next';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoicePills } from '../components/atoms/ChoicePills';
import { FormMessage } from '../components/molecules/FormMessage';
import { SettingsSection } from '../components/molecules/SettingsSection';
import type { RecordOutcome } from '../components/organisms/SaveMessage';
import { TYPE } from '../design-system/tokens';
import { Loaded } from '../frame/Loaded';
import { saveSetting } from '../saveSetting';
import { useSavePart } from './OneSaveBar';
import { SetupSays, useSettingPart } from './settingPart';
import type { SettingsCalls } from './SavedSettings';

/** A time photos are kept, in words. */
export const yearsSaid = (t: TFunction, years: PhotoYears) =>
  t(years === 1 ? 'photoYears.yearsOne' : 'photoYears.years', { count: years });

/** The choice of keeping them for ever, which the settings say by holding nothing. */
const EVER = 'ever';

type FormProps = {
  saved: PhotoYears | undefined;
  saving: boolean;
  outcome: RecordOutcome;
  onSave: (years: PhotoYears | undefined) => Promise<void>;
  onReload: () => void;
};

/** The one choice of how long the photos are kept. A shorter time than the saved one says what it will delete. */
function YearsForm({ saved, saving, outcome, onSave, onReload }: FormProps) {
  const { t } = useTranslation();
  const [years, setYears] = useState(saved);
  const what = useId();
  const submit = useSavePart({
    changed: years !== saved,
    busy: saving,
    save: () => onSave(years),
    undo: () => setYears(saved),
  });
  const shorter = years !== undefined && (saved === undefined || years < saved);

  return (
    <form onSubmit={submit} noValidate>
      <SettingsSection
        title={t('photoYears.title')}
        split
        fold={{ line: saved ? yearsSaid(t, saved) : undefined, opens: outcome !== null }}
      >
        <Stack gap="sm">
          <SetupSays outcome={outcome} onReload={onReload} />
          <Text id={what} {...TYPE.body}>
            {t('photoYears.what')}
          </Text>
          <ChoicePills
            mode="one"
            labelledBy={what}
            pills={[
              { value: EVER, label: t('photoYears.ever') },
              ...PHOTO_YEARS.map((one) => ({ value: String(one), label: yearsSaid(t, one) })),
            ]}
            isOn={(value) => value === String(years ?? EVER)}
            onPress={(value) => setYears(PHOTO_YEARS.find((one) => String(one) === value))}
          />
          {shorter && (
            <FormMessage kind="warning">
              {t('photoYears.warn', { time: yearsSaid(t, years) })}
            </FormMessage>
          )}
        </Stack>
      </SettingsSection>
    </form>
  );
}

/** How long the delivery and order photos are kept, a section of Settings > Delivery notes saved with the company's
 * settings (`saveSetting`): the root's own, and the console's over a client's. */
export function PhotoYearsSettings({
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

  function send(doc: ConfigDoc, years: PhotoYears | undefined) {
    return part.run(() =>
      saveSetting({ read, save }, 'photoYears', doc.config.photoYears, years),
    );
  }

  return (
    <Loaded status={part.status} onRetry={part.retry}>
      {doc && (
        <YearsForm
          key={doc.version}
          saved={photoYearsOf(doc.config)}
          saving={part.busy}
          outcome={part.outcome}
          onSave={(years) => send(doc, years)}
          onReload={part.reload}
        />
      )}
    </Loaded>
  );
}
