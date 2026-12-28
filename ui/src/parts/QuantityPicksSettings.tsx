import { type ConfigDoc, quantityPicksOf, quantityPicksSchema } from '@credo/shared';
import { Stack, TextInput } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Caption } from '../components/atoms/Caption';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { type RecordOutcome, SaveMessage } from '../components/organisms/SaveMessage';
import { WIDTHS } from '../design-system/tokens';
import { Loaded } from '../frame/Loaded';
import { plainNumberOf, quantityOf } from '../number';
import { useLoad } from '../page';
import { saveSetting } from '../saveSetting';
import { useSave } from '../useSave';
import { useSavePart } from './OneSaveBar';
import type { SettingsCalls } from './SavedSettings';

/** The numbers as typed, separated by commas; a piece that is no number stands as `NaN`, which no save takes. */
const picksTyped = (text: string, language: string) =>
  text
    .split(/[,;]/)
    .map((piece) => piece.trim())
    .filter((piece) => piece !== '')
    .map((piece) => {
      const read = quantityOf(piece, language);
      return read.kind === 'quantity' ? read.value : Number.NaN;
    });

type FormProps = {
  saved: number[];
  saving: boolean;
  outcome: RecordOutcome;
  onSave: (picks: number[]) => Promise<void>;
  onReload: () => void;
};

/** The one box of the company's ready numbers. */
function PicksForm({ saved, saving, outcome, onSave, onReload }: FormProps) {
  const { t, i18n } = useTranslation();
  const written = saved.map((pick) => plainNumberOf(pick, i18n.language)).join(', ');
  const [text, setText] = useState(written);
  /** Set once a text that is no list was pressed: nothing is sent, and the section opens on the box. */
  const [refused, setRefused] = useState(false);
  const submit = useSavePart({
    changed: text.trim() !== written,
    busy: saving,
    save: () => {
      const picks = quantityPicksSchema.safeParse(picksTyped(text, i18n.language));
      setRefused(!picks.success);
      return picks.success ? onSave(picks.data) : undefined;
    },
    undo: () => {
      setText(written);
      setRefused(false);
    },
  });

  return (
    <form onSubmit={submit} noValidate>
      <SettingsSection
        title={t('quantityPicks.title')}
        split
        fold={{ line: written || undefined, opens: outcome !== null || refused }}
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
          <Caption>{t('quantityPicks.hint')}</Caption>
          <TextInput
            aria-label={t('quantityPicks.title')}
            autoComplete="off"
            maw={WIDTHS.field}
            value={text}
            error={refused ? t('quantityPicks.bad') : undefined}
            onChange={(event) => {
              setText(event.currentTarget.value);
              setRefused(false);
            }}
          />
        </Stack>
      </SettingsSection>
    </form>
  );
}

/** The ready numbers of a quantity, a section of Settings > Orders saved with the company's settings (`saveSetting`): the root's own, and the console's over a client's. */
export function QuantityPicksSettings({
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
  // Not kept once left: another section's save moves the settings' version.
  const loaded = useLoad(readKey, read, refusal, { fresh: true });
  const write = useSave<ConfigDoc>(refusal, { refusedOn400: true });
  const [saved, setSaved] = useState(false);
  const doc = loaded.data;
  const outcome: RecordOutcome = write.outcome?.kind ?? (saved ? 'saved' : null);

  async function send(doc: ConfigDoc, picks: number[]) {
    setSaved(false);
    const result = await write.run(() =>
      saveSetting({ read, save }, 'quantityPicks', doc.config.quantityPicks, picks),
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
        <PicksForm
          key={doc.version}
          saved={quantityPicksOf(doc.config)}
          saving={write.busy}
          outcome={outcome}
          onSave={(picks) => send(doc, picks)}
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
