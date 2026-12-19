import { FLOW_COLOURS, type FlowColour, STATUS_COLOURS } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { flowInk, flowTone } from './tokens';

describe('flowTone and flowInk', () => {
  it('status-colors#S14: each of the thirteen names has its fixed values from the one table, and its ink is the text value', () => {
    for (const colour of FLOW_COLOURS) {
      const tone = flowTone(colour);
      expect(tone, colour).toBe(STATUS_COLOURS[colour]);
      expect(flowInk(colour), colour).toBe(STATUS_COLOURS[colour].text);
    }
    expect(flowTone('hue-3')?.solid).toMatch(/^#[0-9a-f]{6}$/);
    expect(flowTone('warning')?.text).toBe(STATUS_COLOURS.warning.text);
  });

  it('status-colors#S14: a name not among the thirteen (a newer release’s, a hue beyond the nine, an inherited one) has no colour', () => {
    for (const name of ['constructor', 'toString', '__proto__', 'hue-10', 'purple', '']) {
      expect(flowTone(name as FlowColour), name).toBeUndefined();
      expect(flowInk(name as FlowColour), name).toBeUndefined();
    }
  });
});
