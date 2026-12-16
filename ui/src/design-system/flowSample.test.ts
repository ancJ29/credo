import { checkFlowMeaning, FLOW_KINDS } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { SAMPLE_FLOW } from './flowSample';

describe('the gallery’s sample of a company’s config', () => {
  it('is accepted by the config’s own check, goods included', () => {
    const checked = checkFlowMeaning(FLOW_KINDS, SAMPLE_FLOW);
    expect('flow' in checked).toBe(true);
    expect(SAMPLE_FLOW.kinds.order.goods).toEqual({
      confirmed: 'held',
      'on-the-way': 'held',
      fulfilled: 'out',
    });
  });
});
