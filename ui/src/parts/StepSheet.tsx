import {
  FLOW_LIMITS,
  type FlowColour,
  type FlowIcon,
  type Language,
  LANGUAGES,
} from '@credo/shared';
import { Checkbox, Group, Stack, Text, TextInput } from '@mantine/core';
import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Fold } from '../components/atoms/Fold';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { LANGUAGE_NAMES } from '../i18n';
import type { StepChange, Words } from '../lineView';
import { ColourPicker } from './ColourPicker';
import { IconPicker } from './IconPicker';

/** A step as its sheet opens on it: its name, the company's words for its button (empty where the button says credo's), what the button says then, and its colour. */
export type StepDraft = {
  name: Words;
  act: Words;
  hint: Words;
  colour: FlowColour;
  /** The icon the step's button draws, none where it draws none. */
  icon?: FlowIcon;
  /** A step that draws one of credo's icons where the company picked none: "Không có" is not offered. */
  alwaysIcon?: boolean;
  /** The order's own name at a delivery step, empty where the order reads none; what it reads then. None on an order's step. */
  orderName?: { value: Words; hint: Words };
  /** Whether the shop records that the goods left, on the two sheets that ask it. */
  records?: boolean;
  /** Whether the driver takes the goods before reporting, at the step "the goods left". */
  first?: boolean;
  /** How an order's step is gone by, under "Cách đi": a side step (none for "confirmed", which is never one),
   * the one step orders are given from, and where what is not delivered goes back. */
  ways?: {
    aside?: boolean;
    giveFrom: boolean;
    rest: boolean;
    /** Goods counted at this step; none on "confirmed". `countClosed`: the steps make no count here. */
    count?: boolean;
    countClosed?: boolean;
    /** The company's words for the count's button, empty where it says credo's, which `countHint` shows faint. */
    countAct?: Words;
    countHint?: Words;
  };
  /** At "delivered": the name of an order delivered in part, empty where it keeps its step's. */
  parted?: Words;
  /** The colour and icon of that name. */
  partedLook?: { colour: FlowColour; icon?: FlowIcon | undefined };
};

/** "Xóa bước": what a removal brings, said before it is pressed again; or why the step stays. */
export type Removal = { lines: string[]; onRemove: () => void } | { refused: string };

const blank = (words: Words) => words.vi.trim() === '' && words.en.trim() === '';

/** What was typed, a language left empty taking the other's words. */
const filled = ({ vi, en }: Words): Words => ({
  vi: vi.trim() || en.trim(),
  en: en.trim() || vi.trim(),
});

/**
 * "Sửa bước": one step's name, its button's name and its colour, a sheet on a phone and a window from 768; a
 * delivery step the order's own name too, and on two of them whether the goods' leaving is recorded; a step of
 * the shop's own its places up and down and its removal. A box a language where the company uses both; with one,
 * what is typed is said in both. Only what was changed is saved. Mount it anew for each step.
 */
