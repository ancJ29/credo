import {
  checkFlowMeaning,
  BARE_FLOW,
  DEFAULT_FLOW,
  type FlowColour,
  type FlowConfig,
  FLOW_LIMITS,
  type FlowKinds,
  GOODS,
  type GoodsWord,
  type Language,
  actedLanding,
  pressesLanding,
  statusStages,
  statusTurn,
} from '@credo/shared';
import { optionValueFor } from './optionValue';

type KindConfig = FlowConfig['kinds'][string];
type Rule = FlowConfig['rules'][number];
type Way = [string, string];

/** What a person has chosen on the page: the config itself, the statuses made here (as `kind/key`, under a stand-in key until the save) and the saved ones removed here. What the page adds on its own is worked out at each draw (`settled`), never stored in the draft. */
export type FlowDraft = {
  config: FlowConfig;
  fresh: string[];
  gone: string[];
  /** A kind's table of goods put aside where the keeping was turned off, as it was shown, so that turning it on gives it back (`kind` to table). */
  aside?: Record<string, Record<string, string>>;
};

/** What only a person can give, and at which status: a name, a name no other status of the kind has, or a button name no other step's button has (credo's own buttons' words counted as they are shown). */
export type Missing = { kind: string; key: string; why: 'name' | 'twice' | 'actTwice' };

/** A bound of the check the draft is over. */
export type Over = {
  what: 'statuses' | 'moves' | 'rules';
  kind: string;
  max: number;
  count: number;
};

/** Where one status of a kind may send its linked record: a status of the other kind (`null`: it stays), or a way that closes a circle (shown greyed). */
export type Choice = { to: string | null; circle: boolean };

const NOTHING: KindConfig = { statuses: [], moves: [] };
const kindOf = (config: FlowConfig, kind: string): KindConfig => config.kinds[kind] ?? NOTHING;
const withKind = (
  config: FlowConfig,
  kind: string,
  change: (one: KindConfig) => KindConfig,
): FlowConfig => ({
  ...config,
  kinds: { ...config.kinds, [kind]: change(kindOf(config, kind)) },
});
const isOwn = (kinds: FlowKinds, kind: string, key: string) =>
  Object.hasOwn(kinds[kind]?.stands ?? {}, key);
const without = <T>(table: Record<string, T>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(table).filter(([one]) => one !== key));
const hasWay = (moves: readonly Way[], from: string, to: string) =>
  moves.some(([one, two]) => one === from && two === to);

/** The statuses of a stage in the path's order: the stage's own first (a button lands there), then the company's in the config's own list. */
const stageOrder = (kinds: FlowKinds, config: FlowConfig, kind: string, stage: string) => [
  stage,
  ...kindOf(config, kind)
    .statuses.filter((one) => one.stage === stage && one.key !== stage)
    .map(({ key }) => key),
];

/** The draft of a config as it was read: nothing made, nothing removed. A second language that only repeats the first opens empty (the save fills it again), so that renaming the first renames both. */
export function draftOf(config: FlowConfig): FlowDraft {
  const repeatsWord = ({ word }: KindConfig['statuses'][number]) => word.en === word.vi;
  const repeatsAct = ({ act }: KindConfig['statuses'][number]) =>
    act !== undefined && act.en === act.vi;
  const same = Object.values(config.kinds).every(
    ({ statuses }) => !statuses.some((status) => repeatsWord(status) || repeatsAct(status)),
  );
  return {
    config: same
      ? config
      : {
          ...config,
          kinds: Object.fromEntries(
            Object.entries(config.kinds).map(([kind, one]) => [
              kind,
              {
                ...one,
                statuses: one.statuses.map((status) => ({
                  ...status,
                  ...(repeatsWord(status) ? { word: { ...status.word, en: '' } } : {}),
                  ...(repeatsAct(status) ? { act: { ...status.act!, en: '' } } : {}),
                })),
              },
            ]),
          ),
        },
    fresh: [],
    gone: [],
  };
}

/** Whether the draft holds a status the company made (not a stage's own word): records standing at it read as their stage's own once it is gone. */
export const hasOwnStatuses = (kinds: FlowKinds, draft: FlowDraft) =>
  Object.entries(draft.config.kinds).some(
    ([kind, one]) => kinds[kind] && one.statuses.some(({ key }) => !isOwn(kinds, kind, key)),
  );

/** Whether a status may be added in a stage of a kind: a stage where work goes on, the kind holding fewer than the most. */
export function canAdd(kinds: FlowKinds, draft: FlowDraft, kind: string, stage: string) {
  const one = kinds[kind];
  return (
    one !== undefined &&
    Object.hasOwn(one.stands, stage) &&
    !one.ends.includes(stage) &&
    kindOf(draft.config, kind).statuses.length < FLOW_LIMITS.statuses
  );
}

