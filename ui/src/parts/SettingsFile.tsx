import {
  MAX_DESCRIPTION,
  MAX_REASON,
  MAX_REASONS,
  sameValue as sameInOrder,
  MAX_FORMATTED_NAME,
  MAX_QUANTITY_PICKS,
  SETTINGS_FILE_MAX_BYTES,
  settingsFileName,
  settingsFileOf,
  FILE_PARTS,
  pictureCopies,
  type PictureKind,
  type PictureRow,
  type PictureView,
  type ClientConfiguration,
  type CustomField,
  type FilePart,
  type FileUnit,
  type ListFieldPart,
  type Language,
  type PermissionLayer,
  type PermissionId,
  type SettingsFileProblem,
  type SettingsFileRead,
  type TenantConfig,
  statusWord,
  type FlowConfig,
  flowOfLine,
  phoneShown,
  SETTING_GROUP,
  SETTINGS,
} from '@credo/shared';
import { Box, FileInput, Group, Image, Stack, Text } from '@mantine/core';
import { IconDeviceDesktop } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { Placeholder } from '../components/atoms/Placeholder';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { CopyText } from '../components/molecules/CopyText';
import { DataTable } from '../components/molecules/DataTable';
import { type Status, StatusBadge } from '../components/atoms/StatusBadge';
import { FormMessage } from '../components/molecules/FormMessage';
import { NoteBlock } from '../components/molecules/NoteBlock';
import { paletteOfColour } from '../design-system/palettes';
import { flowIconNode, ICON_SIZES, SIZES, TYPE, WIDTHS } from '../design-system/tokens';
import { LANGUAGE_NAMES } from '../i18n';
import { saveAs } from '../saveAs';
import { KIND_WORDS } from './OwnFieldsEditor';
import { lineDiffersElsewhere, optionDiffs, stepDiffs, type StepSide } from './settingsFileDiff';
import { METHOD_WORDS, SWITCH_WORDS } from '../companyGroups';
import { SHOWN_WORDS } from '../companySections';
import { PERMISSION_LABEL } from '../permissionLabels';
import { FIELD_WORDS, sameValue } from '../settingsGroups';
import { yearsSaid } from './PhotoYearsSettings';
import classes from './settings.module.css';

/** What a chosen file came to: a file read (its company's code and the parts it holds), or the problems that refuse it, among them one of its own, a file over the bound that was never read. */
export type ChosenRead =
  | Extract<SettingsFileRead, { kind: 'read' }>
  | { kind: 'refused'; problems: (SettingsFileProblem | { kind: 'tooBig' })[] };

/** The word of what a value must be, for each setting, and the most it may hold where there is a most. */
const RULES = {
  name: { word: 'settings.file.empty' },
  colour: { word: 'settings.file.colour' },
  whiteHeader: { word: 'settings.file.switch' },
  whiteMenu: { word: 'settings.file.switch' },
  menuIcons: { word: 'settings.file.switch' },
  prices: { word: 'settings.file.switch' },
  stock: { word: 'settings.file.switch' },
  reconcile: { word: 'settings.file.switch' },
  failReasons: { word: 'settings.file.reasons', max: MAX_REASONS, length: MAX_REASON },
  cancelReasons: { word: 'settings.file.reasons', max: MAX_REASONS, length: MAX_REASON },
  quantityPicks: { word: 'settings.file.picks', max: MAX_QUANTITY_PICKS },
  photoYears: { word: 'settings.file.years' },
  languages: { word: 'settings.file.languages' },
  defaultLanguage: { word: 'settings.file.language' },
  formattedName: { word: 'settings.file.tooLong', max: MAX_FORMATTED_NAME },
  description: { word: 'settings.file.tooLong', max: MAX_DESCRIPTION },
  markLetters: { word: 'settings.file.markLetters' },
  shopPlace: { word: 'settings.file.place' },
  placeFromPhoto: { word: 'settings.file.switch' },
  speakToType: { word: 'settings.file.switch' },
  changeDriver: { word: 'settings.file.switch' },
  owedLate: { word: 'settings.file.switch' },
  repackOnCorrect: { word: 'settings.file.switch' },
  usualPlaces: { word: 'settings.file.switch' },
  orderMemos: { word: 'settings.file.switch' },
  deliverTomorrow: { word: 'settings.file.switch' },
  orderAgain: { word: 'settings.file.switch' },
  walkInNoName: { word: 'settings.file.switch' },
  orderByMessage: { word: 'settings.file.switch' },
  speakMessage: { word: 'settings.file.switch' },
  rowGoods: { word: 'settings.file.switch' },
  changedMark: { word: 'settings.file.switch' },
  deliverySlip: { word: 'settings.file.slip' },
  customerTracking: { word: 'settings.file.slip' },
} as const satisfies Record<
  keyof TenantConfig,
  { word: `settings.file.${string}`; max?: number; length?: number }
