import {
  BARE_FLOW,
  DEFAULT_FLOW,
  FLOW_KINDS,
  FLOW_COLOURS,
  type FlowColour,
  type FlowConfig,
  saveClientFlowRequestSchema,
} from '@credo/shared';
import { DEMO_OWN_STATUSES, DEMO_PREPARED } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import {
  addStatus,
  canAdd,
  canMove,
  changed,
  draftOf,
  type FlowDraft,
  goodsAllowed,
  keepGoods,
  missing,
  moveStatus,
  offered,
  over,
  removeStatus,
  renameStatus,
  sent,
  setAct,
  setActColour,
  setColour,
  setGoods,
  setMove,
  setRule,
  setTurn,
  settled,
  toDefault,
  wayBack,
} from './flowEdit';

/** A small seeded generator, so a counterexample is the same every run. */
function generator(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    chance: (p: number) => next() < p,
    pick: <T>(of: readonly T[]) => of[Math.floor(next() * of.length)],
  };
}

/** Three departments of a staff setup, each with the hue its colour slot gives. */
const DEPARTMENTS = [
  '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  '01ARZ3NDEKTSV4RRFFQ69G5FAW',
  '01ARZ3NDEKTSV4RRFFQ69G5FAX',
];
const hueOf = (id: string): FlowColour | undefined =>
  DEPARTMENTS.includes(id) ? (`hue-${DEPARTMENTS.indexOf(id) + 2}` as FlowColour) : undefined;

const KINDS = Object.keys(FLOW_KINDS) as (keyof typeof FLOW_KINDS)[];
const word = (text: string) => ({ vi: text, en: text });

/** Three configs written as support might: a rule from the order to its delivery, no rule at a cancelled delivery, ways nobody needs. */
const BY_HAND: Record<string, FlowConfig> = {
  'a rule from the order to its delivery': {
    ...BARE_FLOW,
    rules: [
      ...BARE_FLOW.rules,
      {
        key: 'order-asks',
        when: { kind: 'order', status: 'confirmed' },
        then: { link: 'request', status: 'waiting' },
      },
    ],
  },
  'no rule at a cancelled delivery': { ...BARE_FLOW, rules: [BARE_FLOW.rules[0]] },
  'ways nobody needs': {
    kinds: {
      order: {
        statuses: [
          { key: 'a-first', stage: 'draft', word: word('A') },
          { key: 'b-second', stage: 'draft', word: word('B') },
          { key: 'c-third', stage: 'confirmed', word: word('C') },
        ],
        moves: [
          ['draft', 'a-first'],
          ['a-first', 'b-second'],
          ['b-second', 'draft'],
          ['c-third', 'confirmed'],
          ['confirmed', 'c-third'],
        ],
      },
      request: BARE_FLOW.kinds.request,
    },
    rules: BARE_FLOW.rules,
  },
};
/** The example that keeps goods, with the orders' statuses made up to 19 (the limit is 20, and its ways 420), so that a walk meets the limits. */
function nearLimits(): FlowConfig {
  let draft = draftOf(DEMO_PREPARED);
  while ((draft.config.kinds.order.statuses.length ?? 0) < 19) {
    draft = addStatus(FLOW_KINDS, draft, 'order', 'confirmed');
    const key = draft.fresh.at(-1)!.split('/')[1];
    draft = renameStatus(FLOW_KINDS, draft, 'order', key, {
      vi: `Gần mức ${draft.fresh.length}`,
      en: '',
    });
  }
  return sent(FLOW_KINDS, draft);
}

const STARTS: Record<string, FlowConfig> = {
  'the default': DEFAULT_FLOW,
  'the engine’s own, no step of a company’s': BARE_FLOW,
  'the example’s own': DEMO_OWN_STATUSES,
  'one that sets goods aside when prepared': DEMO_PREPARED,
  'one near the limits': nearLimits(),
  ...BY_HAND,
};