/** A status added in a stage under a stand-in key, right after `after` (a status of that stage; none: at the foot), with a way to and from every other status of its stage, so that a wrong press can always be undone and a company that wants less limits it. */
export function addStatus(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  stage: string,
  after?: string,
) {
  if (!canAdd(kinds, draft, kind, stage)) return draft;
  const held = new Set([
    ...Object.keys(kinds[kind].stands),
    ...kindOf(draft.config, kind).statuses.map(({ key }) => key),
    ...draft.gone
      .filter((one) => one.startsWith(`${kind}/`))
      .map((one) => one.slice(kind.length + 1)),
  ]);
  let at = 1;
  while (held.has(`new-${at}`)) at += 1;
  const key = `new-${at}`;
  const said = goodsWordAt(kinds, draft.config, kind, stage);
  const here = stageOrder(kinds, draft.config, kind, stage);
  // the status that follows the new one in its stage, if any: the new one is listed just before it
  const place = after === undefined ? -1 : here.indexOf(after);
  const next = place < 0 ? undefined : here[place + 1];
  return {
    ...draft,
    config: withKind(draft.config, kind, (one) => {
      const made = { key, stage, word: { vi: '', en: '' } };
      const listed =
        next === undefined ? -1 : one.statuses.findIndex((other) => other.key === next);
      return {
        ...one,
        statuses:
          listed < 0
            ? [...one.statuses, made]
            : [...one.statuses.slice(0, listed), made, ...one.statuses.slice(listed)],
        moves: [
          ...one.moves,
          ...here.flatMap((other): Way[] => [
            [other, key],
            [key, other],
          ]),
        ],
        ...(one.goods && said !== null ? { goods: { ...one.goods, [key]: said } } : {}),
      };
    }),
    fresh: [...draft.fresh, `${kind}/${key}`],
  };
}

/** The neighbour a status trades places with, going up or down: one of the company's own statuses of the same stage. None for a stage's own status (it stands first and stays), or at the end of its room. */
function neighbour(
  kinds: FlowKinds,
  config: FlowConfig,
  kind: string,
  key: string,
  way: 'up' | 'down',
): string | null {
  if (isOwn(kinds, kind, key)) return null;
  const was = kindOf(config, kind).statuses.find((one) => one.key === key);
  if (!was) return null;
  const room = stageOrder(kinds, config, kind, was.stage).slice(1);
  return room[room.indexOf(key) + (way === 'up' ? -1 : 1)] ?? null;
}

/** Whether a status may be moved up or down in its stage: not a stage's own status, not past the end of its room. */
export const canMove = (
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  key: string,
  way: 'up' | 'down',
) => neighbour(kinds, draft.config, kind, key, way) !== null;

/** A status traded with the neighbour above or below it in its stage; the config's own list is the order, and the stage's own status stays first. */
export function moveStatus(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  key: string,
  way: 'up' | 'down',
) {
  const other = neighbour(kinds, draft.config, kind, key, way);
  if (other === null) return draft;
  return {
    ...draft,
    config: withKind(draft.config, kind, (one) => ({
      ...one,
      statuses: one.statuses.map((status) =>
        status.key === key
          ? one.statuses.find((their) => their.key === other)!
          : status.key === other
            ? one.statuses.find((their) => their.key === key)!
            : status,
      ),
    })),
  };
}

/** A status's word changed, as typed (a language may be left empty: `sent` mends it). A stage's own status is listed only while it has a word; with both boxes empty credo's word is back. */
export function renameStatus(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  key: string,
  word: { vi: string; en: string },
  fallback?: { vi: string; en: string },
) {
  const statuses = kindOf(draft.config, kind).statuses;
  const was = statuses.find((one) => one.key === key);
  const own = isOwn(kinds, kind, key);
  if (!was && !own) return draft;
  const blank = word.vi === '' && word.en === '';
  if (!was && blank) return draft;
  // a stage's own status that names a turn, a colour, an icon, an act or a button colour stays listed with credo's word (`fallback`, the stage's own in both languages) where both boxes are emptied
  const kept = own && blank && heldBesideWord(was) ? fallback : undefined;
  return {
    ...draft,
    config: withKind(draft.config, kind, (one) => ({
      ...one,
      statuses: !was
        ? [...one.statuses, { key, stage: key, word }]
        : own && blank && kept === undefined
          ? one.statuses.filter((other) => other.key !== key)
          : one.statuses.map((other) =>
              other.key === key ? { ...other, word: kept ?? word } : other,
            ),
    })),
  };
}

type Status = KindConfig['statuses'][number];
/** Whether a status holds anything of the company's besides its word: a turn, a colour, an icon, the act of its button or the colour of that button. A stage's own status is listed only while it holds a word or this. */
const heldBesideWord = (status: Status | undefined) =>
  status !== undefined &&
  (status.turn !== undefined ||
    status.colour !== undefined ||
    status.icon !== undefined ||
    status.act !== undefined ||
    status.actColour !== undefined);
/** Whether a stage's own status holds nothing but credo's own word (`fallback`) and so is unlisted. */
const bare = (status: Status | undefined, fallback: { vi: string; en: string }) =>
  status !== undefined &&
  status.word.vi === fallback.vi &&
  status.word.en === fallback.en &&
  !heldBesideWord(status);

/** The department whose turn it is at a status of the draft, none where none. */
export const turnIn = (draft: FlowDraft, kind: string, key: string) =>
  statusTurn(draft.config, kind, key);