>;
type RuleWord = (typeof RULES)[keyof typeof RULES]['word'] | 'settings.file.text';

/** The word of each part's own name, the first column of the changes and the parts' names in a line. */
const PART_WORDS = {
  shown: 'operator.shown',
  signInMethods: 'operator.methodsButton',
  staffSwitches: 'operator.staffSwitches',
  departments: 'setup.departments',
  positions: 'setup.positions',
  customFields: 'setup.ownTitle',
  numbering: 'setup.numberingTitle',
  line: 'operator.flow',
  presses: 'settings.file.presses',
  pictures: 'settings.pictures',
} as const;

/** The word of each own fields part of a list: its list's name and the section's title in Settings, as the page of that list says them. */
const LIST_PART_WORDS = {
  customerFields: ['settings.group.customers.name', 'lists.ownTitle'],
  productFields: ['settings.group.products.name', 'lists.ownTitle'],
  orderFields: ['settings.group.orders.name', 'lists.ownTitle'],
  deliveryFields: ['settings.group.deliveries.name', 'lists.ownTitle'],
} as const satisfies Record<ListFieldPart, readonly [string, string]>;

/** The word of each picture's own name. */
const PICTURE_WORDS = {
  logo: 'settings.logo',
  'logo-on-colour': 'settings.logoOnColour',
  'tab-icon': 'settings.tabIcon',
  'app-icon': 'settings.appIcon',
} as const satisfies Record<PictureKind, string>;

/** The parts that are a list of ticks, one item a key. */
type TickPart = 'shown' | 'signInMethods' | 'staffSwitches';
/** The parts that are a list of entries named by a name or a key. */
type ListPart = 'departments' | 'positions' | 'customFields' | ListFieldPart;
/** Whether a part is a list of entries named by a name or a key. */
const isListPart = (part: FilePart): part is ListPart =>
  part === 'departments' ||
  part === 'positions' ||
  part === 'customFields' ||
  part in LIST_PART_WORDS;
/** Whether a part is a list's own fields, saved as a step of its own. */
const isListFields = (part: FilePart): part is ListFieldPart => part in LIST_PART_WORDS;

/** The word of each of the numbering's two items. */
const NUMBERING_WORDS = {
  prefix: 'setup.numberingPrefix',
  digits: 'setup.numberingDigits',
} as const;

/** The word of each item of the parts that are a list of ticks. */
type ItemWord =
  | (typeof SHOWN_WORDS)[number][1]
  | (typeof METHOD_WORDS)[number][1]
  | (typeof SWITCH_WORDS)[number][1];
const ITEM_WORDS: Record<TickPart, Record<string, ItemWord>> = {
  shown: Object.fromEntries(SHOWN_WORDS.map(([key, word]) => [key, word])),
  signInMethods: Object.fromEntries(METHOD_WORDS.map(([key, word]) => [key, word])),
  staffSwitches: Object.fromEntries(SWITCH_WORDS.map(([key, word]) => [key, word])),
};

