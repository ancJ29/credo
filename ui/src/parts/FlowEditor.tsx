import {
  DEFAULT_FLOW,
  FLOW_KINDS,
  FLOW_LIMITS,
  type FlowColour,
  hueOfSlot,
  type FlowConfig,
  type Language,
  statusStages,
  statusWord,
  withoutGoods,
} from '@credo/shared';
import { Group, Select, Stack, Text, TextInput, VisuallyHidden } from '@mantine/core';
import { IconArrowDown, IconArrowUp, IconPencil, IconPlus } from '@tabler/icons-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { SideSwitch } from '../components/atoms/SideSwitch';
import { Tag } from '../components/atoms/Tag';
import { IconAction } from '../components/atoms/IconAction';
import { TickList } from '../components/atoms/TickList';
import { useIconSizes } from '../iconSizes';
import { FormMessage } from '../components/molecules/FormMessage';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { useCredoWords, usePageWords, useStateWord } from '../flow';
import {
  actIn,
  addStatus,
  canAdd,
  canMove,
  changed,
  declaredRule,
  type FlowDraft,
  goodsAllowed,
  givenIn,
  carrierSentIn,
  setCarrierSent,
  officeDeliversIn,
  setOfficeDelivered,
  givenOptions,
  goodsOf,
  hasOwnStatuses,
  holds,
  confirmsFirst,
  keepGoods,
  keepsGoods,
  missing,
  moveStatus,
  offered,
  removeStatus,
  renameStatus,
  setAct,
  setColour,
  setConfirmFirst,
  setGiven,
  setGoods,
  setMove,
  setRule,
  setTurn,
  settled,
  startsRule,
  toDefault,
  toll,
  turnIn,
  wayBack,
} from '../flowEdit';
import { flowPath, type FlowStep, type TurnDepartment } from '../flowView';
import { DeleteButton } from './DeleteButton';
import { ColourPicker } from './ColourPicker';
import { FlowPath, stepColour } from './FlowPath';
import classes from './FlowPath.module.css';

/** A status of a kind, as the editor names its row: `kind/key`. */
const rowOf = (kind: string, key: string) => `${kind}/${key}`;

/** The draft's words for a status in a language: the company's, the other language's where this one is empty, else none. */
function wordIn(config: FlowConfig, kind: string, key: string, language: Language) {
  const other = language === 'vi' ? 'en' : 'vi';
  return (
    statusWord(config, kind, key, language)?.trim() ||
    statusWord(config, kind, key, other)?.trim() ||
    undefined
  );
}

/** A department's hue (`hue-<its colour slot>`), none for an id no department holds. */
const hueOf = (departments: readonly TurnDepartment[], id: string): FlowColour | undefined => {
  const slot = departments.find((one) => one.id === id)?.colourSlot;
  return slot === undefined ? undefined : hueOfSlot(slot);
};