/** A status's turn set to a department's id, or to none (`null`). A stage's own status that names a turn is listed with `fallback`, credo's own word in both languages, which a company that keeps no word of its own for it says; where the turn is taken off and nothing else of the company's is left on it, it is unlisted again. The step takes the department's hue (`hueOf`, a department's id to its hue, none where it has none) as its colour, but only where it has no colour of its own or still has the hue of the department it had before; a colour picked by hand stays. */
export function setTurn(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  key: string,
  turn: string | null,
  fallback: { vi: string; en: string },
  hueOf: (department: string) => FlowColour | undefined = () => undefined,
) {
  const was = kindOf(draft.config, kind).statuses.find((one) => one.key === key);
  const own = isOwn(kinds, kind, key);
  if (!was && (!own || turn === null)) return draft;
  const before = was?.turn === undefined ? undefined : hueOf(was.turn);
  const hue = turn === null ? undefined : hueOf(turn);
  const follows = was?.colour === undefined || was.colour === before;
  const turned = (status: Status): Status => {
    const { turn: _was, colour: _hue, ...rest } = status;
    const colour = follows ? hue : status.colour;
    return {
      ...rest,
      ...(turn === null ? {} : { turn }),
      ...(colour === undefined ? {} : { colour }),
    };
  };
  const unlisted = turn === null && own && bare(was && turned(was), fallback);
  return {
    ...draft,
    config: withKind(draft.config, kind, (one) => ({
      ...one,
      statuses: !was
        ? [
            ...one.statuses,
            {
              key,
              stage: key,
              word: fallback,
              turn: turn as string,
              ...(hue === undefined ? {} : { colour: hue }),
            },
          ]
        : unlisted
          ? one.statuses.filter((other) => other.key !== key)
          : one.statuses.map((other) => (other.key === key ? turned(other) : other)),
    })),
  };
}

/** The colour a status of the draft is given, none where none (its stage's colour stands). */
export const colourIn = (draft: FlowDraft, kind: string, key: string) =>
  kindOf(draft.config, kind).statuses.find((one) => one.key === key)?.colour;

/** A status's colour set to a name of the thirteen, or to none (`null`: its stage's colour). A stage's own status that is given a colour is listed with `fallback`, credo's own word in both languages; where the colour is taken off and nothing else of the company's is left on it, it is unlisted again. */
export function setColour(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  key: string,
  colour: FlowColour | null,
  fallback: { vi: string; en: string },
) {
  const was = kindOf(draft.config, kind).statuses.find((one) => one.key === key);
  const own = isOwn(kinds, kind, key);
  if (!was && (!own || colour === null)) return draft;
  const coloured = (status: Status): Status => {
    const { colour: _was, ...rest } = status;
    return colour === null ? rest : { ...rest, colour };
  };
  const unlisted = colour === null && own && bare(was && coloured(was), fallback);
  return {
    ...draft,
    config: withKind(draft.config, kind, (one) => ({
      ...one,
      statuses: !was
        ? [...one.statuses, { key, stage: key, word: fallback, colour: colour as FlowColour }]
        : unlisted
          ? one.statuses.filter((other) => other.key !== key)
          : one.statuses.map((other) => (other.key === key ? coloured(other) : other)),
    })),
  };
}

/** The act of a status's button as typed, in both languages: empty where it names none. */
export const actIn = (draft: FlowDraft, kind: string, key: string) =>
  kindOf(draft.config, kind).statuses.find((one) => one.key === key)?.act ?? { vi: '', en: '' };

/** The colour a status's button is given in the draft, none where none (the page's look stands). */
export const actColourIn = (draft: FlowDraft, kind: string, key: string) =>
  kindOf(draft.config, kind).statuses.find((one) => one.key === key)?.actColour;

/** A status's button colour set to a name of the thirteen, or to none (`null`: the page's look). A stage's own status that is given one is listed with `fallback`, credo's own word in both languages; where the colour is taken off and nothing else of the company's is left on it, it is unlisted again. It never follows the status's colour or its turn. */
export function setActColour(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  key: string,
  actColour: FlowColour | null,
  fallback: { vi: string; en: string },
) {
  const was = kindOf(draft.config, kind).statuses.find((one) => one.key === key);
  const own = isOwn(kinds, kind, key);
  if (!was && (!own || actColour === null)) return draft;
  const coloured = (status: Status): Status => {
    const { actColour: _was, ...rest } = status;
    return actColour === null ? rest : { ...rest, actColour };
  };
  const unlisted = actColour === null && own && bare(was && coloured(was), fallback);
  return {
    ...draft,
    config: withKind(draft.config, kind, (one) => ({
      ...one,
      statuses: !was
        ? [...one.statuses, { key, stage: key, word: fallback, actColour: actColour as FlowColour }]
        : unlisted
          ? one.statuses.filter((other) => other.key !== key)
          : one.statuses.map((other) => (other.key === key ? coloured(other) : other)),
    })),
  };
}

/** A status's act set as typed (a language may be left empty: `sent` mends it); with both boxes empty the status names none. A stage's own status that is given an act is listed with `fallback`, credo's own word in both languages; where the act is taken off and nothing else of the company's is left on it, it is unlisted again. */
export function setAct(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  key: string,
  act: { vi: string; en: string },
  fallback: { vi: string; en: string },
) {
  const was = kindOf(draft.config, kind).statuses.find((one) => one.key === key);
  const own = isOwn(kinds, kind, key);
  const blank = act.vi.trim() === '' && act.en.trim() === '';
  if (!was && (!own || blank)) return draft;
  const acted = (status: Status): Status => {
    const { act: _was, ...rest } = status;
    return blank ? rest : { ...rest, act };
  };
  const unlisted = blank && own && bare(was && acted(was), fallback);
  return {
    ...draft,
    config: withKind(draft.config, kind, (one) => ({
      ...one,
      statuses: !was
        ? [...one.statuses, { key, stage: key, word: fallback, act }]
        : unlisted
          ? one.statuses.filter((other) => other.key !== key)
          : one.statuses.map((other) => (other.key === key ? acted(other) : other)),
    })),
  };
}