/** Whether a setting is one of the company's lists of reasons. */
const isReasons = (item: string): item is 'failReasons' | 'cancelReasons' =>
  item === 'failReasons' || item === 'cancelReasons';

/** The names of the groups of the company's Settings these settings are on, each once
 * (`SETTING_GROUP`); a setting on no group adds none. */
const groupNames = (t: TFunction, settings: readonly (keyof TenantConfig)[]): string =>
  [...new Set(settings.map((setting) => SETTING_GROUP[setting]))]
    .filter((group) => group !== null)
    .map((group) => t(`settings.group.${group}.name`))
    .join(', ');

/** A part's name: the settings are the groups they are on. */
export const partName = (t: TFunction, part: FilePart): string => {
  if (part === 'settings') return groupNames(t, SETTINGS);
  if (isListFields(part)) return LIST_PART_WORDS[part].map((word) => t(word)).join(' › ');
  return t(PART_WORDS[part]);
};

/** A picture's name beside its part's: where the pictures that saved are listed. */
export const pictureName = (t: TFunction, picture: PictureKind): string =>
  itemName(t, 'pictures', picture);

/** A step as the page names it: the status's word, the company's own or credo's, beside its key; the key alone
 * where there is no word for it. */
export const stepName =
  (flow: FlowConfig | undefined, language: Language, stateWord: (key: string) => string) =>
  (step: string): string => {
    const [kind, status] = step.split('/');
    const word = (flow && statusWord(flow, kind, status, language)) ?? stateWord(status);
    return word === status ? step : `${word} (${step})`;
  };
type StepName = ReturnType<typeof stepName>;

/** An item's name: a setting by its own word, any other by its part's name and its own. */
function itemName(t: TFunction, part: FilePart, item: string, step?: StepName): string {
  if (part === 'settings') return t(FIELD_WORDS[item as keyof TenantConfig]);
  if (part === 'numbering') {
    return `${t(PART_WORDS[part])} › ${t(NUMBERING_WORDS[item as keyof typeof NUMBERING_WORDS])}`;
  }
  if (part === 'pictures')
    return `${t(PART_WORDS[part])} › ${t(PICTURE_WORDS[item as PictureKind])}`;
  if (part === 'line') return t(PART_WORDS[part]);
  // a list's item is named by whoever has the step's words, which every caller that names one has
  if (part === 'presses') return `${t(PART_WORDS[part])} › ${step!(item)}`;
  if (isListPart(part)) return `${partName(t, part)} › ${item}`;
  return `${t(PART_WORDS[part])} › ${t(ITEM_WORDS[part][item])}`;
}

