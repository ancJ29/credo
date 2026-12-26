import {
  type ConfigDoc,
  MAX_FAIL_REASON,
  MAX_FAIL_REASONS,
  reasonKey,
  type TenantConfig,
} from '@credo/shared';
import { Group, Stack, TextInput } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { IconAction } from '../components/atoms/IconAction';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { type RecordOutcome, SaveMessage } from '../components/organisms/SaveMessage';
import { ICON_SIZES } from '../design-system/tokens';
import { Loaded } from '../frame/Loaded';
import { useLoad } from '../page';
import { useSave } from '../useSave';
import { deliveryReasons } from './OrderParts';
import type { SettingsCalls } from './SavedSettings';

/** The reasons as typed, those of an empty box left out. */
const listOf = (rows: readonly { text: string }[]) =>
  rows.map(({ text }) => text.trim()).filter((text) => text !== '');

type FormProps = {
  /** The company's list, none where it saved none: the form then opens on the standard reasons. */
  saved: TenantConfig['failReasons'];
  saving: boolean;
  outcome: RecordOutcome;
  onSave: (reasons: string[]) => void;
  onReload: () => void;
};

/** The reasons a delivery could not be made, a box each: the root's own section, and the console's over a client's. */
function FailReasonsForm({ saved, saving, outcome, onSave, onReload }: FormProps) {
  const { t } = useTranslation();
  const [first] = useState(() => deliveryReasons(t, saved).map((text, key) => ({ key, text })));
  const [rows, setRows] = useState(first);
  const list = listOf(rows);
  const changed = JSON.stringify(list) !== JSON.stringify(listOf(first));
  /** The boxes that say again what a box above says. */
  const again = new Set(
    rows
      .filter(
        ({ text }, at) =>
          text.trim() !== '' &&
          rows.slice(0, at).some((above) => reasonKey(above.text) === reasonKey(text)),
      )
      .map(({ key }) => key),
  );

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (again.size === 0) onSave(list);
  };

  return (
    <form onSubmit={submit} noValidate>
      <SettingsSection
        title={t('failReasons.title')}
        split
        // A save draws the form anew (its version): what it came to is inside, so the fold opens on it.
        fold={{ line: list.join(', ') || t('orders.reasonOther'), opens: outcome !== null }}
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
          {rows.map((row, at) => (
            <Group key={row.key} gap="xs" wrap="nowrap" align="flex-start">
              <TextInput
                flex={1}
                aria-label={t('failReasons.box', { n: at + 1 })}
                value={row.text}
                maxLength={MAX_FAIL_REASON}
                error={again.has(row.key) ? t('failReasons.twice') : undefined}
                onChange={(event) => {
                  const text = event.currentTarget.value;
                  setRows(rows.map((one) => (one.key === row.key ? { ...one, text } : one)));
                }}
              />
              <IconAction
                label={t('failReasons.remove', { n: at + 1 })}
                icon={<IconTrash size={ICON_SIZES.button} aria-hidden />}
                onClick={() => setRows(rows.filter((one) => one.key !== row.key))}
              />
            </Group>
          ))}
          {rows.length < MAX_FAIL_REASONS && (
            <div>
              <ActionButton
                meaning="other"
                onClick={() =>
                  setRows([
                    ...rows,
                    { key: Math.max(-1, ...rows.map(({ key }) => key)) + 1, text: '' },
                  ])
                }
              >
                {t('failReasons.add')}
              </ActionButton>
            </div>
          )}
          {changed && (
            <div>
              <ActionButton meaning="main" submit busy={saving}>
                {t('failReasons.save')}
              </ActionButton>
            </div>
          )}
        </Stack>
      </SettingsSection>
    </form>
  );
}

/** The company's reasons a delivery could not be made, a section of Settings > Delivery notes saved over the settings' version: the root's own, and the console's over a client's. */
export function FailReasons({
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
  /** Has the open app read the settings again, so its pages offer the saved list. */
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

  async function send(failReasons: string[]) {
    if (!doc) return;
    setSaved(false);
    const result = await write.run(() => save({ ...doc.config, failReasons }, doc.version));
    if (result) {
      loaded.put(result.doc);
      setSaved(true);
      await onSaved?.();
    }
  }

  return (
    <Loaded status={doc ? 'ready' : loaded.status} onRetry={loaded.reload}>
      {doc && (
        <FailReasonsForm
          key={doc.version}
          saved={doc.config.failReasons}
          saving={write.busy}
          outcome={outcome}
          onSave={(reasons) => void send(reasons)}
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
