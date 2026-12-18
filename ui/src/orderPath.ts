import {
  FLOW_KINDS,
  type FlowConfig,
  type FlowRecord,
  type Language,
  statusOf,
  statusWord,
} from '@credo/shared';
import type { PathStep } from './components/molecules/OrderPath';
import { flowPath } from './flowView';

/** The three stages an order goes through (the path up to its first end), each by its stage's own word, the company's
 * where it renamed it; those before the order's stage passed, its own marked, with under it the company's word for
 * where it stands when that differs. A cancelled order, or one at a status off the path, has none. */
export function orderPath(
  flow: FlowConfig,
  record: FlowRecord,
  language: Language,
  own: (state: string) => string,
): PathStep[] {
  const stages = [...new Set(flowPath(FLOW_KINDS, flow, 'order').steps.map(({ stage }) => stage))];
  const here = stages.indexOf(record.state);
  if (here < 0) return [];
  const word = (stage: string) => statusWord(flow, 'order', stage, language) ?? own(stage);
  const status = statusOf(FLOW_KINDS, flow, 'order', record);
  const standing = statusWord(flow, 'order', status, language) ?? own(status);
  return stages.map((stage, index) => ({
    key: stage,
    word: word(stage),
    at: index < here ? 'passed' : index === here ? 'here' : 'ahead',
    ...(index === here && standing !== word(stage) ? { note: standing } : {}),
  }));
}
