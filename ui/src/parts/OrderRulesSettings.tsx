import {
  type ConfigDoc,
  keepsUsualPlaces,
  owesLate,
  repacksOnCorrect,
  type TenantConfig,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TickList } from '../components/atoms/TickList';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { type RecordOutcome, SaveMessage } from '../components/organisms/SaveMessage';
import { Loaded } from '../frame/Loaded';
import { useLoad } from '../page';
import { saveSetting } from '../saveSetting';
import { useSave } from '../useSave';
import { useSavePart } from './OneSaveBar';
import type { SettingsCalls } from './SavedSettings';

const RULES = ['owedLate', 'repackOnCorrect', 'usualPlaces'] as const;
type Rule = (typeof RULES)[number];
type Ticks = Record<Rule, boolean>;

const ticksOf = (config: TenantConfig): Ticks => ({
  owedLate: owesLate(config),
  repackOnCorrect: repacksOnCorrect(config),
  usualPlaces: keepsUsualPlaces(config),
});

type FormProps = {
  saved: Ticks;
  saving: boolean;
  outcome: RecordOutcome;
  onSave: (ticks: Ticks) => Promise<void>;
  onReload: () => void;
};

/** The ticks of the company's rules of an order. */
function RulesForm({ saved, saving, outcome, onSave, onReload }: FormProps) {
  const { t } = useTranslation();
  const [ticks, setTicks] = useState(saved);
  const submit = useSavePart({
    changed: RULES.some((rule) => ticks[rule] !== saved[rule]),
    busy: saving,
    save: () => onSave(ticks),
    undo: () => setTicks(saved),
  });
  const ticked = RULES.filter((rule) => saved[rule]).map((rule) => t(`orderRules.${rule}`));

  return (
    <form onSubmit={submit} noValidate>
      <SettingsSection
        title={t('orderRules.title')}
        split
        fold={{ line: ticked.join(' · ') || undefined, opens: outcome !== null }}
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
          <TickList
            items={RULES.map((rule) => ({
              key: rule,
              label: t(`orderRules.${rule}`),
              ticked: ticks[rule],
            }))}
            onChange={(key, on) => setTicks((was) => ({ ...was, [key]: on }))}
          />
        </Stack>
      </SettingsSection>
    </form>
  );
}

/** The company's rules of an order, a section of Settings > Orders saved with the company's settings (`saveSetting`, one changed tick after another): the root's own, and the console's over a client's. */
export function OrderRulesSettings({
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

  async function send(ticks: Ticks) {
    if (!doc) return;
    setSaved(false);
    const was = ticksOf(doc.config);
    const result = await write.run(async () => {
      let done: Awaited<ReturnType<typeof saveSetting>> | undefined;
      for (const rule of RULES.filter((each) => ticks[each] !== was[each])) {
        done = await saveSetting({ read, save }, rule, doc.config[rule], ticks[rule]);
        if (done.kind !== 'saved') break;
      }
      // the bar saves a section only while it holds a change
      return done!;
    });
    if (result) {
      loaded.put(result.doc);
      setSaved(true);
      await onSaved?.();
    }
  }

  return (
    <Loaded status={doc ? 'ready' : loaded.status} onRetry={loaded.reload}>
      {doc && (
        <RulesForm
          key={doc.version}
          saved={ticksOf(doc.config)}
          saving={write.busy}
          outcome={outcome}
          onSave={send}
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
