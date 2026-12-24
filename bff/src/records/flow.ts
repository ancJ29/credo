import {
  checkFlowMeaning,
  DEFAULT_FLOW,
  type FlowConfig,
  FLOW_KINDS,
  type Presses,
  stockOn,
  withoutGoods,
} from '@credo/shared';
import type { TenantStorage } from './records';
import { settingOn } from './config';
import { readSettings, writePart } from './settings';

/** The company's statuses, moves and rules as it saved them, whole, with the version they were read at;
 * the default and no version for a company that saved none. A part that does not parse, or that the
 * check refuses, is a fault naming the part, never the default: a press must not run another company's
 * rules than the ones it set. */
export async function readFlowPart(
  storage: TenantStorage,
): Promise<{ flow: FlowConfig; version: string | null }> {
  return flowOf(await readSettings(storage));
}

/** The same from the settings record already read. */
export function flowOf(settings: Awaited<ReturnType<typeof readSettings>>): {
  flow: FlowConfig;
  version: string | null;
} {
  const held = settings?.part('flow');
  if (!held) return { flow: DEFAULT_FLOW, version: null };
  const checked = checkFlowMeaning(FLOW_KINDS, held.record);
  if ('problem' in checked) {
    throw new Error(`the statuses and rules are refused: ${checked.problem} at ${checked.at}`);
  }
  return { flow: checked.flow, version: held.v };
}

/** What the operator's route reads: as {@link readFlowPart}, but a config the check refuses (stored by a
 * version that judged it fit, or since tightened) is given as it is held, with its problem, so that a
 * save over it is possible. */
export async function readFlowHeld(
  storage: TenantStorage,
): Promise<{ flow: FlowConfig; version: string | null; problem?: string }> {
  const held = (await readSettings(storage))?.part('flow');
  if (!held) return { flow: DEFAULT_FLOW, version: null };
  const checked = checkFlowMeaning(FLOW_KINDS, held.record);
  return 'problem' in checked
    ? { flow: held.record, version: held.v, problem: `${checked.problem} at ${checked.at}` }
    : { flow: checked.flow, version: held.v };
}

/** The config a press runs under: the company's statuses, without their goods table while the company keeps no stock
 * (`stockOn` of its settings, read from the same record; a company holding none keeps it). The table stays stored. */
export async function readFlow(storage: TenantStorage): Promise<FlowConfig> {
  return runningFlow(await readSettings(storage));
}

/** The config a press runs under and who presses each step, from one read of the settings record. */
export async function readFlowAndPresses(
  storage: TenantStorage,
): Promise<{ flow: FlowConfig; presses: Presses | undefined }> {
  const settings = await readSettings(storage);
  return { flow: runningFlow(settings), presses: settings?.part('presses')?.record };
}

function runningFlow(settings: Awaited<ReturnType<typeof readSettings>>): FlowConfig {
  const { flow } = flowOf(settings);
  return settingOn(settings, stockOn) ? flow : withoutGoods(flow);
}

/** The operator's save of the config over the version read (`null`: none saved yet): `moved` where it
 * has changed since. The route has checked it. */
export async function writeFlow(storage: TenantStorage, flow: FlowConfig, version: string | null) {
  return await writePart(storage, 'flow', flow, version);
}