/** One problem as a line of words, naming its part and item. */
export function problemLine(
  t: TFunction,
  problem: SettingsFileProblem | { kind: 'tooBig' },
  step: StepName,
): string {
  switch (problem.kind) {
    case 'tooBig':
      return t('settings.file.tooBig', { max: SETTINGS_FILE_MAX_BYTES / 1024 });
    case 'not-json':
      return t('settings.file.notJson');
    case 'not-settings':
      return t('settings.file.notSettings');
    case 'version':
      return t('settings.file.version', { version: problem.version });
    case 'unknown':
      return problem.part === undefined
        ? t('settings.file.unknown', { key: problem.key })
        : t('settings.file.unknownIn', { part: partName(t, problem.part), key: problem.key });
    case 'methodsNone':
      return t('settings.file.methodsNone');
    case 'pressStep':
      return t('settings.file.pressStep', { step: step(problem.step) });
    case 'pressGiven':
      // the step whose list the refused one is asked by: the note's own
      return t('settings.file.pressGiven', {
        step: step(problem.step),
        list: step(problem.step === 'order/left' ? 'request/left' : 'request/waiting'),
      });
    case 'pressDepartment':
      return t('settings.file.pressDepartment', { step: step(problem.step), name: problem.name });
    case 'line':
      return t('settings.file.flow', {
        why: t(`settings.file.flowWhy.${problem.problem}`),
        at: problem.at,
      });
    case 'item':
      return t('settings.file.item', { part: partName(t, problem.part), at: problem.at });
    case 'twice':
      return t('settings.file.twice', { part: partName(t, problem.part), name: problem.name });
    case 'numbering':
      return t('settings.file.numbering');
    case 'picture':
      return t('settings.file.picture', { picture: t(PICTURE_WORDS[problem.picture]) });
    case 'pictureGone':
      return t('settings.file.pictureGone', {
        company: problem.company,
        picture: t(PICTURE_WORDS[problem.picture]),
      });
    case 'fieldKey': {
      const said = t('settings.file.fieldKey', { key: problem.key });
      return problem.part === undefined ? said : `${partName(t, problem.part)}: ${said}`;
    }
    case 'storedTwice':
    case 'heldTwice':
      return t(`settings.file.${problem.kind}`, {
        part: partName(t, problem.part),
        name: problem.name,
      });
    case 'fieldsMost':
      return problem.part === undefined
        ? t('settings.file.fieldsMost', { count: problem.count, max: problem.most })
        : t('settings.file.fieldsMostIn', {
            part: partName(t, problem.part),
            count: problem.count,
            max: problem.most,
          });
    case 'picksMost':
      return t('settings.file.picksMost', {
        part: partName(t, problem.part),
        count: problem.count,
        max: problem.most,
      });
    case 'missing':
      return t('settings.file.missing', { setting: itemName(t, problem.part, problem.setting) });
    case 'invalid': {
      if (problem.setting === undefined) {
        return t(
          isListPart(problem.part) ? 'settings.file.partList' : 'settings.file.partInvalid',
          {
            part: partName(t, problem.part),
          },
        );
      }
      const setting = itemName(t, problem.part, problem.setting);
      if (problem.part !== 'settings') return t('settings.file.switch', { setting });
      const rule: { word: RuleWord; max?: number; length?: number } = problem.notText
        ? { word: 'settings.file.text' }
        : RULES[problem.setting as keyof TenantConfig];
      return t(rule.word, { setting, max: rule.max, length: rule.length });
    }
  }
}

/** What a unit may do in words: the permissions allowed, then those refused, or the placeholder for a layer that names none. */
function layerWords(t: TFunction, layer: PermissionLayer): ReactNode {
  const named = (allowed: boolean) =>
    (Object.keys(layer) as PermissionId[])
      .filter((id) => layer[id] === allowed)
      .map((id) => t(PERMISSION_LABEL[id]))
      .join(', ');
  const lines = [
    [true, 'settings.file.allowed'],
    [false, 'settings.file.denied'],
  ] as const;
  const said = lines
    .filter(([allowed]) => named(allowed) !== '')
    .map(([allowed, word]) => t(word, { items: named(allowed) }));
  return said.length === 0 ? (
    <Placeholder inline>{t('settings.file.blank')}</Placeholder>
  ) : (
    said.join('; ')
  );
}

/** An own field in words: its two names, its kind, its options' count and whether the list shows it. */
function fieldWords(t: TFunction, field: CustomField): string {
  return [
    `${field.label.vi} / ${field.label.en}`,
    t(KIND_WORDS[field.kind]),
    ...(field.options.length > 0
      ? [t('settings.file.options', { count: field.options.length })]
      : []),
    ...(field.inList ? [t('settings.file.inList')] : []),
    ...(field.onNote ? [t('setup.ownOnNote')] : []),
    ...(field.pickedOnOrder ? [t('setup.ownPicked')] : []),
  ].join(' · ');
}

