import { type FlowConfig, type FlowKinds, goodsAt, isGoodsWord, statusStages } from '@credo/shared';

/** A button of a kind that a person presses and that leaves the stage: its name in the kind's declaration, and the status of the stage it lands on. */
type FlowButtonLine = { button: string; lands: string };

/** One status of a kind as the view's table draws it. */
export type FlowRow = {
  key: string;
  stage: string;
  /** The first status of its stage: the table says the stage here, once. */
  first: boolean;
  /** How many statuses its stage holds: a stage that is only its own status needs no saying. */
  inStage: number;
  /** Whether the company named it itself (a key of its own, or its stage's own given a word). */
  named: boolean;
  /** The stage is a finished one: nothing follows it. */
  end: boolean;
  /** The statuses the company's map allows after this one, by key. */
  moves: string[];
  /** The buttons that leave this status's stage, with where each lands. */
  buttons: FlowButtonLine[];
  /** Where the goods of a record at this status are, as the engine places them (`goodsAt`): a word of `GOODS`, or the word as written where this version does not know it; none where the kind declares no goods. */
  goods: string | null;
};

/** A rule of the company's as a line: when a kind reaches a status, the kind it is linked to goes to another. */
export type FlowRuleLine = {
  key: string;
  when: { kind: string; status: string };
  then: { kind: string; status: string };
};

/** What the code does whatever a company's config says: a kind entering a stage does something to the record it is linked to. */
export type FlowFixedLine = { kind: string; stage: string };

/** Where a status puts the goods, the engine's own answer, or the word as the file wrote it where this version does not know it. */
const goodsWordOf = (kinds: FlowKinds, config: FlowConfig, kind: string, status: string) => {
  const written = config.kinds[kind]?.goods?.[status];
  return written !== undefined && !isGoodsWord(written)
    ? written
    : goodsAt(kinds, config, kind, status);
};

/** The statuses of one kind, a stage after another in the order the kind declares them, each stage's own status first and the company's after it. */
export function flowRows(kinds: FlowKinds, config: FlowConfig, kind: string): FlowRow[] {
  const { stands, ends, buttons } = kinds[kind];
  const company = config.kinds[kind] ?? { statuses: [], moves: [] };
  return Object.keys(stands).flatMap((stage) => {
    const keys = [
      stage,
      ...company.statuses
        .filter((one) => one.stage === stage && one.key !== stage)
        .map((one) => one.key),
    ];
    const leaving = Object.entries(buttons)
      .filter(([, one]) => !one.rule && one.from.includes(stage) && one.to !== stage)
      .map(([button, one]) => ({ button, lands: one.to }));
    return keys.map((key, at) => ({
      key,
      stage,
      first: at === 0,
      inStage: keys.length,
      named: company.statuses.some((one) => one.key === key),
      end: ends.includes(stage),
      moves: company.moves.filter(([from]) => from === key).map(([, to]) => to),
      buttons: leaving,
      goods: kinds[kind].goods ? goodsWordOf(kinds, config, kind, key) : null,
    }));
  });
}

/** The stage a status of a kind stands in: its own key where the config does not name it. */
export const stageOf = (kinds: FlowKinds, config: FlowConfig, kind: string, status: string) =>
  statusStages(kinds, config, kind).get(status) ?? status;

/** The company's rules in the config's order, then what the code always does, in the order the kinds declare it. */
export function flowRules(
  kinds: FlowKinds,
  config: FlowConfig,
): { rules: FlowRuleLine[]; fixed: FlowFixedLine[] } {
  return {
    rules: config.rules.map(({ key, when, then }) => ({
      key,
      when,
      then: { kind: then.link, status: then.status },
    })),
    fixed: Object.entries(kinds).flatMap(([kind, one]) =>
      Object.keys(one.enter ?? {}).map((stage) => ({ kind, stage })),
    ),
  };
}