/** What one open step holds: its name (one box where the company uses one language, two where it uses both), where the goods are, where it sends the other kind, the ways a press moves it, and its acts (up, down, remove). */
function StatusPanel({
  draft,
  config,
  kind,
  step,
  languages,
  nameOf,
  asked,
  focus,
  onAsk,
  onChange,
  onMove,
  onRemove,
  departments,
  stockKept,
}: {
  draft: FlowDraft;
  config: FlowConfig;
  kind: string;
  step: FlowStep;
  languages: readonly Language[];
  nameOf: (kind: string, key: string) => string;
  asked: boolean;
  /** The cursor goes to the name box when it draws (a step just made, or the save bar's press): the request's number, none for no request. */
  focus: number | null;
  onAsk: () => void;
  onChange: (next: FlowDraft) => void;
  onMove: (way: 'up' | 'down') => void;
  onRemove: () => void;
  departments: readonly TurnDepartment[];
  stockKept: boolean;
}) {
  const { t, i18n } = useTranslation();
  const stateWord = useStateWord();
  const [limiting, setLimiting] = useState(false);
  // the choice stays drawn once it was, whatever is chosen in it (“stay as it is” takes the rule away)
  const [choosing, setChoosing] = useState(() => startsRule(draft, kind));
  const { key } = step;
  const own = Object.hasOwn(FLOW_KINDS[kind as keyof typeof FLOW_KINDS].stands, key);
  const fresh = draft.fresh.includes(rowOf(kind, key));
  const word = draft.config.kinds[kind]?.statuses.find((one) => one.key === key)?.word ?? {
    vi: '',
    en: '',
  };
  const credo = useCredoWords();
  const pageWords = usePageWords();
  const problems = missing(FLOW_KINDS, draft, languages, credo, pageWords).filter(
    (one) => one.kind === kind && one.key === key,
  );
  const problem = problems.find((one) => one.why !== 'actTwice');
  const placeholder = (language: Language) =>
    own ? i18n.getFixedT(language)(`orders.state.${key}`, { defaultValue: stateWord(key) }) : '';
  const single = languages.length === 1 ? languages[0] : null;
  const error = (why: 'name' | 'twice') =>
    problem?.why === why && (why === 'twice' || asked)
      ? why === 'twice'
        ? t('flow.edit.nameTwice', { name: nameOf(kind, key) })
        : t('flow.edit.nameMissing', { kind: t(`flow.kind.${kind}`, { defaultValue: kind }) })
      : undefined;
  // a box is keyed by the request for the cursor, so that a new request puts the cursor in it again
  const box = (label: string, language: Language) => {
    const first = single !== null || language === languages[0];
    return (
      <TextInput
        key={`${focus ?? 'name'}-${language}`}
        label={label}
        maxLength={FLOW_LIMITS.name}
        placeholder={placeholder(language)}
        value={
          single === null ? word[language] : word[single] || word[single === 'vi' ? 'en' : 'vi']
        }
        error={first ? (error('name') ?? error('twice')) : undefined}
        autoFocus={focus !== null && first}
        onBlur={onAsk}
        onChange={(event) => {
          const typed = event.currentTarget.value;
          // one box: typing empties the other language, which the save fills with the same name
          onChange(
            renameStatus(
              FLOW_KINDS,
              draft,
              kind,
              key,
              single === null
                ? { ...word, [language]: typed }
                : { vi: language === 'vi' ? typed : '', en: language === 'en' ? typed : '' },
              { vi: placeholder('vi'), en: placeholder('en') },
            ),
          );
        }}
      />
    );
  };

  // the button's name is asked where a press lands: a stage's own step one of credo's presses lands on, or a step a way leads to
  const pressed = step.how.buttons[0]?.button;
  const offersAct = pressed !== undefined || step.led || step.acted !== null;
  const act = actIn(draft, kind, key);
  const actPlaceholder = (language: Language) =>
    pressed !== undefined
      ? credo(kind, pressed, language, confirmsFirst(draft, kind))
      : step.acted !== null
        ? i18n.getFixedT(language)('orders.outsideDone')
        : i18n.getFixedT(language)('orders.nextTo', {
            status: wordIn(draft.config, kind, key, language) ?? nameOf(kind, key),
          });
  const actBox = (label: string, language: Language) => {
    const first = single !== null || language === languages[0];
    return (
      <TextInput
        key={`act-${language}`}
        label={label}
        maxLength={FLOW_LIMITS.name}
        placeholder={actPlaceholder(language)}
        value={single === null ? act[language] : act[single] || act[single === 'vi' ? 'en' : 'vi']}
        error={
          first && problems.some((one) => one.why === 'actTwice')
            ? t('flow.edit.actTwice', {
                name: [act[languages[0]], act.vi, act.en].find((one) => one.trim() !== '')!.trim(),
              })
            : undefined
        }
        onChange={(event) => {
          const typed = event.currentTarget.value;
          onChange(
            setAct(
              FLOW_KINDS,
              draft,
              kind,
              key,
              single === null
                ? { ...act, [language]: typed }
                : { vi: language === 'vi' ? typed : '', en: language === 'en' ? typed : '' },
              { vi: placeholder('vi'), en: placeholder('en') },
            ),
          );
        }}
      />
    );
  };

  // the path's order, which is how the step cards above read
  const path = flowPath(FLOW_KINDS, config, kind);
  const pathKeys = path.steps.concat(path.exits).map((one) => one.key);
  const others = [...statusStages(FLOW_KINDS, config, kind)]
    .filter(([other, stage]) => stage === step.stage && other !== key)
    .map(([other]) => other)
    .sort((one, two) => pathKeys.indexOf(one) - pathKeys.indexOf(two));
  const ways = config.kinds[kind]?.moves ?? [];
  const goesTo = others.filter((other) => ways.some(([from, to]) => from === key && to === other));
  const comesFrom = others.filter((other) =>
    ways.some(([from, to]) => from === other && to === key),
  );
  const held = others.flatMap((other) => {
    const reason = holds(FLOW_KINDS, draft, kind, key, other);
    return reason === null ? [] : [{ other, reason }];
  });
  const names = (list: readonly string[]) => list.map((one) => nameOf(kind, one)).join(', ');

  const offer = useMemo(() => offered(FLOW_KINDS, draft, kind, key), [draft, kind, key]);
  const link = FLOW_KINDS[kind as keyof typeof FLOW_KINDS].link.kind;
  const ofLink = t(`flow.of.${link}`, { defaultValue: link });
  // a line only where the kinds' declaration gives one answer and what is offered now agrees
  const only =
    offer && declaredRule(FLOW_KINDS, kind, step.stage) !== null && offer.choices.length === 1
      ? offer.choices[0].to
      : null;
  const back = useMemo(() => wayBack(FLOW_KINDS, draft, kind, key), [draft, kind, key]);
  const goods = goodsAllowed(FLOW_KINDS, draft, kind, key);
  const goodsWord = (one: string) => t(`flow.goods.${one}`, { defaultValue: one });
  const shown = startsRule(draft, kind) || choosing;

  return (
    <Stack gap="sm" pt="xs">
      {single !== null ? (
        box(t('flow.edit.name'), single)
      ) : (
        <>
          {box(t('setup.ownNameVi'), 'vi')}
          {box(t('setup.ownNameEn'), 'en')}
        </>
      )}
      {offersAct &&
        (single !== null ? (
          actBox(t('flow.edit.act'), single)
        ) : (
          <>
            {actBox(t('flow.edit.actVi'), 'vi')}
            {actBox(t('flow.edit.actEn'), 'en')}
          </>
        ))}
      {stockKept &&
        goods &&
        (goods.length === 1 ? (
          <Text>{t('flow.edit.goodsFixed', { word: goodsWord(goods[0]) })}</Text>
        ) : (
          <SideSwitch
            label={t('flow.edit.goodsAt')}
            value={goodsOf(FLOW_KINDS, draft, kind, key)!}
            sides={goods.map((one) => ({ value: one, label: goodsWord(one) }))}
            onChange={(one) => onChange(setGoods(FLOW_KINDS, draft, kind, key, one))}
          />
        ))}
      {departments.length > 0 && (
        <Select
          label={t('flow.turn')}
          allowDeselect={false}
          value={departments.find(({ id }) => id === turnIn(draft, kind, key))?.id ?? ''}
          data={[
            { value: '', label: t('flow.turnNone') },
            ...departments.map(({ id, name }) => ({ value: id, label: name })),
          ]}
          onChange={(to) =>
            onChange(
              setTurn(
                FLOW_KINDS,
                draft,
                kind,
                key,
                to || null,
                { vi: placeholder('vi'), en: placeholder('en') },
                (department) => hueOf(departments, department),
              ),
            )
          }
        />
      )}
      {offer && only !== null && (
        <Text>{t('flow.edit.ruleFixed', { kind: ofLink, status: nameOf(link, only) })}</Text>
      )}
      {offer && only === null && shown && (
        <Select
          label={t('flow.edit.rule', { kind: ofLink })}
          allowDeselect={false}
          value={offer.now ?? ''}
          data={offer.choices.map(({ to, circle }) => ({
            value: to ?? '',
            label:
              to === null
                ? t('flow.edit.ruleKeep')
                : circle
                  ? t('flow.edit.ruleCircle', { name: nameOf(link, to) })
                  : nameOf(link, to),
            disabled: circle,
          }))}
          onChange={(to) => onChange(setRule(FLOW_KINDS, draft, kind, key, to || null))}
        />
      )}
      {offer && only === null && !shown && (
        <div>
          <ActionButton meaning="quiet" onClick={() => setChoosing(true)}>
            {t('flow.edit.ruleOpen', { kind: ofLink })}
          </ActionButton>
        </div>
      )}
      {back && (
        <FormMessage
          kind="warning"
          act={
            <ActionButton
              meaning="quiet"
              onClick={() => onChange(setRule(FLOW_KINDS, draft, kind, key, back.to))}
            >
              {t('flow.edit.wayBackMend', {
                link: t(`flow.of.${back.link}`, { defaultValue: back.link }),
                name: nameOf(back.link, back.to),
              })}
            </ActionButton>
          }
        >
          {t('flow.edit.wayBack', {
            kind: t(`flow.of.${kind}`, { defaultValue: kind }),
            link: t(`flow.of.${back.link}`, { defaultValue: back.link }),
            name: nameOf(back.link, back.stays),
          })}
        </FormMessage>
      )}
      {others.length > 0 && (
        <Stack gap="xs">
          <Text>
            {goesTo.length === others.length && comesFrom.length === others.length
              ? t('flow.edit.waysAll', { names: names(others) })
              : t('flow.edit.waysSome', {
                  to: goesTo.length > 0 ? names(goesTo) : t('flow.edit.waysNone'),
                  from: comesFrom.length > 0 ? names(comesFrom) : t('flow.edit.waysNone'),
                })}
          </Text>
          {limiting ? (
            <Stack
              gap="xs"
              role="group"
              aria-label={`${t('flow.edit.limitGroup')}: ${nameOf(kind, key)}`}
            >
              <Text {...TYPE.groupLabel}>{t('flow.edit.limitGroup')}</Text>
              <TickList
                items={others
                  .filter((other) => !held.some((one) => one.other === other))
                  .map((other) => ({
                    key: other,
                    label: nameOf(kind, other),
                    ticked: goesTo.includes(other),
                  }))}
                onChange={(other, ticked) =>
                  onChange(setMove(FLOW_KINDS, draft, kind, key, other, ticked))
                }
                spacing="close"
              />
              {(['rule', 'only'] as const).map((reason) => {
                const list = held.filter((one) => one.reason === reason).map(({ other }) => other);
                return list.length === 0 ? null : (
                  <Text key={reason} {...TYPE.caption}>
                    {t(reason === 'rule' ? 'flow.edit.heldRule' : 'flow.edit.heldOnly', {
                      names: names(list),
                    })}
                  </Text>
                );
              })}
            </Stack>
          ) : (
            <div>
              <ActionButton meaning="quiet" onClick={() => setLimiting(true)}>
                {t('flow.edit.limit')}
              </ActionButton>
            </div>
          )}
        </Stack>
      )}
      {!own && (
        <Group gap="xs">
          {(['up', 'down'] as const).map((way) => (
            <span
              key={way}
              data-focus={`${way}:${rowOf(kind, key)}`}
              style={{ display: 'contents' }}
            >
              <IconAction
                framed
                label={t(`flow.edit.${way}`)}
                disabled={!canMove(FLOW_KINDS, draft, kind, key, way)}
                onClick={() => onMove(way)}
                icon={
                  way === 'up' ? (
                    <IconArrowUp size={ICON_SIZES.field} aria-hidden />
                  ) : (
                    <IconArrowDown size={ICON_SIZES.field} aria-hidden />
                  )
                }
              />
            </span>
          ))}
          <DeleteButton
            name={nameOf(kind, key)}
            label={`${t('setup.remove')} ${nameOf(kind, key)}`}
            word={t('flow.edit.remove')}
            plain={fresh}
            onDelete={onRemove}
          />
        </Group>
      )}
    </Stack>
  );
}

