import {
  type FlowConfig,
  type FlowKinds,
  goodsAt,
  actedLanding,
  goodsWordIsValid,
  statusStages,
} from '@credo/shared';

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
  /** The act the company named for the button that brings a record here, in both languages; none where it named none. */
  act: { vi: string; en: string } | null;
  /** Whether a way of the company's leads here from another status. */
  led: boolean;
  /** The stage is a finished one: nothing follows it. */
  end: boolean;
  /** The statuses the company's map allows after this one, by key. */
  moves: string[];
  /** The buttons that leave this status's stage, with where each lands. */
  buttons: FlowButtonLine[];
  /** Where the goods of a record at this status are, as the engine places them (`goodsAt`): a word of `GOODS`, or the word as written where this version does not know it; none where the kind declares no goods. */
  goods: string | null;
};

/** Where a status puts the goods, the engine's own answer, or the word as the file wrote it where this version does not know it. */
const goodsWordOf = (kinds: FlowKinds, config: FlowConfig, kind: string, status: string) => {
  const written = config.kinds[kind]?.goods?.[status];
  return written !== undefined && !goodsWordIsValid(written)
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
      act: company.statuses.find((one) => one.key === key)?.act ?? null,
      led: company.moves.some(([, to]) => to === key),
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

/** One step of a kind's path, with everything the page says at it. */
export type FlowStep = {
  key: string;
  stage: string;
  /** Its place in the path from 1; none for an exit. */
  number: number | null;
  /** Whether the company gave it a word (a key of its own, or its stage's own given a word): the page says credo's word otherwise. */
  named: boolean;
  /** The act the company named for the button that brings a record here (both languages), none where it named none; the page then says credo's words, or “Chuyển sang” and the name. */
  act: { vi: string; en: string } | null;
  /** The button a rule presses and a person presses too, whose word is this step's act (the office's "Đã giao"), none for any other step. */
  acted: string | null;
  /** Whether a way of the company's leads here: the step's act is then read by a button of the moves row. */
  led: boolean;
  /** How a record gets here: the buttons that land here (only at a stage's own status), and every rule that leads here, as the status of the kind that sets it off. */
  how: {
    buttons: { button: string; anywhere: boolean }[];
    rules: { kind: string; status: string }[];
  };
  /** What reaching it does to the other kind: a status of that kind, one line for each rule this kind starts here. */
  then: { kind: string; status: string }[];
  /** The stage whose own code always does something when a record enters it, said at the stage's own status. */
  always: string | null;
  /** Where the goods are, as a word to say: held or out (or a word as written where this version does not know it); none where they are not touched or the kind has none. */
  goods: string | null;
  /** The statuses it may be pressed to, where its stage holds two or more and a way is missing, in the path's order; none where the stage is free, or holds this status alone. */
  goes: string[] | null;
};

/** A kind drawn as a path: the numbered steps (ending with the kind's first end), its exits (every other end), and, for each stage whose statuses may all be pressed to each other, their numbers. */
export type FlowPath = { steps: FlowStep[]; exits: FlowStep[]; free: number[][] };

/** The path of a kind, read from the kinds and the company's config alone (no screen is in it). */
export function flowPath(kinds: FlowKinds, config: FlowConfig, kind: string): FlowPath {
  const { ends, buttons, enter } = kinds[kind];
  const rows = flowRows(kinds, config, kind);
  const finish = ends[0] as string | undefined;
  const exitStage = (stage: string) => ends.includes(stage) && stage !== finish;
  const stages = [...new Set(rows.map(({ stage }) => stage))];
  const before = stages.filter((stage) => stage !== finish && !exitStage(stage));
  const landing = (stage: string) =>
    Object.entries(buttons)
      .filter(([, one]) => !one.rule && one.to === stage && one.from.some((from) => from !== stage))
      .map(([button, one]) => ({
        button,
        anywhere: before.length > 1 && before.every((from) => one.from.includes(from)),
      }));
  const company = config.kinds[kind]?.moves ?? [];
  const inStage = (stage: string) =>
    rows.filter((row) => row.stage === stage).map(({ key }) => key);
  const free = (stage: string) => {
    const keys = inStage(stage);
    return (
      keys.length > 1 &&
      keys.every((from) =>
        keys.every((to) => from === to || company.some(([one, two]) => one === from && two === to)),
      )
    );
  };
  let number = 0;
  const make = (row: FlowRow): FlowStep => {
    const exit = exitStage(row.stage);
    const keys = inStage(row.stage);
    return {
      key: row.key,
      stage: row.stage,
      number: exit ? null : (number += 1),
      named: row.named,
      act: row.act,
      acted: row.first ? (actedLanding(kinds, kind, row.stage)[0] ?? null) : null,
      led: row.led,
      how: {
        buttons: row.first ? landing(row.stage) : [],
        rules: config.rules
          .filter(({ then }) => then.link === kind && then.status === row.key)
          .filter(({ when }) => Object.hasOwn(kinds, when.kind))
          .map(({ when }) => ({ kind: when.kind, status: when.status })),
      },
      then: config.rules
        .filter(({ when }) => when.kind === kind && when.status === row.key)
        .map(({ then }) => ({ kind: then.link, status: then.status })),
      always: row.first && enter && Object.hasOwn(enter, row.stage) ? row.stage : null,
      goods: row.goods === null || row.goods === 'free' ? null : row.goods,
      goes:
        keys.length > 1 && !free(row.stage) ? keys.filter((to) => row.moves.includes(to)) : null,
    };
  };
  const all = rows.map(make);
  return {
    steps: all.filter(({ number: at }) => at !== null),
    exits: all.filter(({ number: at }) => at === null),
    free: stages
      .filter(free)
      .map((stage) =>
        all.filter((step) => step.stage === stage).map(({ number: at }) => at as number),
      ),
  };
}

/** A department of the staff setup as the flow's pages know it: the turn a status names is its id; its colour slot paints the chip. */
export type TurnDepartment = { id: string; name: string; colourSlot: number };
