import {
  changesDriver,
  marksChanged,
  offersOrderAgain,
  type ConfigDoc,
  deliversTomorrow,
  keepsMemos,
  keepsUsualPlaces,
  ordersByMessage,
  speaksMessage,
  owesLate,
  placesFromPhoto,
  repacksOnCorrect,
  saysGoods,
  stockOn,
  type TenantConfig,
  walksInUnnamed,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { TickList } from '../components/atoms/TickList';
import { SettingsSection } from '../components/molecules/SettingsSection';
import type { RecordOutcome } from '../components/organisms/SaveMessage';
import { Loaded } from '../frame/Loaded';
import { saveSettings } from '../saveSetting';
import { useSavePart } from './OneSaveBar';
import { SetupSays, useSettingPart } from './settingPart';
import type { SettingsCalls } from './SavedSettings';

/** Each rule a section of ticks may hold, read from the company's settings. */
const READ = {
  owedLate: owesLate,
  repackOnCorrect: repacksOnCorrect,
  usualPlaces: keepsUsualPlaces,
  orderMemos: keepsMemos,
  deliverTomorrow: deliversTomorrow,
  orderAgain: offersOrderAgain,
  walkInNoName: walksInUnnamed,
  orderByMessage: ordersByMessage,
  speakMessage: speaksMessage,
  rowGoods: saysGoods,
  changeDriver: changesDriver,
  changedMark: marksChanged,
  placeFromPhoto: placesFromPhoto,
} satisfies Record<string, (config: TenantConfig) => boolean>;
type Rule = keyof typeof READ;
type Ticks = Partial<Record<Rule, boolean>>;

/** One section of ticks: its title, and its rules each with its words, in the order drawn. A section that `needs`
 * something of the settings draws nothing without it. */
type Section = {
  title: ParseKeys;
  rules: readonly { key: Rule; label: ParseKeys }[];
  needs?: (config: TenantConfig) => boolean;
};

/** Settings > Orders' rules of an order. */
export const ORDER_RULES: Section = {
  title: 'orderRules.title',
  rules: [
    { key: 'owedLate', label: 'orderRules.owedLate' },
    { key: 'repackOnCorrect', label: 'orderRules.repackOnCorrect' },
    { key: 'usualPlaces', label: 'orderRules.usualPlaces' },
    { key: 'deliverTomorrow', label: 'orderRules.deliverTomorrow' },
    { key: 'orderAgain', label: 'orderRules.orderAgain' },
    { key: 'walkInNoName', label: 'orderRules.walkInNoName' },
    { key: 'orderByMessage', label: 'orderRules.orderByMessage' },
    { key: 'orderMemos', label: 'orderRules.orderMemos' },
    { key: 'rowGoods', label: 'orderRules.rowGoods' },
  ],
};

/** Settings > Orders' microphone on the box of what the customer sent, only where orders take a message. */
export const SPEAK_RULES: Section = {
  title: 'speakSetting.title',
  rules: [{ key: 'speakMessage', label: 'orderRules.speakMessage' }],
  needs: ordersByMessage,
};

/** Settings > Delivery notes' change of driver. */
export const DRIVER_RULES: Section = {
  title: 'driverChange.setting',
  rules: [{ key: 'changeDriver', label: 'driverChange.tick' }],
};

/** Settings > Delivery notes' mark of a changed note. */
export const CHANGED_RULES: Section = {
  title: 'changedMark.setting',
  rules: [{ key: 'changedMark', label: 'changedMark.tick' }],
};

/** Settings > Delivery notes' place from a delivery photo, only beside a shop's place. */
export const PLACE_RULES: Section = {
  title: 'photoPlace.setting',
  rules: [{ key: 'placeFromPhoto', label: 'photoPlace.tick' }],
  needs: (config) => config.shopPlace !== undefined,
};

const ticksOf = (config: TenantConfig, rules: Section['rules']): Ticks =>
  Object.fromEntries(rules.map(({ key }) => [key, READ[key](config)]));

/** The line under a rule's tick, by the company's settings, where a person would not know what the tick does not do. */
const UNDER: Partial<Record<Rule, (config: TenantConfig) => ParseKeys | undefined>> = {
  orderByMessage: (config) => (stockOn(config) ? 'orderRules.orderByMessageStock' : undefined),
  speakMessage: () => 'speakSetting.hint',
  orderAgain: () => 'orderRules.orderAgainHint',
};

type FormProps = Section & {
  config: TenantConfig;
  saved: Ticks;
  saving: boolean;
  outcome: RecordOutcome;
  onSave: (ticks: Ticks) => Promise<void>;
  onReload: () => void;
};

/** The ticks of one section of the company's rules. */
function RulesForm({ title, rules, config, saved, saving, outcome, onSave, onReload }: FormProps) {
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
          <SetupSays outcome={outcome} onReload={onReload} />
          <TickList
            items={rules.map(({ key, label }) => {
              const under = UNDER[key]?.(config);
              return {
                key,
                label: t(label),
                ticked: ticks[key]!,
                ...(under && { description: t(under) }),
              };
            })}
            onChange={(key, on) => setTicks((was) => ({ ...was, [key]: on }))}
          />
        </Stack>
      </SettingsSection>
    </form>
  );
}

/** A section of the company's rules, saved with the company's settings (`saveSettings`, the changed ticks in one write): the root's own, and the console's over a client's. */
export function OrderRulesSettings({
  title,
  rules,
  needs,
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
  const part = useSettingPart({ readKey, read, onSaved, onSignedOut, onForbidden });
  const { doc } = part;

  function send(doc: ConfigDoc, ticks: Ticks) {
    const was = ticksOf(doc.config, rules);
    const changes = rules
      .filter((each) => ticks[each.key] !== was[each.key])
      .map(({ key }) => ({ key, from: doc.config[key], value: ticks[key] }));
    return part.run(() => saveSettings({ read, save }, changes));
  }

  return (
    <Loaded status={part.status} onRetry={part.retry}>
      {doc && (needs?.(doc.config) ?? true) && (
        <RulesForm
          key={doc.version}
          title={title}
          rules={rules}
          config={doc.config}
          saved={ticksOf(doc.config, rules)}
          saving={part.busy}
          outcome={part.outcome}
          onSave={(ticks) => send(doc, ticks)}
          onReload={part.reload}
        />
      )}
    </Loaded>
  );
}
