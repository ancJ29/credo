import { FLOW_COLOURS, type FlowColour } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { flowInk, flowTone, TONES } from './tokens';

describe('flowTone and flowInk', () => {
  it('status-colors#S14: each of the thirteen names has a colour, the hues as the departments’ variables and the four as the theme’s tones', () => {
    for (const colour of FLOW_COLOURS) {
      const tone = flowTone(colour);
      expect(tone, colour).toBeDefined();
      expect(flowInk(colour), colour).toBe(
        tone!.startsWith('var(') ? tone : `var(--mantine-color-${tone}-filled)`,
      );
    }
    expect(flowTone('hue-3')).toBe('var(--credo-dept-3)');
    expect(flowTone('warning')).toBe(TONES.warning);
  });

  it('status-colors#S14: a name not among the thirteen (a newer release’s, a hue beyond the nine, an inherited one) has no colour', () => {
    for (const name of ['constructor', 'toString', '__proto__', 'hue-10', 'purple', '']) {
      expect(flowTone(name as FlowColour), name).toBeUndefined();
      expect(flowInk(name as FlowColour), name).toBeUndefined();
    }
  });
});
