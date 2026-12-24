import { describe, expect, it } from 'vitest';
import { DEMO_OWN_STATUSES } from './demo';
import {
  clientFlowReplySchema,
  clientFlowRoute,
  clientPressesRoute,
  saveClientFlowRequestSchema,
} from './flow-setting';
import { DEFAULT_FLOW } from './orders-flow';

describe('a company’s statuses and rules as the operator sets them', () => {
  it('is at the company’s own address under the operator’s', () => {
    expect(clientFlowRoute('acme')).toBe('/api/operator/clients/acme/flow');
    expect(clientPressesRoute('acme')).toBe('/api/operator/clients/acme/flow/presses');
  });

  it('own-statuses#9: reads a save of a config the check passes, and refuses one it does not with the reason and where', () => {
    const save = (flow: unknown) => saveClientFlowRequestSchema.safeParse({ flow, version: null });
    expect(save(DEFAULT_FLOW).success).toBe(true);
    expect(save(DEMO_OWN_STATUSES).success).toBe(true);
    const refused = save({ ...DEFAULT_FLOW, rules: [] });
    expect(refused.success).toBe(false);
    expect(refused.error?.issues.map((issue) => issue.message)).toEqual([
      expect.stringMatching(/^unentered at /) as string,
    ]);
  });

  it('reads a reply with the default or a saved config, with or without a tag', () => {
    expect(clientFlowReplySchema.safeParse({ flow: DEFAULT_FLOW, version: null }).success).toBe(
      true,
    );
    expect(clientFlowReplySchema.safeParse({ flow: DEFAULT_FLOW, version: 'x' }).success).toBe(
      true,
    );
    expect(clientFlowReplySchema.safeParse({ flow: DEFAULT_FLOW }).success).toBe(false);
  });
});
