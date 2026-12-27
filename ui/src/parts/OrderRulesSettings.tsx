import {
  changesDriver,
  type ConfigDoc,
  keepsUsualPlaces,
  owesLate,
  repacksOnCorrect,
  type TenantConfig,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import type { ParseKeys } from 'i18next';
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

/** Each rule a section of ticks may hold, read from the company's settings. */
const READ = {
  owedLate: owesLate,
  repackOnCorrect: repacksOnCorrect,
  usualPlaces: keepsUsualPlaces,
  changeDriver: changesDriver,
} satisfies Record<string, (config: TenantConfig) => boolean>;
type Rule = keyof typeof READ;
type Ticks = Partial<Record<Rule, boolean>>;

/** One section of ticks: its title, and its rules each with its words, in the order drawn. */
type Section = { title: ParseKeys; rules: readonly { key: Rule; label: ParseKeys }[] };

/** Settings > Orders' rules of an order. */
export const ORDER_RULES: Section = {
  title: 'orderRules.title',
  rules: [
    { key: 'owedLate', label: 'orderRules.owedLate' },
    { key: 'repackOnCorrect', label: 'orderRules.repackOnCorrect' },
    { key: 'usualPlaces', label: 'orderRules.usualPlaces' },
  ],
};

/** Settings > Delivery notes' change of driver. */
export const DRIVER_RULES: Section = {
  title: 'driverChange.setting',
  rules: [{ key: 'changeDriver', label: 'driverChange.tick' }],
};

const ticksOf = (config: TenantConfig, rules: Section['rules']): Ticks =>
  Object.fromEntries(rules.map(({ key }) => [key, READ[key](config)]));

type FormProps = Section & {
  saved: Ticks;
  saving: boolean;
  outcome: RecordOutcome;
  onSave: (ticks: Ticks) => Promise<void>;
  onReload: () => void;
};

/** The ticks of one section of the company's rules. */
function RulesForm({ title, rules, saved, saving, outcome, onSave, onReload }: FormProps) {
  const { t } = useTranslation();
  const [ticks, setTicks] = useState(saved);
  const submit = useSavePart({
    changed: rules.some(({ key }) => ticks[key] !== saved[key]),
    busy: saving,
    save: () => onSave(ticks),
    undo: () => setTicks(saved),
  });
  const ticked = rules.filter(({ key }) => saved[key]).map(({ label }) => t(label));

  return (
    <form onSubmit={submit} noValidate>
      <SettingsSection
        title={t(title)}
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
            items={rules.map(({ key, label }) => ({
              key,
              label: t(label),
              ticked: ticks[key]!,
            }))}
            onChange={(key, on) => setTicks((was) => ({ ...was, [key]: on }))}
          />
        </Stack>
      </SettingsSection>
    </form>
  );
}

/** A section of the company's rules, saved with the company's settings (`saveSetting`, one changed tick after another): the root's own, and the console's over a client's. */
export function OrderRulesSettings({
  title,
  rules,
  readKey,
  read,
  save,
  onSaved,
  onSignedOut,
  onForbidden,
}: Section & {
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
    const was = ticksOf(doc.config, rules);
    const result = await write.run(async () => {
      let done: Awaited<ReturnType<typeof saveSetting>> | undefined;
      for (const { key } of rules.filter((each) => ticks[each.key] !== was[each.key])) {
        done = await saveSetting({ read, save }, key, doc.config[key], ticks[key]);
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
          title={title}
          rules={rules}
          saved={ticksOf(doc.config, rules)}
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