/** A value in words: a text as it is (an empty one as its placeholder), a colour by its palette's name and its code, a switch Yes or No, the languages by name. */
function valueWords(
  t: TFunction,
  part: FilePart,
  item: string,
  config: ClientConfiguration,
): ReactNode {
  if (part === 'departments' || part === 'positions') {
    const unit = config[part].find((one) => one.name === item);
    return unit ? (
      layerWords(t, unit.permissions)
    ) : (
      <Placeholder inline>{t('settings.file.absent')}</Placeholder>
    );
  }
  if (part === 'customFields' || isListFields(part)) {
    const field = config[part].find((one) => one.key === item);
    return field ? (
      fieldWords(t, field)
    ) : (
      <Placeholder inline>{t('settings.file.absent')}</Placeholder>
    );
  }
  if (part === 'line') {
    return t('settings.file.flowSummary', { steps: config.line.steps.length });
  }
  if (part === 'presses') {
    const names = config.presses?.[item];
    if (names === undefined) return t('flow.who.everybody');
    return names.length === 0 ? (
      <Placeholder inline>{t('settings.file.noDepartment')}</Placeholder>
    ) : (
      names.join(', ')
    );
  }
  if (part === 'numbering') {
    const value = config.numbering[item as keyof typeof NUMBERING_WORDS];
    return value === '' ? (
      <Placeholder inline>{t('settings.file.blank')}</Placeholder>
    ) : (
      String(value)
    );
  }
  const value = (config[part] as Record<string, unknown>)[item];
  if (part !== 'settings') return t(value ? 'lists.yes' : 'lists.no');
  const settings = config.settings;
  if (item === 'colour') {
    const palette = paletteOfColour(settings.colour);
    return palette
      ? `${t(`settings.palettes.${palette.name}`)} (${settings.colour})`
      : settings.colour;
  }
  if (item === 'languages') return settings.languages.map((one) => LANGUAGE_NAMES[one]).join(', ');
  if (isReasons(item) && settings[item]?.length) return settings[item].join(', ');
  if (item === 'quantityPicks' && settings[item]?.length) return settings[item].join(', ');
  if (item === 'photoYears' && settings.photoYears) return yearsSaid(t, settings.photoYears);
  if (item === 'defaultLanguage') return LANGUAGE_NAMES[value as Language];
  // the two settings of a tick and a phone
  if ((item === 'deliverySlip' || item === 'customerTracking') && settings[item]) {
    const { on, phone } = settings[item];
    const said = t(on ? 'lists.yes' : 'lists.no');
    return phone ? `${said}, ${phoneShown(phone)}` : said;
  }
  if (typeof value === 'boolean') return t(value ? 'lists.yes' : 'lists.no');
  // The rest are texts; none (a setting the company never chose) and an empty one draw the blank.
  return typeof value === 'string' && value !== '' ? (
    value
  ) : (
    <Placeholder inline>{t('settings.file.blank')}</Placeholder>
  );
}

/** One item a file would change: its part and the item's key in it (a unit's name, an own field's key); `isNew` when the client has none of that name or key yet. */
export type Change = { part: FilePart; item: string; isNew?: true };

/** The entries a file holds that this client has not or has otherwise, by name (by key for own fields). */
function entryChanges<E>(
  part: ListPart,
  now: readonly E[],
  held: readonly E[],
  nameOf: (entry: E) => string,
): Change[] {
  return held.flatMap((entry) => {
    const mine = now.find((one) => nameOf(one) === nameOf(entry));
    if (!mine) return [{ part, item: nameOf(entry), isNew: true as const }];
    return sameValue(mine, entry) ? [] : [{ part, item: nameOf(entry) }];
  });
}