/** The words of goods a draft shows, by `kind/status`: what a person has read. */
const goodsHeld = (draft: FlowDraft) =>
  Object.fromEntries(
    Object.entries(settled(FLOW_KINDS, draft).kinds).flatMap(([kind, { goods }]) =>
      Object.entries(goods ?? {}).map(([key, word]) => [`${kind}/${key}`, word]),
    ),
  );

/** What a walk does to the draft each step: the acts and the choices the page offers. */
function walk(seed: number, start: FlowConfig, blanks: boolean) {
  const random = generator(seed);
  let draft = draftOf(start);
  let names = 0;
  /** The keys the saved config holds and no act has removed: they must come back as they were. */
  let saved = new Set(
    Object.entries(start.kinds).flatMap(([kind, { statuses }]) =>
      statuses.map(({ key }) => `${kind}/${key}`),
    ),
  );
  const fresh = () => `Tên ${(names += 1)}`;
  const statusesOf = (one: FlowDraft) =>
    KINDS.flatMap((kind) =>
      (one.config.kinds[kind]?.statuses ?? [])
        .filter(({ key }) => !FLOW_KINDS[kind].stands[key])
        .map(({ key }) => ({ kind, key })),
    );
  for (let step = 0; step < 30; step += 1) {
    const before = draft;
    const held = goodsHeld(draft);
    let chosen = '';
    const act = random.pick([
      'add',
      'add',
      'rename',
      'remove',
      'move',
      'move',
      'up',
      'down',
      'rule',
      'rule',
      'back',
      'save',
      'default',
      'goods',
      'goods',
      'keep',
      'colour',
      'colour',
      'act',
      'act',
      'actColour',
      'actColour',
      'turn',
    ]);
    const kind = random.pick(KINDS);
    const stages = Object.keys(FLOW_KINDS[kind].stands);
    const config = settled(FLOW_KINDS, draft);
    const all = [
      ...new Set([...stages, ...(config.kinds[kind]?.statuses ?? []).map(({ key }) => key)]),
    ];
    if (act === 'add') {
      const stage = random.pick(stages);
      if (canAdd(FLOW_KINDS, draft, kind, stage)) {
        const at = [
          stage,
          ...(config.kinds[kind]?.statuses ?? [])
            .filter((one) => one.stage === stage)
            .map(({ key }) => key),
        ];
        draft = addStatus(
          FLOW_KINDS,
          draft,
          kind,
          stage,
          random.chance(0.2) ? undefined : random.pick(at),
        );
        const key = draft.fresh.at(-1)!.split('/')[1];
        draft = renameStatus(FLOW_KINDS, draft, kind, key, {
          vi: blanks && random.chance(0.3) ? '' : fresh(),
          en: random.chance(0.5) ? fresh() : '',
        });
      }
    } else if (act === 'rename') {
      const key = random.pick(all);
      draft = renameStatus(FLOW_KINDS, draft, kind, key, {
        vi: blanks && random.chance(0.2) ? '' : fresh(),
        en: blanks && random.chance(0.2) ? '' : random.chance(0.5) ? fresh() : '',
      });
    } else if (act === 'remove') {
      const one = statusesOf(draft);
      if (one.length > 0) {
        const gone = random.pick(one);
        draft = removeStatus(FLOW_KINDS, draft, gone.kind, gone.key);
        saved.delete(`${gone.kind}/${gone.key}`);
      }
    } else if (act === 'move') {
      draft = setMove(
        FLOW_KINDS,
        draft,
        kind,
        random.pick(all),
        random.pick(all),
        random.chance(0.5),
      );
    } else if (act === 'up' || act === 'down') {
      const key = random.pick(all);
      const room = canMove(FLOW_KINDS, draft, kind, key, act);
      const moved = moveStatus(FLOW_KINDS, draft, kind, key, act);
      expect(room, `seed ${seed} step ${step} ${act}: ${kind}/${key}`).toBe(moved !== draft);
      draft = moved;
      // a move touches no way and no word: what is sent differs only in the order
      // (the stored ways, not what `settled` adds: it adds a way from the stage's own to the first status in the list that no way reaches, so the list's order moves that one)
      expect(moved.config.kinds[kind]?.moves ?? []).toEqual(before.config.kinds[kind]?.moves ?? []);
      // and moving it back puts the config back (no change is seen by the page)
      if (room) {
        const back = moveStatus(FLOW_KINDS, moved, kind, key, act === 'up' ? 'down' : 'up');
        expect(changed(FLOW_KINDS, before.config, back), `seed ${seed} step ${step}: back`).toEqual(
          changed(FLOW_KINDS, before.config, before),
        );
      }
    } else if (act === 'rule') {
      const status = random.pick(all);
      const offer = offered(FLOW_KINDS, draft, kind, status);
      if (offer) {
        const choices = offer.choices.filter(({ circle }) => !circle);
        draft = setRule(FLOW_KINDS, draft, kind, status, random.pick(choices).to);
      }
    } else if (act === 'back') {
      // the press of the way back forgotten: where it is said, it gives the rule it names, and the line goes
      const status = random.pick(all);
      const said = wayBack(FLOW_KINDS, draft, kind, status);
      if (said) {
        draft = setRule(FLOW_KINDS, draft, kind, status, said.to);
        expect(
          wayBack(FLOW_KINDS, draft, kind, status),
          `seed ${seed} step ${step}: back`,
        ).toBeNull();
      }
    } else if (act === 'goods') {
      const status = random.pick(all);
      const words = goodsAllowed(FLOW_KINDS, draft, kind, status);
      if (words) {
        draft = setGoods(FLOW_KINDS, draft, kind, status, random.pick(words));
        chosen = `${kind}/${status}`;
      }
    } else if (act === 'colour') {
      // a colour of the thirteen, or none, at any status: a stage's own is listed with credo's word while it holds one
      const key = random.pick(all);
      const credo = { vi: key, en: key };
      const colour = random.chance(0.25) ? null : random.pick(FLOW_COLOURS);
      draft = setColour(FLOW_KINDS, draft, kind, key, colour, credo);
      const now = draft.config.kinds[kind]?.statuses.find((one) => one.key === key)?.colour;
      if (draft !== before) expect(now ?? null, `seed ${seed} step ${step}: colour`).toBe(colour);
    } else if (act === 'act') {
      // the name of a step's button, or none, at any status (a stage's own too): given as typed, a language left empty is mended at the send
      const key = random.pick(all);
      const text = random.chance(0.25)
        ? { vi: '', en: '' }
        : { vi: fresh(), en: random.chance(0.5) ? fresh() : '' };
      draft = setAct(FLOW_KINDS, draft, kind, key, text, { vi: key, en: key });
      const now = draft.config.kinds[kind]?.statuses.find((one) => one.key === key)?.act;
      if (draft !== before) {
        expect(now ?? null, `seed ${seed} step ${step}: act`).toEqual(text.vi ? text : null);
      }
    } else if (act === 'actColour') {
      // the colour of a step's button, or none, at any status (a stage's own too): a stage's own is listed with credo's word while it holds one
      const key = random.pick(all);
      const colour = random.chance(0.25) ? null : random.pick(FLOW_COLOURS);
      draft = setActColour(FLOW_KINDS, draft, kind, key, colour, { vi: key, en: key });
      const now = draft.config.kinds[kind]?.statuses.find((one) => one.key === key)?.actColour;
      if (draft !== before) {
        expect(now ?? null, `seed ${seed} step ${step}: button colour`).toBe(colour);
      }
    } else if (act === 'turn') {
      // a turn given or taken off: the colour follows it only where none was picked or it was the old department's hue
      const key = random.pick(all);
      const was = draft.config.kinds[kind]?.statuses.find((one) => one.key === key);
      const to = random.chance(0.25) ? null : random.pick(DEPARTMENTS);
      draft = setTurn(FLOW_KINDS, draft, kind, key, to, { vi: key, en: key }, hueOf);
      const now = draft.config.kinds[kind]?.statuses.find((one) => one.key === key);
      if (to !== null) expect(now?.turn, `seed ${seed} step ${step}: turn`).toBe(to);
      // a turn never sets, changes or takes off a button's colour
      expect(now?.actColour, `seed ${seed} step ${step}: a turn leaves the button colour`).toBe(
        was?.actColour,
      );
      if (was?.colour !== undefined && was.colour !== (was.turn && hueOf(was.turn))) {
        expect(now?.colour, `seed ${seed} step ${step}: a colour picked by hand stays`).toBe(
          was.colour,
        );
      }
    } else if (act === 'keep') {
      draft = keepGoods(FLOW_KINDS, draft, kind, random.chance(0.5));
    } else if (act === 'save' && missing(FLOW_KINDS, draft).length === 0) {
      const config = sent(FLOW_KINDS, draft);
      draft = draftOf(config);
      saved = new Set(
        Object.entries(config.kinds).flatMap(([name, { statuses }]) =>
          statuses.map(({ key }) => `${name}/${key}`),
        ),
      );
    } else if (act === 'default') {
      draft = toDefault(draft);
      saved = new Set(
        Object.entries(DEFAULT_FLOW.kinds).flatMap(([name, { statuses }]) =>
          statuses.map(({ key }) => `${name}/${key}`),
        ),
      );
    }
    // the limits are kept: an act that goes over them is not taken
    if (over(FLOW_KINDS, draft).length > 0) draft = before;
    // a word of goods a person has read changes by nobody's act but their own: a choice at one status, a rename, a way, a rule or a save leaves every other status's word as it was
    if (['goods', 'rename', 'move', 'up', 'down', 'rule', 'back', 'save'].includes(act)) {
      const now = goodsHeld(draft);
      for (const [one, goods] of Object.entries(held)) {
        if (one !== chosen && one in now) {
          expect(now[one], `seed ${seed} step ${step} ${act}: goods at ${one}`).toBe(goods);
        }
      }
    }
    const unmet = missing(FLOW_KINDS, draft);
    const body = sent(FLOW_KINDS, draft);
    const parsed = saveClientFlowRequestSchema.safeParse({ flow: body, version: null });
    if (unmet.length === 0) {
      expect(parsed.error?.issues[0]?.message, `seed ${seed} step ${step} ${act}`).toBeUndefined();
      const keys = Object.entries(body.kinds).flatMap(([name, { statuses }]) =>
        statuses.map(({ key }) => `${name}/${key}`),
      );
      expect(new Set(keys).size).toBe(keys.length);
      for (const one of saved) {
        const [name, key] = [one.split('/')[0], one.split('/')[1]];
        // a saved status not removed keeps its key
        expect(
          body.kinds[name]?.statuses.some((status) => status.key === key) ||
            !draft.config.kinds[name]?.statuses.some((status) => status.key === key),
          `seed ${seed} step ${step} ${act}: ${one}`,
        ).toBe(true);
      }
    } else if (!blanks) {
      expect(unmet, `seed ${seed} step ${step} ${act}`).toEqual([]);
    }
  }
  // opened again and sent back, a draft's config is the same (E1)
  const body = sent(FLOW_KINDS, draft);
  expect(sent(FLOW_KINDS, draftOf(body)), `seed ${seed}: opened again`).toEqual(body);
  return draft;
}

describe('the draft, whatever a person does', () => {
  for (const [label, start] of Object.entries(STARTS)) {
    it(`flow-editor#8: whatever a person does from ${label}, what can be saved passes the check`, () => {
      for (let seed = 1; seed <= 52; seed += 1) walk(seed * 7919, start, true);
    }, 30_000);

    it(`flow-editor#8: with a name given to each status and the limits kept, nothing is ever missing, from ${label}`, () => {
      for (let seed = 1; seed <= 52; seed += 1) walk(seed * 104729, start, false);
    }, 30_000);
  }
});