export function StepSheet({
  draft,
  languages = LANGUAGES,
  keys,
  busy,
  problem,
  adding,
  onUp,
  onDown,
  removal,
  countGoes = {},
  offLines = [],
  unnamedLines = [],
  onSave,
  onClose,
}: {
  draft: StepDraft;
  /** The languages the company uses. */
  languages?: readonly Language[];
  /** Each colour's code name beside its own, for the one who writes the file. */
  keys?: boolean;
  busy?: boolean;
  problem?: string;
  /** A new step, not one that is there. */
  adding?: boolean;
  /** One place up or down among the shop's own steps, saved at once; none where it cannot go. */
  onUp?: () => void;
  onDown?: () => void;
  removal?: Removal;
  /** What is said where the step's place or its side tick would take the count away: under "Lên", "Xuống" and
   * "Bước phụ". */
  countGoes?: { up?: string | undefined; down?: string | undefined; aside?: string | undefined };
  /** What is said as the goods' leaving is switched off. */
  offLines?: string[];
  /** What is said as the order's own name, there as the sheet opened, is emptied. */
  unnamedLines?: string[];
  onSave: (change: StepChange) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  // the step is called by its name in the language read
  const called = draft.name[i18n.language as Language];
  const [name, setName] = useState(draft.name);
  const [act, setAct] = useState(draft.act);
  const [colour, setColour] = useState(draft.colour);
  const [icon, setIcon] = useState(draft.icon);
  const [partedLook, setPartedLook] = useState(draft.partedLook);
  const [orderName, setOrderName] = useState(draft.orderName?.value);
  const [records, setRecords] = useState(draft.records);
  const [first, setFirst] = useState(draft.first);
  const [ways, setWays] = useState(draft.ways);
  const [parted, setParted] = useState(draft.parted);
  const [removing, setRemoving] = useState(false);
  // the sentences under a tick are read with it
  const asideSaid = useId();
  const countSaid = useId();
  const single = languages.length === 1;
  const typed = (was: Words, language: Language, text: string): Words =>
    single ? { vi: text, en: text } : { ...was, [language]: text };
  const labelOf = (
    label:
      | 'flow.sheet.name'
      | 'flow.sheet.button'
      | 'flow.sheet.countAct'
      | 'flow.sheet.orderName'
      | 'flow.sheet.parted',
    language: Language,
  ) => (single ? t(label) : `${t(label)} (${LANGUAGE_NAMES[language]})`);

  /** Said under "Bước phụ" while its tick stands changed. */
  const asideGoes = ways?.aside === draft.ways?.aside ? undefined : countGoes.aside;

  /** What the moves offered say of the count, naming the press where only one of the two takes it. */
  const moveSaid = (() => {
    const up = onUp && countGoes.up;
    const down = onDown && countGoes.down;
    if (up && down) return up;
    if (up) return `${t('flow.sheet.up')}: ${up}`;
    return down ? `${t('flow.sheet.down')}: ${down}` : undefined;
  })();

  /** The two pickers of a look, one under the other at every width. */
  const look = (
    of: string,
    {
      colour,
      onColour,
      icon,
      onIcon,
      none,
    }: {
      colour: FlowColour;
      onColour: (colour: FlowColour) => void;
      icon: FlowIcon | undefined;
      onIcon: (icon: FlowIcon | undefined) => void;
      none: boolean;
    },
  ) => (
    <Stack gap="sm">
      <Group gap="sm">
        <Text span>{t('flow.sheet.colour')}</Text>
        <ColourPicker value={colour} name={of} onChange={onColour} keys={keys} />
      </Group>
      <Group gap="sm">
        <Text span>{t('flow.sheet.icon')}</Text>
        <IconPicker value={icon} name={of} onChange={onIcon} none={none} />
      </Group>
    </Stack>
  );

  /** What of "Cách đi" was changed. */
  const waysTyped = (): StepChange => {
    const was = draft.ways;
    if (ways === undefined || was === undefined) return {};
    return {
      ...(ways.aside === was.aside ? {} : { aside: ways.aside! }),
      // a side step is never the one orders are given from, whatever was ticked before it was made one
      ...((ways.giveFrom && !ways.aside) === was.giveFrom
        ? {}
        : { giveFrom: ways.giveFrom && !ways.aside }),
      ...(ways.rest === was.rest ? {} : { rest: ways.rest }),
      ...(ways.count === was.count ? {} : { count: ways.count! }),
      // the box stands only under a tick that is on
      ...(ways.count && !ways.aside && ways.countAct !== was.countAct
        ? { countAct: blank(ways.countAct!) ? null : filled(ways.countAct!) }
        : {}),
    };
  };

  const save = () => {
    const change: StepChange = {
      ...(name === draft.name ? {} : { word: filled(name) }),
      ...(act === draft.act ? {} : { act: blank(act) ? null : filled(act) }),
      ...(colour === draft.colour ? {} : { colour }),
      ...(icon === draft.icon ? {} : { icon: icon ?? null }),
      // the pickers stand under a name in part that is held
      ...(partedLook === undefined || blank(parted!)
        ? {}
        : {
            ...(partedLook.colour === draft.partedLook!.colour
              ? {}
              : { partedColour: partedLook.colour }),
            ...(partedLook.icon === draft.partedLook!.icon
              ? {}
              : { partedIcon: partedLook.icon ?? null }),
          }),
      ...(orderName === undefined || orderName === draft.orderName!.value
        ? {}
        : { orderWord: blank(orderName) ? null : filled(orderName) }),
      ...(records === undefined || records === draft.records ? {} : { records }),
      ...(first === undefined || first === draft.first ? {} : { first }),
      ...(parted === undefined || parted === draft.parted
        ? {}
        : { parted: blank(parted) ? null : filled(parted) }),
      ...waysTyped(),
    };
    onSave(change);
  };

  // The removal's question takes the window alone: what it brings, "Xóa bước", and "Hủy" back to the boxes.
  if (removing && removal && !('refused' in removal))
    return (
      <Dialog
        opened
        sheet
        onClose={onClose}
        title={t('flow.sheet.remove')}
        subject={called}
        problem={problem}
        acts={{
          danger: true,
          main: { label: t('flow.sheet.remove'), onClick: removal.onRemove, busy },
          others: [{ label: t('parts.cancel'), onClick: () => setRemoving(false) }],
        }}
        confirm={{
          tone: 'danger',
          icon: <IconTrash size={ICON_SIZES.button} />,
          lines: removal.lines,
        }}
      />
    );

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t(adding ? 'flow.sheet.add' : 'flow.sheet.title')}
      subject={adding ? undefined : called}
      problem={problem}
      acts={{
        main: { label: t('parts.save'), onClick: save, busy, disabled: blank(name) },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <Stack gap="md">
        {languages.map((language) => (
          <TextInput
            key={`name-${language}`}
            label={labelOf('flow.sheet.name', language)}
            withAsterisk
            maxLength={FLOW_LIMITS.name}
            value={name[language]}
            onChange={({ currentTarget }) => setName(typed(name, language, currentTarget.value))}
          />
        ))}
        {languages.map((language) => (
          <TextInput
            key={`act-${language}`}
            label={labelOf('flow.sheet.button', language)}
            maxLength={FLOW_LIMITS.name}
            placeholder={draft.hint[language]}
            value={act[language]}
            onChange={({ currentTarget }) => setAct(typed(act, language, currentTarget.value))}
          />
        ))}
        {look(adding ? name[i18n.language as Language] : called, {
          colour,
          onColour: setColour,
          icon,
          onIcon: setIcon,
          none: !draft.alwaysIcon,
        })}
        {orderName !== undefined &&
          languages.map((language) => (
            <TextInput
              key={`order-${language}`}
              label={labelOf('flow.sheet.orderName', language)}
              maxLength={FLOW_LIMITS.name}
              placeholder={draft.orderName!.hint[language]}
              value={orderName[language]}
              onChange={({ currentTarget }) =>
                setOrderName(typed(orderName, language, currentTarget.value))
              }
            />
          ))}
        {orderName !== undefined &&
          blank(orderName) &&
          !blank(draft.orderName!.value) &&
          unnamedLines.map((line) => (
            <Text key={line} {...TYPE.caption}>
              {line}
            </Text>
          ))}
        {records !== undefined && (
          <Stack gap="xs">
            <SettingSwitch
              label={t('flow.sheet.records')}
              checked={records}
              onChange={setRecords}
            />
            {/* said of the step: gone with it */}
            {first !== undefined && records && (
              <Checkbox
                label={t('flow.sheet.first')}
                checked={first}
                onChange={({ currentTarget }) => setFirst(currentTarget.checked)}
              />
            )}
            {draft.records === true &&
              !records &&
              offLines.map((line) => (
                <Text key={line} {...TYPE.caption}>
                  {line}
                </Text>
              ))}
          </Stack>
        )}
        {parted !== undefined &&
          languages.map((language) => (
            <TextInput
              key={`parted-${language}`}
              label={labelOf('flow.sheet.parted', language)}
              maxLength={FLOW_LIMITS.name}
              value={parted[language]}
              onChange={({ currentTarget }) =>
                setParted(typed(parted, language, currentTarget.value))
              }
            />
          ))}
        {partedLook !== undefined &&
          !blank(parted!) &&
          look(filled(parted!)[i18n.language as Language], {
            ...partedLook,
            onColour: (colour) => setPartedLook({ ...partedLook, colour }),
            icon: partedLook.icon,
            onIcon: (icon) => setPartedLook({ ...partedLook, icon }),
            none: true,
          })}
        {ways !== undefined && (
          <Fold title={t('flow.sheet.ways')}>
            <Stack gap="md">
              {ways.aside !== undefined && (
                <Stack gap="xs">
                  <Checkbox
                    label={t('flow.sheet.aside')}
                    aria-describedby={asideGoes === undefined ? undefined : asideSaid}
                    checked={ways.aside}
                    onChange={({ currentTarget }) =>
                      setWays({ ...ways, aside: currentTarget.checked })
                    }
                  />
                  {asideGoes !== undefined && (
                    <Text id={asideSaid} pl="xl" {...TYPE.caption}>
                      {asideGoes}
                    </Text>
                  )}
                </Stack>
              )}
              {!ways.aside && (
                <Checkbox
                  label={t('flow.sheet.giveFrom')}
                  checked={ways.giveFrom}
                  onChange={({ currentTarget }) =>
                    setWays({ ...ways, giveFrom: currentTarget.checked })
                  }
                />
              )}
              <Checkbox
                label={t('flow.sheet.rest')}
                checked={ways.rest}
                onChange={({ currentTarget }) => setWays({ ...ways, rest: currentTarget.checked })}
              />
              {ways.count !== undefined && !ways.aside && (
                <Stack gap="xs">
                  <Checkbox
                    label={t('flow.sheet.count')}
                    aria-describedby={ways.countClosed ? countSaid : undefined}
                    disabled={ways.countClosed}
                    checked={ways.count}
                    onChange={({ currentTarget }) =>
                      setWays({ ...ways, count: currentTarget.checked })
                    }
                  />
                  {ways.countClosed && (
                    <Text id={countSaid} pl="xl" {...TYPE.caption}>
                      {t('flow.sheet.countNeeds')}
                    </Text>
                  )}
                </Stack>
              )}
              {/* set in from the tick it belongs to */}
              {ways.count && !ways.aside && ways.countAct !== undefined && (
                <Stack gap="md" pl="xl">
                  {languages.map((language) => (
                    <TextInput
                      key={`count-${language}`}
                      label={labelOf('flow.sheet.countAct', language)}
                      maxLength={FLOW_LIMITS.name}
                      placeholder={ways.countHint?.[language]}
                      value={ways.countAct![language]}
                      onChange={({ currentTarget }) =>
                        setWays({
                          ...ways,
                          countAct: typed(ways.countAct!, language, currentTarget.value),
                        })
                      }
                    />
                  ))}
                </Stack>
              )}
            </Stack>
          </Fold>
        )}
        {(onUp || onDown) && (
          <Stack gap="xs">
            <Group gap="sm">
              {onUp && (
                <ActionButton
                  meaning="other"
                  icon={<IconArrowUp size={ICON_SIZES.button} />}
                  disabled={busy}
                  onClick={onUp}
                >
                  {t('flow.sheet.up')}
                </ActionButton>
              )}
              {onDown && (
                <ActionButton
                  meaning="other"
                  icon={<IconArrowDown size={ICON_SIZES.button} />}
                  disabled={busy}
                  onClick={onDown}
                >
                  {t('flow.sheet.down')}
                </ActionButton>
              )}
            </Group>
            {/* one line where both would, else the one button it is true of is named */}
            {moveSaid !== undefined && <Text {...TYPE.caption}>{moveSaid}</Text>}
          </Stack>
        )}
        {removal &&
          ('refused' in removal ? (
            <Text {...TYPE.caption}>{removal.refused}</Text>
          ) : (
            <Group>
              <ActionButton
                meaning="quietDanger"
                icon={<IconTrash size={ICON_SIZES.button} />}
                onClick={() => setRemoving(true)}
              >
                {t('flow.sheet.remove')}
              </ActionButton>
            </Group>
          ))}
      </Stack>
    </Dialog>
  );
}

/** A step's sheet whose step someone else has taken away meanwhile: said, and nothing of it is saved. */
export function StepGone({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('flow.sheet.title')}
      acts={{ main: { label: t('parts.close'), onClick: onClose } }}
    >
      <Text>{t('flow.sheet.gone')}</Text>
    </Dialog>
  );
}

/** "Dùng lại mặc định của Credo": what is lost is said, and only the second press saves. */
export function ResetAsk({
  lines,
  busy,
  problem,
  onConfirm,
  onClose,
}: {
  lines: string[];
  busy?: boolean;
  problem?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('flow.reset.title')}
      problem={problem}
      sheet
      acts={{
        danger: true,
        main: { label: t('flow.reset.confirm'), onClick: onConfirm, busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <Stack gap="sm">
        {lines.map((line) => (
          <Text key={line}>{line}</Text>
        ))}
      </Stack>
    </Dialog>
  );
}