/** A status of the company's own taken away with its ways, its own rule and the rules that lead to it. A rule of a finished status that led to it is sent to its stage's own, which is how the removed one reads; where that leaves a status nothing reaches, `settled` gives it a way. */
export function removeStatus(kinds: FlowKinds, draft: FlowDraft, kind: string, key: string) {
  const was = kindOf(draft.config, kind).statuses.find((one) => one.key === key);
  if (!was || isOwn(kinds, kind, key)) return draft;
  const rules = draft.config.rules.flatMap((rule): Rule[] => {
    if (rule.when.kind === kind && rule.when.status === key) return [];
    if (rule.then.link !== kind || rule.then.status !== key) return [rule];
    if (!kinds[rule.when.kind]) return [rule];
    const stage = statusStages(kinds, draft.config, rule.when.kind).get(rule.when.status);
    return stage !== undefined && kinds[rule.when.kind].ends.includes(stage)
      ? [{ ...rule, then: { ...rule.then, status: was.stage } }]
      : [];
  });
  const fresh = draft.fresh.includes(`${kind}/${key}`);
  return {
    ...draft,
    config: {
      ...withKind(draft.config, kind, ({ given, ...one }) => ({
        ...one,
        statuses: one.statuses.filter((other) => other.key !== key),
        moves: one.moves.filter(([from, to]) => from !== key && to !== key),
        ...(one.goods ? { goods: without(one.goods, key) } : {}),
        // a give that landed on it lands nowhere now
        ...(given === undefined || given === key ? {} : { given }),
      })),
      rules,
    },
    fresh: draft.fresh.filter((one) => one !== `${kind}/${key}`),
    gone: fresh ? draft.gone : [...draft.gone, `${kind}/${key}`],
    ...(draft.aside?.[kind]
      ? { aside: { ...draft.aside, [kind]: without(draft.aside[kind], key) } }
      : {}),
  };
}

/** How many rules taking a status away takes with it: those that name it as the cause or as the target. */
export function toll(draft: FlowDraft, kind: string, key: string) {
  return draft.config.rules.filter(
    ({ when, then }) =>
      (when.kind === kind && when.status === key) || (then.link === kind && then.status === key),
  ).length;
}

/** A way between two statuses of one stage ticked or unticked; a pair of another stage is no way. */
export function setMove(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  from: string,
  to: string,
  on: boolean,
) {
  const stages = statusStages(kinds, draft.config, kind);
  const there = hasWay(kindOf(draft.config, kind).moves, from, to);
  if (
    from === to ||
    stages.get(from) === undefined ||
    stages.get(from) !== stages.get(to) ||
    there === on
  ) {
    return draft;
  }
  return {
    ...draft,
    config: withKind(draft.config, kind, (one) => ({
      ...one,
      moves: on
        ? [...one.moves, [from, to]]
        : one.moves.filter(([before, after]) => before !== from || after !== to),
    })),
  };
}

/** Where a status sends the linked record when it is reached: a status of the linked kind, or `null` for no rule. A rule already there keeps its key. */
export function setRule(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  status: string,
  to: string | null,
) {
  const link = kinds[kind]?.link.kind;
  if (link === undefined) return draft;
  if (to !== null && !statusStages(kinds, draft.config, link).has(to)) return draft;
  const here = (rule: Rule) => rule.when.kind === kind && rule.when.status === status;
  const rules = draft.config.rules;
  const at = rules.findIndex(here);
  const rest = rules.filter((rule) => !here(rule));
  if (to === null) return { ...draft, config: { ...draft.config, rules: rest } };
  const keys = new Set(rules.map(({ key }) => key));
  let number = 1;
  while (keys.has(`rule-${number}`)) number += 1;
  const old = rules[at] as Rule | undefined;
  const next: Rule = {
    ...old,
    key: old?.key ?? `rule-${number}`,
    when: { ...old?.when, kind, status },
    then: { ...old?.then, link, status: to },
  };
  rest.splice(at < 0 ? rest.length : Math.min(at, rest.length), 0, next);
  return { ...draft, config: { ...draft.config, rules: rest } };
}

/** The default, as the draft's whole; every status key held or removed so far stays out of the keys made later. */
export function toDefault(draft: FlowDraft): FlowDraft {
  const held = Object.entries(draft.config.kinds).flatMap(([kind, { statuses }]) =>
    statuses.map(({ key }) => `${kind}/${key}`).filter((one) => !draft.fresh.includes(one)),
  );
  return { config: DEFAULT_FLOW, fresh: [], gone: [...new Set([...draft.gone, ...held])] };
}

/** The ways the rules ask for, as kind, from, to: into the stage a rule's record stands in, a way from each other status of that stage. */
function ruleWays(kinds: FlowKinds, config: FlowConfig): [string, string, string][] {
  return config.rules.flatMap(({ when, then }) => {
    if (!kinds[when.kind] || !kinds[then.link]) return [];
    const held = statusStages(kinds, config, then.link);
    const from = statusStages(kinds, config, when.kind).get(when.status);
    const stands = from === undefined ? null : kinds[when.kind].stands[from];
    if (stands === null || held.get(then.status) !== stands) return [];
    return [...held]
      .filter(([other, stage]) => stage === stands && other !== then.status)
      .map(([other]): [string, string, string] => [then.link, other, then.status]);
  });
}

