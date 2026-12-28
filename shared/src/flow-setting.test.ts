import { describe, expect, it } from 'vitest';
import { DEMO_OWN_LINE } from './demo';
import {
  clientFlowReplySchema,
  clientFlowRoute,
  clientPressesRoute,
  saveClientFlowRequestSchema,
} from './flow-setting';
import { DEFAULT_LINE } from './line';

describe('a company’s line of steps as it is read and saved', () => {
  it('is at the company’s own address under the operator’s', () => {
    expect(clientFlowRoute('acme')).toBe('/api/operator/clients/acme/flow');
    expect(clientPressesRoute('acme')).toBe('/api/operator/clients/acme/flow/presses');
  });

  it('own-statuses#9: reads a save of a line the four checks pass, and refuses one they do not with the reason and where', () => {
    const save = (line: unknown) => saveClientFlowRequestSchema.safeParse({ line, version: null });
    expect(save(DEFAULT_LINE).success).toBe(true);
    expect(save(DEMO_OWN_LINE).success).toBe(true);
    const refused = save({ steps: [], stock: { hold: 'packed', out: 'delivered' } });
    expect(refused.success).toBe(false);
    expect(refused.error?.issues.map((issue) => issue.message)).toEqual(['hold at packed']);
  });

  it('reads a reply with the default or a saved line, with or without a tag', () => {
    expect(clientFlowReplySchema.safeParse({ line: DEFAULT_LINE, version: null }).success).toBe(
      true,
    );
    expect(clientFlowReplySchema.safeParse({ line: DEFAULT_LINE, version: 'x' }).success).toBe(
      true,
    );
    expect(clientFlowReplySchema.safeParse({ line: DEFAULT_LINE }).success).toBe(false);
  });
});
