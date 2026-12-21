import {
  clientFlowReplySchema,
  type FlowColour,
  type FlowConfig,
  ROUTES,
  staffSetupDocSchema,
} from '@credo/shared';
import { type SeedCtx, Stop } from './seed-prompt';

/**
 * The steps area of `pnpm seed`: gives the company the kind's own steps, moves and rules for orders and notes,
 * where it has saved none. A step's turn is written in the entry as the department's name; the run writes the id
 * the company's staff setup holds for it (so the departments come first, and a missing one stops the run), and
 * the step takes the department's hue. A company that already saved its own steps keeps them, said in one line;
 * a kind with none keeps credo's. A second run sets nothing. With `check` it says what it would set (`would set
 * ...`) and writes nothing.
 */
export async function seedFlow({
  call,
  read,
  auth,
  out,
  check,
  kind,
  tally,
}: SeedCtx): Promise<void> {
  const flow = kind.flow;
  if (flow === null) {
    out('steps: this kind keeps credo’s own steps');
    return;
  }
  const held = read(clientFlowReplySchema, await call('GET', ROUTES.flowSetup, auth), 'the steps');
  if (held.version !== null) {
    out('steps: the company saved its own; left as they are');
    return;
  }
  const count = Object.values(flow.config.kinds).reduce((sum, one) => sum + one.statuses.length, 0);
  if (check) {
    out(`would set the steps: ${count} own statuses and ${flow.config.rules.length} rules`);
    return;
  }
  const { setup } = read(
    staffSetupDocSchema,
    await call('GET', ROUTES.staffSetup, auth),
    'the staff setup',
  );
  const named = [...new Set(Object.values(flow.turns))];
  const missing = named.filter(
    (name) => !setup.departments.some((one) => one.name.trim() === name),
  );
  if (missing.length > 0) {
    throw new Stop(
      `the steps name departments the company does not hold (${missing.join(', ')}); add the staff first`,
      1,
    );
  }
  const config: FlowConfig = {
    ...flow.config,
    kinds: Object.fromEntries(
      Object.entries(flow.config.kinds).map(([name, one]) => [
        name,
        {
          ...one,
          statuses: one.statuses.map((status) => {
            const department = setup.departments.find(
              (unit) => unit.name.trim() === flow.turns[`${name}/${status.key}`],
            );
            return department === undefined
              ? status
              : {
                  ...status,
                  turn: department.id,
                  colour: `hue-${department.colourSlot}` as FlowColour,
                };
          }),
        },
      ]),
    ),
  };
  tally.flow = 0;
  read(
    clientFlowReplySchema,
    await call('PUT', ROUTES.flowSetup, auth, { flow: config, version: null }),
    'the saved steps',
  );
  tally.flow = count;
  out(`steps: set ${count} own statuses and ${flow.config.rules.length} rules`);
}
