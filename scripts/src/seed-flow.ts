import {
  clientFlowReplySchema,
  pressesDocSchema,
  type Presses,
  ROUTES,
  staffSetupDocSchema,
} from '@credo/shared';
import { demoSteps } from '@credo/shared/demo-kinds';
import { type SeedCtx, Stop } from './seed-prompt';

/**
 * The steps area of `pnpm seed`: gives the company the kind's own line of steps for orders and notes,
 * where it has saved none, and who presses the steps the kind limits. The entry names departments by name; the
 * run writes the ids the company's staff setup holds for them (so the departments come first, and a missing one
 * stops the run), and a step takes its department's hue (`demoSteps`). A company that already saved its own
 * steps keeps them and who presses them, said in one line, as one that saved who presses keeps that; a kind with
 * none keeps credo's. A second run sets nothing. With `check` it says what it would set (`would set ...`) and
 * writes nothing.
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
  const count = flow.line.steps.length;
  if (check) {
    out(`would set the steps: ${count} of the shop’s own`);
    out(`would set who presses ${Object.keys(flow.presses).length} steps`);
    return;
  }
  const { setup } = read(
    staffSetupDocSchema,
    await call('GET', ROUTES.staffSetup, auth),
    'the staff setup',
  );
  const { line, presses, missing } = demoSteps(flow, setup.departments);
  if (missing.length > 0) {
    throw new Stop(
      `the steps name departments the company does not hold (${missing.join(', ')}); add the staff first`,
      1,
    );
  }
  tally.flow = 0;
  read(
    clientFlowReplySchema,
    await call('PUT', ROUTES.flowSetup, auth, { line, version: null }),
    'the saved steps',
  );
  tally.flow = count;
  await seedPresses(call, read, auth, out, presses);
  out(`steps: set ${count} of the shop’s own`);
}

/** Who presses the steps the kind limits, where the company saved none. */
async function seedPresses(
  call: SeedCtx['call'],
  read: SeedCtx['read'],
  auth: SeedCtx['auth'],
  out: SeedCtx['out'],
  presses: Presses,
): Promise<void> {
  const lists = read(pressesDocSchema, await call('GET', ROUTES.flowPresses, auth), 'who presses');
  if (lists.version !== null) {
    out('who presses: the company saved its own; left as it is');
    return;
  }
  read(
    pressesDocSchema,
    await call('PUT', ROUTES.flowPresses, auth, { presses, version: null }),
    'the saved lists of who presses',
  );
  out(`who presses: set on ${Object.keys(presses).length} steps`);
}