/** The items a file would change in these, part by part in the file's order, each part's items in its own order: those whose value differs, in the parts the file holds. */
export function changedItems(
  config: ClientConfiguration,
  file: Partial<ClientConfiguration>,
): Change[] {
  return FILE_PARTS.flatMap((part): Change[] => {
    const held = file[part];
    if (!held) return [];
    if (part === 'departments' || part === 'positions') {
      return entryChanges(part, config[part], file[part] as FileUnit[], (unit) => unit.name);
    }
    if (part === 'customFields' || isListFields(part)) {
      return entryChanges(part, config[part], file[part] as CustomField[], (field) => field.key);
    }
    if (part === 'line') {
      return sameValue(config.line, file.line) ? [] : [{ part, item: 'line' }];
    }
    if (part === 'presses') {
      // departments as a set: the file's order of them is none of the company's
      const set = (names: string[] | undefined) => names && [...names].sort();
      return Object.entries(held as NonNullable<ClientConfiguration['presses']>)
        .filter(([step, listed]) => !sameValue(set(config.presses?.[step]), set(listed)))
        .map(([step]) => ({ part, item: step }));
    }
    if (part === 'pictures') {
      return pictureCopies(file.pictures, config.pictures).map(({ picture }) => ({
        part,
        item: picture,
      }));
    }
    const now = config[part] as Record<string, unknown>;
    const items =
      part === 'settings'
        ? Object.keys(FIELD_WORDS)
        : part === 'numbering'
          ? Object.keys(NUMBERING_WORDS)
          : Object.keys(ITEM_WORDS[part]);
    // an item the file does not name (a group added since it was written) is left as the company has it
    return (
      items
        .filter((item) => item in held)
        // the reasons are offered in the list's order, so another order is a change
        .filter((item) => {
          const same = isReasons(item) ? sameInOrder : sameValue;
          return !same(now[item], (held as Record<string, unknown>)[item]);
        })
        .map((item) => ({ part, item }))
    );
  });
}

/** The parts a file does not hold, in the file's order. */
const partsNotHeld = (file: Partial<ClientConfiguration>): FilePart[] =>
  FILE_PARTS.filter((part) => !file[part]);

/** A change as one name for the save bar: a setting by its word, any other item by its part's name and its own. */
export const changeName = (t: TFunction, { part, item, isNew }: Change, step: StepName): string => {
  const name = itemName(t, part, item, step);
  return isNew ? t('settings.file.newItem', { item: name }) : name;
};

/** The second column's name of an item: a setting or a tick by its word, a unit or an own field by its name, the numbering's item by its word. */
function rowName(
  t: TFunction,
  part: Exclude<FilePart, 'pictures'>,
  item: string,
  step: StepName,
): string {
  if (part === 'settings') return t(FIELD_WORDS[item as keyof TenantConfig]);
  if (part === 'numbering') return t(NUMBERING_WORDS[item as keyof typeof NUMBERING_WORDS]);
  if (part === 'line') return partName(t, part);
  if (part === 'presses') return step(item);
  if (isListPart(part)) return item;
  return t(ITEM_WORDS[part][item]);
}

/** One picture as the table draws it, small, or the word for none stored. */
function PictureCell({ view, name }: { view: PictureView | null; name: string }) {
  const { t } = useTranslation();
  return view ? (
    <Image src={view.address} alt={name} w={SIZES.fileMark} h={SIZES.fileMark} fit="contain" />
  ) : (
    <Placeholder inline>{t('settings.file.absent')}</Placeholder>
  );
}

type Row = { key: string; cells: ReactNode[] };

/** A step as one side of the table draws it: its names in its own colour, and the icon of its button before the badge where the two sides' icons differ (`icons`), which would else read the same twice. */
function StepCell({ side, icons }: { side: StepSide | null; icons: boolean }) {
  const { t } = useTranslation();
  return side ? (
    <Group gap="xs" wrap="nowrap">
      {icons && side.icon !== undefined && flowIconNode(side.icon, ICON_SIZES.inline)}
      <StatusBadge status={side.stage as Status} word={side.word} stepColour={side.colour} />
    </Group>
  ) : (
    <Placeholder inline>{t('settings.file.absent')}</Placeholder>
  );
}

/** A change as its rows: the line is said step by step and a field's options name by name, where
 * one row would read the same on both sides. */