/**
 * A company's statuses changed in place, over the same path the page reads (`FlowPath`): every step where it was, with a
 * pencil, and a "+" after each step of a stage where work goes on, which adds a step exactly there. A step opens in place,
 * one at a time, to its name (one box where the company uses one language, `languages`), where its goods are, where it sends
 * the other kind, the ways a press moves it (every other step of its stage unless limited) and its acts: up, down, remove.
 * It draws the draft with what the check asks for already added, and nothing is saved here: the page holds the draft and its
 * save bar. `request` is the save bar's press, which puts the cursor in a step's name box.
 */
export function FlowEditor({
  draft,
  onChange,
  open,
  onOpen,
  asked = [],
  languages = ['vi', 'en'],
  request = null,
  stored = DEFAULT_FLOW,
  departments = [],
  stockKept = true,
  keys,
}: {
  draft: FlowDraft;
  onChange: (next: FlowDraft) => void;
  /** The status that is open, as `kind/key`, or none. */
  open: string | null;
  onOpen: (row: string | null) => void;
  /** Statuses (as `kind/key`) whose names the person has already left, so that a name missing is said at once. */
  asked?: readonly string[];
  /** The languages the company uses: one name box for one, two for both. */
  languages?: readonly Language[];
  /** Where the cursor goes: a step's name box, asked afresh at each press of the save bar. */
  request?: { row: string } | null;
  /** The config as it was read: whether it kept the goods of a kind decides what the tick and the return to the default say. */
  stored?: FlowConfig;
  /** The company's departments, which a status may name as whose turn it is; none where the page knows none (no choice is then drawn). */
  departments?: readonly TurnDepartment[];
  /** Whether the company keeps stock: where it does not, no tick keeps goods and no status says where they are; what the draft holds of them is kept as it is. */
  stockKept?: boolean;
  /** Each status's key and each colour's code name, for the one who writes the file (the console). */
  keys?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const stateWord = useStateWord();
  const icons = useIconSizes();
  const root = useRef<HTMLDivElement>(null);
  const [said, setSaid] = useState<string[]>([]);
  const [placed, setPlaced] = useState('');
  const [left, setLeft] = useState<readonly string[]>(asked);
  const [focus, setFocus] = useState<{ row: string; n: number } | null>(null);
  const [back, setBack] = useState<{ targets: string[]; n: number } | null>(null);
  const config = useMemo(() => settled(FLOW_KINDS, draft), [draft]);
  const nameOf = (kind: string, key: string) =>
    wordIn(config, kind, key, language) ??
    (draft.fresh.includes(rowOf(kind, key)) ? t('flow.edit.newStatus') : stateWord(key));
  const isDefault = changed(FLOW_KINDS, DEFAULT_FLOW, draft).length === 0;

  // the save bar's press: the cursor goes to that step's name box once it is open (a new request is a new object)
  const [seen, setSeen] = useState(request);
  if (request !== seen) {
    setSeen(request);
    if (request) setFocus({ row: request.row, n: (focus?.n ?? 0) + 1 });
  }
  // after a removal or a move the keyboard stays where it was: the first of the targets that is drawn and on
  useEffect(() => {
    if (!back) return;
    for (const target of back.targets) {
      const found = root.current?.querySelector<HTMLElement>(
        `[data-focus="${target}"] button, button[data-focus="${target}"]`,
      );
      if (found && !found.hasAttribute('disabled')) {
        found.focus();
        return;
      }
    }
  }, [back]);

  const add = (kind: string, stage: string, after: string) => {
    const next = addStatus(FLOW_KINDS, draft, kind, stage, after);
    const id = next.fresh.at(-1)!;
    onChange(next);
    onOpen(id);
    setFocus({ row: id, n: (focus?.n ?? 0) + 1 });
    setSaid([]);
  };
  const remove = (kind: string, key: string) => {
    const was = draft.fresh.includes(rowOf(kind, key));
    const rules = toll(draft, kind, key);
    const stage = statusStages(FLOW_KINDS, config, kind).get(key)!;
    const name = nameOf(kind, key);
    const path = flowPath(FLOW_KINDS, config, kind);
    const all = [...path.steps, ...path.exits];
    const above = all[all.findIndex((step) => step.key === key) - 1];
    setSaid([
      was
        ? t('flow.edit.removedNew', { name })
        : t(rules > 0 ? 'flow.edit.removed' : 'flow.edit.removedPlain', {
            name,
            kind: t(`flow.kind.${kind}`, { defaultValue: kind }),
            to: nameOf(kind, stage),
          }),
    ]);
    onChange(removeStatus(FLOW_KINDS, draft, kind, key));
    onOpen(null);
    setFocus(null);
    // the step above it always stands: a status of the company's is never a stage's first
    setBack({ targets: [`pencil:${rowOf(kind, above.key)}`], n: (back?.n ?? 0) + 1 });
  };
  const move = (kind: string, key: string, way: 'up' | 'down') => {
    const next = moveStatus(FLOW_KINDS, draft, kind, key, way);
    onChange(next);
    const number = flowPath(FLOW_KINDS, settled(FLOW_KINDS, next), kind).steps.find(
      (step) => step.key === key,
    )?.number;
    setPlaced(
      t('flow.edit.placed', {
        name: nameOf(kind, key),
        number,
        kind: t(`flow.kind.${kind}`, { defaultValue: kind }),
      }),
    );
    const id = rowOf(kind, key);
    // a moved row loses the keyboard otherwise: it stays on the button pressed, or on the other where that is now off
    setBack({
      targets: [`${way}:${id}`, `${way === 'up' ? 'down' : 'up'}:${id}`],
      n: (back?.n ?? 0) + 1,
    });
  };

  return (
    <Stack gap="lg" ref={root}>
      <VisuallyHidden role="status" aria-live="polite">
        {placed}
      </VisuallyHidden>
      {said.length > 0 && (
        <FormMessage kind="info" onClose={() => setSaid([])}>
          {said.map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </FormMessage>
      )}
      <div className={classes.cards}>
        {Object.keys(FLOW_KINDS).map((kind) => (
          <FlowPath
            key={kind}
            kind={kind}
            config={stockKept ? config : withoutGoods(config)}
            name={nameOf}
            keys={keys}
            departments={departments}
            fill={{
              head: (
                <>
                  {FLOW_KINDS[kind as keyof typeof FLOW_KINDS].buttons.confirm !== undefined && (
                    <Stack mb="sm">
                      <TickList
                        items={[
                          {
                            key: 'confirmFirst',
                            label: t('flow.confirmFirst'),
                            ticked: confirmsFirst(draft, kind),
                          },
                        ]}
                        onChange={(_, ticked) =>
                          onChange(setConfirmFirst(FLOW_KINDS, draft, kind, ticked))
                        }
                      />
                    </Stack>
                  )}
                  {givenOptions(FLOW_KINDS, draft, kind).length > 0 && (
                    <>
                      {(
                        [
                          ['given', givenIn(draft, kind), setGiven],
                          ['carrierSent', carrierSentIn(draft), setCarrierSent],
                        ] as const
                      ).map(([field, held, set]) => (
                        <Select
                          key={field}
                          mb="sm"
                          label={t(`flow.${field}`)}
                          allowDeselect={false}
                          value={held ?? ''}
                          data={[
                            { value: '', label: t('flow.givenNone') },
                            ...givenOptions(FLOW_KINDS, draft, kind).map((key) => ({
                              value: key,
                              label: nameOf(kind, key),
                            })),
                          ]}
                          onChange={(to) => onChange(set(FLOW_KINDS, draft, kind, to || null))}
                        />
                      ))}
                    </>
                  )}
                  {FLOW_KINDS[kind as keyof typeof FLOW_KINDS].buttons.send !== undefined && (
                    <Stack mb="sm">
                      <TickList
                        items={[
                          {
                            key: 'officeDelivered',
                            label: t('flow.officeDelivered'),
                            ticked: officeDeliversIn(draft, kind),
                          },
                        ]}
                        onChange={(_, ticked) =>
                          onChange(setOfficeDelivered(FLOW_KINDS, draft, kind, ticked))
                        }
                      />
                    </Stack>
                  )}
                  {stockKept && FLOW_KINDS[kind as keyof typeof FLOW_KINDS].goods !== undefined && (
                    <Stack mb="sm">
                      <TickList
                        items={[
                          {
                            key: 'goodsKeep',
                            label: t('flow.edit.goodsKeep'),
                            ticked: keepsGoods(draft, kind),
                          },
                        ]}
                        onChange={(_, on) => {
                          // decided by the config as read: a company that kept none is asked to count the stock each time it turns the keeping on, and is told nothing of giving goods back; one that kept some is told of it once off, and nothing on again
                          const kept = stored.kinds[kind]?.goods !== undefined;
                          onChange(keepGoods(FLOW_KINDS, draft, kind, on));
                          setSaid(
                            on
                              ? kept
                                ? []
                                : [t('flow.edit.goodsOn')]
                              : kept
                                ? [t('flow.edit.goodsOff')]
                                : [],
                          );
                        }}
                      />
                    </Stack>
                  )}
                </>
              ),
              picker: (step) => (
                <ColourPicker
                  keys={keys}
                  value={stepColour(FLOW_KINDS, config, kind, step.key)}
                  name={nameOf(kind, step.key)}
                  onChange={(colour) => {
                    const own = Object.hasOwn(
                      FLOW_KINDS[kind as keyof typeof FLOW_KINDS].stands,
                      step.key,
                    );
                    const credo = (to: Language) =>
                      own
                        ? i18n.getFixedT(to)(`orders.state.${step.key}`, {
                            defaultValue: stateWord(step.key),
                          })
                        : '';
                    onChange(
                      setColour(FLOW_KINDS, draft, kind, step.key, colour, {
                        vi: credo('vi'),
                        en: credo('en'),
                      }),
                    );
                  }}
                />
              ),
              aside: (step) => {
                const id = rowOf(kind, step.key);
                return (
                  <>
                    {draft.fresh.includes(id) && <Tag>{t('flow.edit.newMark')}</Tag>}
                    <span data-focus={`pencil:${id}`} style={{ display: 'contents' }}>
                      <IconAction
                        label={t('setup.edit', { name: nameOf(kind, step.key) })}
                        expanded={open === id}
                        icon={<IconPencil size={ICON_SIZES.field} aria-hidden />}
                        onClick={() => {
                          setFocus(null);
                          onOpen(open === id ? null : id);
                        }}
                      />
                    </span>
                  </>
                );
              },
              panel: (step) => {
                const id = rowOf(kind, step.key);
                return open === id ? (
                  <div role="group" aria-label={t('setup.edit', { name: nameOf(kind, step.key) })}>
                    <StatusPanel
                      draft={draft}
                      config={config}
                      kind={kind}
                      step={step}
                      languages={languages}
                      nameOf={nameOf}
                      asked={left.includes(id)}
                      focus={focus?.row === id ? focus.n : null}
                      onAsk={() => setLeft((was) => [...new Set([...was, id])])}
                      onChange={onChange}
                      onMove={(way) => move(kind, step.key, way)}
                      onRemove={() => remove(kind, step.key)}
                      departments={departments}
                      stockKept={stockKept}
                    />
                  </div>
                ) : null;
              },
              after: (step) =>
                canAdd(FLOW_KINDS, draft, kind, step.stage) ? (
                  <IconAction
                    label={t('flow.edit.add', { name: nameOf(kind, step.key) })}
                    onClick={() => add(kind, step.stage, step.key)}
                    icon={
                      <span className={classes.ring} aria-hidden>
                        <IconPlus size={icons.inline} />
                      </span>
                    }
                  />
                ) : null,
            }}
          />
        ))}
      </div>
      {!isDefault && (
        <div>
          <ActionButton
            meaning="other"
            onClick={() => {
              onChange(toDefault(draft));
              onOpen(null);
              const lines = [
                Object.keys(FLOW_KINDS).some(
                  (kind) =>
                    stockKept && keepsGoods(draft, kind) && stored.kinds[kind]?.goods !== undefined,
                )
                  ? t('flow.edit.goodsOff')
                  : null,
                hasOwnStatuses(FLOW_KINDS, draft) ? t('flow.edit.defaultOwn') : null,
              ].filter((one): one is string => one !== null);
              setSaid(lines);
            }}
          >
            {t('flow.edit.default')}
          </ActionButton>
        </div>
      )}
    </Stack>
  );
}
