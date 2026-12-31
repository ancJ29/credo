import {
  DEFAULT_LINE,
  type FlowConfig,
  flowOfLine,
  type Line,
  lineProblem,
  type Presses,
  stockOn,
  withoutGoods,
} from '@credo/shared';
import type { TenantStorage } from './records';
import { settingOn } from './config';
import { readSettings, writePart } from './settings';

/** The company's line of steps as it saved it, with the version it was read at; credo's default and no version
 * for a company that saved none. A part that does not parse, or that the check refuses, is a fault naming the
 * part, never the default: a press must not run another company's steps than the ones it set. */
export async function readLinePart(
  storage: TenantStorage,
): Promise<{ line: Line; version: string | null }> {
  return lineOf(await readSettings(storage));
}

/** The same from the settings record already read. */
export function lineOf(settings: Awaited<ReturnType<typeof readSettings>>): {
  line: Line;
  version: string | null;
} {
  const held = settings?.part('line');
  if (!held) return { line: DEFAULT_LINE, version: null };
  const wrong = lineProblem(held.record);
  if (wrong) throw new Error(`the line of steps is refused: ${wrong.problem} at ${wrong.at}`);
  return { line: held.record, version: held.v };
}

/** What the operator's route reads: as {@link readLinePart}, but a line the check refuses (stored by a
 * version that judged it fit, or since tightened) is given as it is held, with its problem, so that a
 * save over it is possible. */
export async function readLineHeld(
  storage: TenantStorage,
): Promise<{ line: Line; version: string | null; problem?: string }> {
  const held = (await readSettings(storage))?.part('line');
  if (!held) return { line: DEFAULT_LINE, version: null };
  const wrong = lineProblem(held.record);
  return {
    line: held.record,
    version: held.v,
    ...(wrong ? { problem: `${wrong.problem} at ${wrong.at}` } : {}),
  };
}

/** The config a press runs under: the one the company's line makes, without its goods table while the company
 * keeps no stock (`stockOn` of its settings, read from the same record; a company holding none keeps it). */
export async function readFlow(storage: TenantStorage): Promise<FlowConfig> {
  return runningFlow(await readSettings(storage));
}

/** The config a press runs under and the company's settings as held (none where it holds none), from one read
 * of the settings record. */
export async function readFlowAndConfig(storage: TenantStorage) {
  const settings = await readSettings(storage);
  return { flow: runningFlow(settings), config: settings?.part('config')?.record };
}

/** The config a press runs under and who presses each step, from one read of the settings record. */
export async function readFlowAndPresses(
  storage: TenantStorage,
): Promise<{ flow: FlowConfig; presses: Presses | undefined }> {
  const settings = await readSettings(storage);
  return { flow: runningFlow(settings), presses: settings?.part('presses')?.record };
}

function runningFlow(settings: Awaited<ReturnType<typeof readSettings>>): FlowConfig {
  const flow = flowOfLine(lineOf(settings).line);
  return settingOn(settings, stockOn) ? flow : withoutGoods(flow);
}

/** A save of the line over the version read (`null`: none saved yet): `moved` where it has changed since. The
 * route has checked it. */
export async function writeLine(storage: TenantStorage, line: Line, version: string | null) {
  return await writePart(storage, 'line', line, version);
}
