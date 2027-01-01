import { type FlowConfig, type FlowKinds, statusStages } from '@credo/shared';

/** One status of a kind and the stage it stands in. */
export type FlowRow = { key: string; stage: string };

/** The statuses of one kind, a stage after another in the order the kind declares them, each stage's own status first and the company's after it. */
export function flowRows(kinds: FlowKinds, config: FlowConfig, kind: string): FlowRow[] {
  const company = config.kinds[kind]?.statuses ?? [];
  return Object.keys(kinds[kind].stands).flatMap((stage) =>
    [
      stage,
      ...company.filter((one) => one.stage === stage && one.key !== stage).map(({ key }) => key),
    ].map((key) => ({ key, stage })),
  );
}

/** The stage a status of a kind stands in: its own key where the config does not name it. */
export const stageOf = (kinds: FlowKinds, config: FlowConfig, kind: string, status: string) =>
  statusStages(kinds, config, kind).get(status) ?? status;

/** One step of a kind's path: `pressed` where a person's press leads there, by a way of the company's or by a button that lands on its stage's own status; `aside` where the company set it beside the path. */
export type FlowStep = { key: string; pressed: boolean; aside?: true };

/** A kind's path: the steps to its first end, then its other ends (the exits). Read from the kinds and the company's config alone. */
export function flowPath(
  kinds: FlowKinds,
  config: FlowConfig,
  kind: string,
): { steps: FlowStep[]; exits: FlowStep[] } {
  const { ends, buttons } = kinds[kind];
  const rows = flowRows(kinds, config, kind);
  const company = config.kinds[kind]?.moves ?? [];
  const exit = ({ stage }: FlowRow) => ends.includes(stage) && stage !== ends[0];
  const pressed = ({ key, stage }: FlowRow) =>
    company.some(([, to]) => to === key) ||
    (key === stage &&
      Object.values(buttons).some(
        (one) => !one.rule && one.to === stage && one.from.some((from) => from !== stage),
      ));
  const asides = new Set(
    config.kinds[kind]?.statuses.filter(({ aside }) => aside).map(({ key }) => key),
  );
  const made = (list: FlowRow[]) =>
    list.map((row) => ({
      key: row.key,
      pressed: pressed(row),
      ...(asides.has(row.key) ? { aside: true as const } : {}),
    }));
  return {
    steps: made(rows.filter((row) => !exit(row))),
    exits: made(rows.filter(exit)),
  };
}