/** The draft with every way the check asks for: into the stage a rule's record stands in, a way from each other status of that stage, and for a status nothing reaches a way from its stage's own, one at a time. What the page draws and compares. */
export function settled(kinds: FlowKinds, draft: FlowDraft): FlowConfig {
  const { config } = draft;
  const added: Record<string, Way[]> = {};
  const movesOf = (kind: string) => [...kindOf(config, kind).moves, ...(added[kind] ?? [])];
  const add = (kind: string, from: string, to: string) => {
    if (!hasWay(movesOf(kind), from, to)) added[kind] = [...(added[kind] ?? []), [from, to]];
  };
  for (const [kind, from, to] of ruleWays(kinds, config)) add(kind, from, to);
  for (const kind of Object.keys(config.kinds)) {
    if (!kinds[kind]) continue;
    for (const [key, stage] of statusStages(kinds, config, kind)) {
      const reached = new Set([stage]);
      for (let grew = true; grew;) {
        grew = false;
        for (const [from, to] of movesOf(kind)) {
          if (reached.has(from) && !reached.has(to)) {
            reached.add(to);
            grew = true;
          }
        }
      }
      if (!reached.has(key)) add(kind, stage, key);
    }
  }
  const grown = Object.fromEntries(
    Object.keys(added).map((kind) => [kind, { ...kindOf(config, kind), moves: movesOf(kind) }]),
  );
  return withGoodsSaid(
    kinds,
    Object.keys(grown).length === 0 ? config : { ...config, kinds: { ...config.kinds, ...grown } },
  );
}

/** The first word a stage allows that does something to the goods (set aside, taken out), else its first. */
const doing = (allowed: readonly GoodsWord[]): GoodsWord =>
  allowed.find((word) => GOODS[word].hand !== 0 || GOODS[word].held !== 0) ?? allowed[0];

/** The word a status of a stage takes where it has none: the stage's own word where that is allowed, else the first that does something; `null` where the stage holds no goods. */
function goodsWordAt(
  kinds: FlowKinds,
  config: FlowConfig,
  kind: string,
  stage: string,
): GoodsWord | null {
  const allowed = kinds[kind]?.goods?.at[stage];
  if (!allowed) return null;
  const own = kindOf(config, kind).goods?.[stage] as GoodsWord | undefined;
  return own !== undefined && allowed.includes(own) ? own : doing(allowed);
}

/** Where a kind's goods are said, a word for each status of a stage that holds goods: a status with none (one made here) takes its stage's own word where that is allowed, else the first that does something. A kind whose company keeps no table is left as it is. */
function withGoodsSaid(kinds: FlowKinds, config: FlowConfig): FlowConfig {
  let out = config;
  for (const [kind, one] of Object.entries(config.kinds)) {
    const at = kinds[kind]?.goods?.at;
    if (!at || !one.goods) continue;
    const table = { ...one.goods };
    for (const [key, stage] of statusStages(kinds, config, kind)) {
      if (!at[stage] || Object.hasOwn(table, key)) continue;
      table[key] = goodsWordAt(kinds, config, kind, stage)!;
    }
    if (Object.keys(table).length !== Object.keys(one.goods).length) {
      out = { ...out, kinds: { ...out.kinds, [kind]: { ...one, goods: table } } };
    }
  }
  return out;
}

/** Whether the company keeps the goods of a kind's records: a table of words is held. */
export const keepsGoods = (draft: FlowDraft, kind: string) =>
  draft.config.kinds[kind]?.goods !== undefined;

/** The words a status may place the goods at, the engine's own list for its stage; none where the kind holds no goods, the company keeps no table, or the stage allows none. */
export function goodsAllowed(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  status: string,
): readonly GoodsWord[] | null {
  const stage = statusStages(kinds, draft.config, kind).get(status);
  const allowed = stage === undefined ? undefined : kinds[kind]?.goods?.at[stage];
  return allowed && keepsGoods(draft, kind) ? allowed : null;
}

/** Where the goods are at a status once the page has said every word: the draft's own word, or the one a status with none takes. `null` where no word is placed there. */
export function goodsOf(kinds: FlowKinds, draft: FlowDraft, kind: string, status: string) {
  return settled(kinds, draft).kinds[kind]?.goods?.[status] ?? null;
}

/** Keeping the goods turned on or off. Off, the table goes aside as it was shown; on, it comes back: each status it names that is still there keeps its word, any other takes the first word of its stage that does something (set aside, taken out where the stage is finished). With none put aside (a company that never kept goods, or the default between) every status takes that first word. */
export function keepGoods(kinds: FlowKinds, draft: FlowDraft, kind: string, on: boolean) {
  const at = kinds[kind]?.goods?.at;
  if (!at || keepsGoods(draft, kind) === on) return draft;
  if (!on) {
    const shown = settled(kinds, draft).kinds[kind].goods!;
    return {
      ...draft,
      config: withKind(draft.config, kind, ({ goods: _table, ...rest }) => rest),
      aside: { ...draft.aside, [kind]: shown },
    };
  }
  const back = draft.aside?.[kind] ?? {};
  const table: Record<string, string> = {};
  for (const [key, stage] of statusStages(kinds, draft.config, kind)) {
    if (Object.hasOwn(back, key)) table[key] = back[key];
    else if (at[stage]) table[key] = doing(at[stage]);
  }
  const { [kind]: _used, ...aside } = draft.aside ?? {};
  return {
    ...draft,
    config: withKind(draft.config, kind, (one) => ({ ...one, goods: table })),
    aside,
  };
}

