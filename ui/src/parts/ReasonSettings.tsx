import {
  type ConfigDoc,
  MAX_REASON,
  MAX_REASONS,
  reasonKey,
  type TenantConfig,
} from '@credo/shared';
import { Group, Stack, TextInput } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { IconAction } from '../components/atoms/IconAction';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { type RecordOutcome, SaveMessage } from '../components/organisms/SaveMessage';
import { useSavePart } from './OneSaveBar';
import { ICON_SIZES } from '../design-system/tokens';
import { Loaded } from '../frame/Loaded';
import { useLoad } from '../page';
import { useSave } from '../useSave';
import { deliveryReasons, orderReasons } from './OrderParts';
import type { SettingsCalls } from './SavedSettings';
import { saveSetting } from '../saveSetting';

/** The reasons as typed, those of an empty box left out. */
const listOf = (rows: readonly { text: string }[]) =>
  rows.map(({ text }) => text.trim()).filter((text) => text !== '');

/** Which list a section holds, by its setting: of a delivery that could not be made, or of an order's cancel. */
type Kind = 'failReasons' | 'cancelReasons';
const OFFERED = { failReasons: deliveryReasons, cancelReasons: orderReasons } as const;

type FormProps = {
  kind: Kind;
  /** The company's list, none where it saved none: the form then opens on the standard reasons. */
  saved: TenantConfig[Kind];
  saving: boolean;
  outcome: RecordOutcome;
  onSave: (reasons: string[]) => Promise<void>;
  onReload: () => void;
};

/** A list of reasons, a box each: the root's own section, and the console's over a client's. */
function ReasonsForm({ kind, saved, saving, outcome, onSave, onReload }: FormProps) {
  const { t } = useTranslation();
  const [first] = useState(() => OFFERED[kind](t, saved).map((text, key) => ({ key, text })));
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

  /** Set once a list that says a reason twice was pressed: nothing is sent, and the section opens on the box. */
  const [refused, setRefused] = useState(false);
  const submit = useSavePart({
    changed,
    busy: saving,
    save: () => {
      setRefused(again.size > 0);
      return again.size === 0 ? onSave(list) : undefined;
    },
    undo: () => {
      setRows(first);
      setRefused(false);
    },
  });

  return (
    <form onSubmit={submit} noValidate>
      <SettingsSection
        title={t(`reasons.${kind}`)}
        split
        // A save draws the form anew (its version): what it came to is inside, so the fold opens on it.
        fold={{
          line: list.join(', ') || t('orders.reasonOther'),
          opens: outcome !== null || refused,
        }}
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
                aria-label={t('reasons.box', { n: at + 1 })}
                value={row.text}
                maxLength={MAX_REASON}
                error={again.has(row.key) ? t('reasons.twice') : undefined}
                onChange={(event) => {
                  const text = event.currentTarget.value;
                  setRows(rows.map((one) => (one.key === row.key ? { ...one, text } : one)));
                }}
              />
              <IconAction
                label={t('reasons.remove', { n: at + 1 })}
                icon={<IconTrash size={ICON_SIZES.button} aria-hidden />}
                onClick={() => setRows(rows.filter((one) => one.key !== row.key))}
              />
            </Group>
          ))}
          {rows.length < MAX_REASONS && (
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
                {t('reasons.add')}
              </ActionButton>
            </div>
          )}
        </Stack>
      </SettingsSection>
    </form>
  );
}

/** One of the company's lists of reasons, a section of Settings > Orders or > Delivery notes saved over the settings' version: the root's own, and the console's over a client's. */
export function ReasonSettings({
  kind,
  readKey,
  read,
  save,
  onSaved,
  onSignedOut,
  onForbidden,
}: {
  kind: Kind;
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

  async function send(doc: ConfigDoc, reasons: string[]) {
    setSaved(false);
    const result = await write.run(() =>
      saveSetting({ read, save }, kind, doc.config[kind], reasons),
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
        <ReasonsForm
          key={doc.version}
          kind={kind}
          saved={doc.config[kind]}
          saving={write.busy}
          outcome={outcome}
          onSave={(reasons) => send(doc, reasons)}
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