function changeRows(
  t: TFunction,
  { part, item }: Change & { part: Exclude<FilePart, 'pictures'> },
  config: ClientConfiguration,
  file: ClientConfiguration,
  step: StepName,
  language: Language,
): Row[] {
  const partCell =
    part === 'settings' ? groupNames(t, [item as keyof TenantConfig]) : partName(t, part);
  const whole = (): Row => ({
    key: `${part}.${item}`,
    cells: [
      partCell,
      rowName(t, part, item, step),
      valueWords(t, part, item, config),
      valueWords(t, part, item, file),
    ],
  });
  const said = (value: string | null) =>
    value ?? <Placeholder inline>{t('settings.file.absent')}</Placeholder>;
  if (part === 'line') {
    const [mine, theirs] = [flowOfLine(config.line), flowOfLine(file.line)];
    const steps = stepDiffs(mine, theirs, language).map((one) => ({
      key: `line.${one.kind}/${one.key}`,
      cells: [
        partCell,
        one.name,
        <StepCell key="now" side={one.now} icons={one.now?.icon !== one.file?.icon} />,
        <StepCell key="file" side={one.file} icons={one.now?.icon !== one.file?.icon} />,
      ],
    }));
    // the count of steps says itself; anything else not listed is named, not left to look the same
    if (config.line.steps.length !== file.line.steps.length) return [whole(), ...steps];
    if (!lineDiffersElsewhere(mine, theirs) && steps.length > 0) return steps;
    return [
      ...steps,
      {
        key: 'line.rest',
        cells: [
          partCell,
          t('settings.file.flowRest'),
          t('settings.file.flowRestNow'),
          t('settings.file.flowRestFile'),
        ],
      },
    ];
  }
  if (part === 'customFields' || isListFields(part)) {
    const now = config[part].find((one) => one.key === item);
    const next = file[part].find((one) => one.key === item);
    if (now && next) {
      const options = optionDiffs(now, next).map((one) => ({
        key: `${part}.${item}.${one.value}`,
        cells: [partCell, `${item} › ${one.value}`, said(one.now), said(one.file)],
      }));
      if (options.length === 0) return [whole()];
      // the field's own row reads the same where only options' names differ
      return fieldWords(t, now) === fieldWords(t, next) ? options : [whole(), ...options];
    }
  }
  return [whole()];
}

/** What a file read would change in this client: a line when nothing, else the items that differ, their part first, now beside the file's, with a warning first when the file came from another company and a line naming the parts the file does not hold. */
function Changes({
  read,
  config,
  code,
  pictures,
  step,
}: {
  read: ChosenRead & { kind: 'read' };
  config: ClientConfiguration;
  code: string;
  pictures: readonly PictureRow[];
  step: StepName;
}) {
  const { t, i18n } = useTranslation();
  const changed = changedItems(config, read.parts).filter(
    (change): change is Change & { part: Exclude<FilePart, 'pictures'> } =>
      change.part !== 'pictures',
  );
  // a file with no list leaves the company's alone, which is said only to a company that holds one
  // a part a company has nothing of is not said to be left as it is
  const absent = partsNotHeld(read.parts).filter(
    (part) =>
      (part !== 'presses' || !!config.presses) &&
      (part !== 'orderFields' || config.orderFields.length > 0) &&
      (part !== 'deliveryFields' || config.deliveryFields.length > 0),
  );
  const file: ClientConfiguration = {
    ...config,
    ...read.parts,
    shown: { ...config.shown, ...read.parts.shown },
  };
  return (
    <Stack gap="md">
      {read.company !== code && (
        <FormMessage kind="warning">
          {t('settings.file.otherCompany', { company: read.company })}
        </FormMessage>
      )}
      {absent.length > 0 && (
        <FormMessage kind="info">
          {t('settings.file.notHeld', {
            parts: absent.map((part) => partName(t, part)).join(', '),
          })}
        </FormMessage>
      )}
      {changed.length + pictures.length === 0 ? (
        <FormMessage kind="info">{t('settings.file.same')}</FormMessage>
      ) : (
        <DataTable
          columns={[
            { heading: t('settings.file.colPart') },
            { heading: t('settings.file.colSetting') },
            { heading: t('settings.file.colNow') },
            { heading: t('settings.file.colFile') },
          ]}
          rows={[
            ...changed.flatMap((change) =>
              changeRows(t, change, config, file, step, i18n.language as Language),
            ),
            ...pictures.map((row) => {
              const name = t(PICTURE_WORDS[row.picture]);
              return {
                key: `pictures.${row.picture}`,
                cells: [
                  t('settings.group.branding.name'),
                  name,
                  <PictureCell key="now" view={row.now} name={name} />,
                  <PictureCell key="file" view={row.file} name={name} />,
                ],
              };
            }),
          ]}
        />
      )}
    </Stack>
  );
}