/** Whether the company confirms a kind's records first (orders: the confirm sets the goods aside and a driver and a day are chosen later). */
export const confirmsFirst = (draft: FlowDraft, kind: string) =>
  kindOf(draft.config, kind).confirmFirst === true;

/** Confirming first turned on or off for a kind that has a confirm button; any other kind changes nothing. Off, the field is left out, as a company that never set it is. */
export function setConfirmFirst(kinds: FlowKinds, draft: FlowDraft, kind: string, on: boolean) {
  if (!kinds[kind]?.buttons.confirm) return draft;
  return {
    ...draft,
    config: withKind(draft.config, kind, ({ confirmFirst: _was, ...rest }) =>
      on ? { ...rest, confirmFirst: true as const } : rest,
    ),
  };
}

/** Whether the company lets the office report a waiting delivery note delivered in its driver's place. */
export const officeDeliversIn = (draft: FlowDraft, kind: string) =>
  kindOf(draft.config, kind).officeDelivered === true;

/** The office's report of a delivery turned on or off for a kind whose orders are sent to a driver; any other kind changes nothing. Off, the field is left out, as a company that never set it is. */
export function setOfficeDelivered(kinds: FlowKinds, draft: FlowDraft, kind: string, on: boolean) {
  if (!kinds[kind]?.buttons.send) return draft;
  return {
    ...draft,
    config: withKind(draft.config, kind, ({ officeDelivered: _was, ...rest }) =>
      on ? { ...rest, officeDelivered: true as const } : rest,
    ),
  };
}

/** The status a give lands a kind's orders on, or none. */
export const givenIn = (draft: FlowDraft, kind: string) => kindOf(draft.config, kind).given;

/** The statuses a give may land on: the company's own listed ones of the stage the kind's send keeps its records in. None where the kind has no send. */
export function givenOptions(kinds: FlowKinds, draft: FlowDraft, kind: string): string[] {
  const stage = kinds[kind]?.buttons.send?.to;
  return kindOf(draft.config, kind)
    .statuses.filter((one) => one.stage === stage)
    .map(({ key }) => key);
}

/** The give's landing set to a status of the options, or taken off with none; any other status, or a kind with no send, changes nothing. Off, the field is left out, as a company that never set it is. */
export function setGiven(kinds: FlowKinds, draft: FlowDraft, kind: string, to: string | null) {
  if (to !== null && !givenOptions(kinds, draft, kind).includes(to)) return draft;
  if (to === null && givenIn(draft, kind) === undefined) return draft;
  return {
    ...draft,
    config: withKind(draft.config, kind, ({ given: _was, ...rest }) =>
      to === null ? rest : { ...rest, given: to },
    ),
  };
}

/** A status's goods placed at a word its stage allows; any other word, or a kind that keeps none, changes nothing. */
export function setGoods(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  status: string,
  word: string,
) {
  const allowed = goodsAllowed(kinds, draft, kind, status);
  if (!allowed || !allowed.includes(word as GoodsWord)) return draft;
  return {
    ...draft,
    config: withKind(draft.config, kind, (one) => ({
      ...one,
      goods: { ...one.goods, [status]: word },
    })),
  };
}

/** A word as it is sent: trimmed, a language left empty taking the other's. */
const mended = (word: { vi: string; en: string }) => ({
  ...word,
  vi: word.vi.trim() || word.en.trim(),
  en: word.en.trim() || word.vi.trim(),
});
const sameName = (one: string, other: string) => one.toLowerCase() === other.toLowerCase();

/** The words a page says besides credo's presses: the sends of a confirmed order (`sends`, in both languages) and a led step's default button, “Chuyển sang” and its name (`next`). */
export type PageWords = {
  sends: (kind: string) => { vi: string; en: string }[];
  next: (name: string, language: Language) => string;
};
const NO_PAGE_WORDS: PageWords = { sends: () => [], next: () => '' };

/** What the person has still to give: every status of the company's with no name, a name another status of the kind already has (two equal buttons could not be told apart), and a button name that another button of the kind says as it is shown: another step's act, or the words of credo's press (`credo`: the page's words for the press of a kind's button in a language, said where the company confirms first or not) at a stage's own step that names no act. Only the languages the page shows are compared: a name the company never reads is no reason to refuse. */
export function missing(
  kinds: FlowKinds,
  draft: FlowDraft,
  languages: readonly Language[] = ['vi', 'en'],
  credo: (kind: string, button: string, language: Language, alone: boolean) => string = () => '',
  page: PageWords = NO_PAGE_WORDS,
): Missing[] {
  return Object.entries(draft.config.kinds).flatMap(([kind, { statuses }]) => {
    if (!kinds[kind]) return [];
    const names = statuses.flatMap(({ key, word }, at): Missing[] => {
      const one = mended(word);
      if (languages.every((language) => one[language] === '')) {
        return [{ kind, key, why: 'name' }];
      }
      const twice = statuses.slice(0, at).some((other) => {
        const them = mended(other.word);
        return languages.some((language) => sameName(them[language], one[language]));
      });
      return twice ? [{ kind, key, why: 'twice' }] : [];
    });
    // the buttons as they are shown: credo's words at a stage's own step no act is named for, then each act
    const alone = confirmsFirst(draft, kind);
    const shown = Object.keys(kinds[kind].stands).flatMap((stage) => {
      const [button] = pressesLanding(kinds, kind, stage);
      return button === undefined || statuses.some(({ key, act }) => key === stage && act)
        ? []
        : [{ vi: credo(kind, button, 'vi', alone), en: credo(kind, button, 'en', alone) }];
    });
    const sends = page.sends(kind);
    // an act is shown where a press lands: a stage's own step one of credo's presses lands on, or a step a way leads to
    const moves = settled(kinds, draft).kinds[kind].moves;
    const drawn = statuses.filter(
      ({ key, act }) =>
        act &&
        (moves.some(([, to]) => to === key) ||
          pressesLanding(kinds, kind, key).length > 0 ||
          actedLanding(kinds, kind, key).length > 0),
    );
    // a led step with no act of its own says “Chuyển sang” and its name
    const ledDefaults = statuses
      .filter(
        ({ key, act }) =>
          !act &&
          moves.some(([, to]) => to === key) &&
          pressesLanding(kinds, kind, key).length === 0 &&
          actedLanding(kinds, kind, key).length === 0,
      )
      .map(({ word }) => {
        const named = mended(word);
        return { vi: page.next(named.vi, 'vi'), en: page.next(named.en, 'en') };
      });
    const acts = drawn.flatMap(({ key, act }): Missing[] => {
      const one = mended(act!);
      const them = [
        ...shown,
        ...sends,
        ...ledDefaults,
        ...drawn
          .slice(
            0,
            drawn.findIndex((other) => other.key === key),
          )
          .map((other) => mended(other.act!)),
      ];
      return them.some((other) =>
        languages.some((language) => sameName(other[language], one[language])),
      )
        ? [{ kind, key, why: 'actTwice' }]
        : [];
    });
    return [...names, ...acts];
  });
}

/** The bounds the draft, as it would be sent, is over: said in the save bar, and no more is added at them. */
export function over(kinds: FlowKinds, draft: FlowDraft): Over[] {
  const config = settled(kinds, draft);
  const one = (what: Over['what'], kind: string, count: number): Over[] =>
    count > FLOW_LIMITS[what] ? [{ what, kind, max: FLOW_LIMITS[what], count }] : [];
  return [
    ...Object.entries(config.kinds).flatMap(([kind, { statuses, moves }]) => [
      ...one('statuses', kind, statuses.length),
      ...one('moves', kind, moves.length),
    ]),
    ...one('rules', '', config.rules.length),
  ];
}

/** What a save sends: the settled draft, each status made here under the key its name gives (`optionValueFor`: at most `OPTION_VALUE_MAX`, a letter first, never one held, a stage's name or one removed in this edit), each word mended and trimmed. */
export function sent(kinds: FlowKinds, draft: FlowDraft): FlowConfig {
  const config = settled(kinds, draft);
  const keys = new Map<string, string>();
  for (const [kind, { statuses }] of Object.entries(config.kinds)) {
    if (!kinds[kind]) continue;
    const taken = new Set([
      ...Object.keys(kinds[kind].stands),
      ...statuses.map(({ key }) => key).filter((key) => !draft.fresh.includes(`${kind}/${key}`)),
      ...draft.gone
        .filter((one) => one.startsWith(`${kind}/`))
        .map((one) => one.slice(kind.length + 1)),
    ]);
    for (const { key, word } of statuses) {
      if (!draft.fresh.includes(`${kind}/${key}`)) continue;
      const made = optionValueFor(mended(word).vi, taken, {
        longest: FLOW_LIMITS.key,
        word: 'status',
        letterFirst: true,
      });
      taken.add(made);
      keys.set(`${kind}/${key}`, made);
    }
  }
  const keyOf = (kind: string, key: string) => keys.get(`${kind}/${key}`) ?? key;
  return {
    ...config,
    kinds: Object.fromEntries(
      Object.entries(config.kinds).map(([kind, one]) => [
        kind,
        {
          ...one,
          statuses: one.statuses.map((status) => ({
            ...status,
            key: keyOf(kind, status.key),
            word: mended(status.word),
            ...(status.act ? { act: mended(status.act) } : {}),
          })),
          moves: one.moves.map(([from, to]): Way => [keyOf(kind, from), keyOf(kind, to)]),
          ...(one.goods
            ? {
                goods: Object.fromEntries(
                  Object.entries(one.goods).map(([key, word]) => [keyOf(kind, key), word]),
                ),
              }
            : {}),
          ...(one.given === undefined ? {} : { given: keyOf(kind, one.given) }),
        },
      ]),
    ),
    rules: config.rules.map((rule) => ({
      ...rule,
      when: { ...rule.when, status: keyOf(rule.when.kind, rule.when.status) },
      then: { ...rule.then, status: keyOf(rule.then.link, rule.then.status) },
    })),
  };
}

/** The status's tick, whether its way stays ticked whatever a person does: `rule` where a rule leads to the status, `only` where it is the way that reaches it, else none. */
export function holds(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  from: string,
  to: string,
): 'rule' | 'only' | null {
  const without = setMove(kinds, draft, kind, from, to, false);
  if (!hasWay(kindOf(settled(kinds, without), kind).moves, from, to)) return null;
  return ruleWays(kinds, without.config).some(
    ([one, before, after]) => one === kind && before === from && after === to,
  )
    ? 'rule'
    : 'only';
}