/** A client's configuration (its settings, the groups shown, its sign-in methods and its staff record's items) as a JSON file, to download or to copy, named for the client's code; and, from a PC's width, a file chosen to read: what is wrong with it, or what it would change. The form holds the file and its read. */
export function SettingsFile({
  config,
  code,
  read,
  pictures = [],
  failed = false,
  namesPeople = false,
  onChoose,
  step,
}: {
  config: ClientConfiguration;
  /** A step's list names people, whom the file does not carry. */
  namesPeople?: boolean;
  code: string;
  read: ChosenRead | null;
  /** The pictures a file read names that this client does not hold, each with the view now and the file's. */
  pictures?: readonly PictureRow[];
  /** The clients the file's pictures name could not be read: no table is drawn. */
  failed?: boolean;
  onChoose: (file: File | null) => void;
  /** A step of the statuses by its word and key, as the file's (else the company's) name it. */
  step: StepName;
}) {
  const { t } = useTranslation();
  const text = settingsFileOf(config, code);
  const download = () =>
    saveAs(new Blob([text], { type: 'application/json' }), settingsFileName(code));
  return (
    <Stack gap="lg" className={classes.sections}>
      <SettingsSection
        split
        title={t('settings.file.copyTitle')}
        fold={{ line: settingsFileName(code) }}
      >
        <Box maw={WIDTHS.field} className={classes.fileActs}>
          <ActionRow>
            <ActionButton meaning="other" onClick={download}>
              {t('settings.file.download')}
            </ActionButton>
            <CopyText
              value={text}
              label={t('settings.file.copy')}
              about={t('settings.file.copyAbout')}
            />
          </ActionRow>
          {namesPeople && <Text {...TYPE.caption}>{t('settings.file.peopleNotHeld')}</Text>}
        </Box>
      </SettingsSection>
      <SettingsSection split title={t('settings.file.importTitle')}>
        <Stack gap="md">
          <Box visibleFrom="lg" maw={WIDTHS.field} data-testid="settings-file-field">
            <FileInput
              accept=".json,application/json"
              clearable
              label={t('settings.file.field')}
              fileInputProps={{ 'aria-label': t('settings.file.field') }}
              placeholder={t('import.pickFile')}
              onChange={onChoose}
            />
          </Box>
          <Box hiddenFrom="lg" maw={WIDTHS.field} data-testid="settings-file-note">
            <NoteBlock icon={<IconDeviceDesktop size={ICON_SIZES.bar} />}>
              {t('settings.file.pcOnly')}
            </NoteBlock>
          </Box>
          {read?.kind === 'refused' && (
            <FormMessage kind="error" title={t('settings.file.problems')}>
              <Stack gap={0}>
                {read.problems.map((problem, at) => (
                  <span key={at}>{problemLine(t, problem, step)}</span>
                ))}
              </Stack>
            </FormMessage>
          )}
          {failed && <FormMessage kind="error">{t('common.loadFailed')}</FormMessage>}
          {read?.kind === 'read' && (
            <Changes read={read} config={config} code={code} pictures={pictures} step={step} />
          )}
        </Stack>
      </SettingsSection>
    </Stack>
  );
}