/** What a status may do to the linked record, asked of the check itself: where it may send it, a way that closes a circle greyed, and what the check refuses left out. `null` where no record can be found (a draft, a finished order). A finished delivery is not offered "stays": nothing moves it again, so nobody would bring its order back. */
export function offered(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  status: string,
): { now: string | null; choices: Choice[] } | null {
  const one = kinds[kind];
  if (!one) return null;
  const stage = statusStages(kinds, draft.config, kind).get(status);
  if (stage === undefined || one.stands[stage] === null) return null;
  const rule = draft.config.rules.find(({ when }) => when.kind === kind && when.status === status);
  const now = rule?.then.status ?? null;
  const targets: (string | null)[] = [
    null,
    ...statusStages(kinds, draft.config, one.link.kind).keys(),
  ];
  const choices = targets.flatMap((to): Choice[] => {
    if (to === null && one.ends.includes(stage)) return [];
    const checked = checkFlowMeaning(
      kinds,
      settled(kinds, setRule(kinds, draft, kind, status, to)),
    );
    if ('flow' in checked) return [{ to, circle: false }];
    if (checked.problem === 'loop') return [{ to, circle: true }];
    return to === now ? [{ to, circle: false }] : [];
  });
  return { now, choices };
}

/** The one answer the kinds' own declaration gives for where a stage sends the linked record (a finished delivery: its order's finish), whatever a company's config says; `null` where it gives more than one. */
export function declaredRule(kinds: FlowKinds, kind: string, stage: string): string | null {
  const offer = offered(kinds, draftOf(BARE_FLOW), kind, stage);
  const choices = offer?.choices ?? [];
  return choices.length === 1 && choices[0].to !== null ? choices[0].to : null;
}

/** The kinds whose map or rules the draft changes from the config it was read as, by what is held and not by how often it was touched. The order of each stage's statuses counts (the stage's own left out: a rename puts it last in the list). */
export function changed(kinds: FlowKinds, original: FlowConfig, draft: FlowDraft): string[] {
  const now = settled(kinds, draft);
  const sorted = <T>(of: readonly T[], by: (one: T) => string) =>
    [...of].sort((one, other) => by(one).localeCompare(by(other)));
  const read = (config: FlowConfig, kind: string) =>
    JSON.stringify({
      statuses: sorted(
        // each field in a fixed place: the order a status was built in is no change
        kindOf(config, kind).statuses.map(
          ({ key, stage, word, turn, colour, icon, act, actColour }) => ({
            key,
            stage,
            word: mended(word),
            turn,
            colour,
            icon,
            act: act ? mended(act) : undefined,
            actColour,
          }),
        ),
        ({ key }) => key,
      ),
      order: Object.keys(kinds[kind].stands).map((stage) =>
        stageOrder(kinds, config, kind, stage).slice(1),
      ),
      moves: sorted(kindOf(config, kind).moves, (way) => way.join('>')),
      rules: sorted(
        config.rules.filter(({ when }) => when.kind === kind),
        ({ key }) => key,
      ),
      goods: Object.entries(kindOf(config, kind).goods ?? {}).sort(([one], [other]) =>
        one.localeCompare(other),
      ),
      kept: kindOf(config, kind).goods !== undefined,
      confirmFirst: kindOf(config, kind).confirmFirst === true,
      given: kindOf(config, kind).given ?? null,
      officeDelivered: kindOf(config, kind).officeDelivered === true,
    });
  return Object.keys(kinds).filter((kind) => read(original, kind) !== read(now, kind));
}

/** Whether a kind starts a rule: the draft holds one for it, or credo's own default does. The choice of where its steps send the other kind is then drawn at every step of it; for a kind that starts none it stays a quiet press, so that a rule support wrote is never lost from view. */
export const startsRule = (draft: FlowDraft, kind: string) =>
  [...draft.config.rules, ...DEFAULT_FLOW.rules].some(({ when }) => when.kind === kind);

/** The way back a person forgot, at an open status with no rule: a later status of its stage that has a rule may be moved back to this one, and the linked record would stay where that rule put it. The one press that mends it gives this status a rule to the linked kind's own status of that stage. None where this status has a rule, where the linked record's status is the stage's own already, or where that rule is not offered (a circle, no record to find). */
export function wayBack(
  kinds: FlowKinds,
  draft: FlowDraft,
  kind: string,
  key: string,
): { link: string; stays: string; to: string } | null {
  const offer = offered(kinds, draft, kind, key);
  if (!offer || offer.now !== null) return null;
  const stage = statusStages(kinds, draft.config, kind).get(key)!;
  const config = settled(kinds, draft);
  const order = stageOrder(kinds, config, kind, stage);
  for (const later of order.slice(order.indexOf(key) + 1)) {
    const rule = config.rules.find(({ when }) => when.kind === kind && when.status === later);
    if (!rule || !hasWay(kindOf(config, kind).moves, later, key)) continue;
    const own = statusStages(kinds, config, rule.then.link).get(rule.then.status);
    if (own === undefined || own === rule.then.status) continue;
    if (offer.choices.some(({ to, circle }) => to === own && !circle)) {
      return { link: rule.then.link, stays: rule.then.status, to: own };
    }
  }
  return null;
}
