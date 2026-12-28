import { BARE_FLOW, DEFAULT_LINE, FLOW_KINDS, flowOfLine, type FlowKinds } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { flowPath, flowRows, stageOf } from './flowView';

describe('flowRows', () => {
  it('own-statuses#flow-screen: reads a company that set nothing as the stages themselves, in the engine’s order', () => {
    expect(flowRows(FLOW_KINDS, BARE_FLOW, 'order')).toEqual(
      ['draft', 'confirmed', 'fulfilled', 'cancelled'].map((key) => ({ key, stage: key })),
    );
  });

  it('own-statuses#flow-screen: puts the company’s statuses after their stage’s own', () => {
    const rows = flowRows(FLOW_KINDS, flowOfLine(DEFAULT_LINE), 'order');
    expect(rows.map(({ key }) => key)).toEqual([
      'draft',
      'confirmed',
      'accepted',
      'ready',
      'left',
      'fulfilled',
      'cancelled',
    ]);
  });
});

describe('stageOf', () => {
  it('own-statuses#flow-screen: reads a status’s stage, its own key where the config does not name it', () => {
    const config = flowOfLine(DEFAULT_LINE);
    expect(stageOf(FLOW_KINDS, config, 'order', 'ready')).toBe('confirmed');
    expect(stageOf(FLOW_KINDS, config, 'order', 'gone')).toBe('gone');
  });
});

describe('flowPath', () => {
  const config = flowOfLine(DEFAULT_LINE);
  const at = (kind: 'order' | 'request') => {
    const { steps, exits } = flowPath(FLOW_KINDS, config, kind);
    return [steps, exits].map((list) => list.map(({ key, pressed }) => [key, pressed]));
  };

  it('own-statuses#flow-screen: lists the other ends apart, and says where a press leads: a way of the company’s or a button that lands there', () => {
    expect(at('order')).toEqual([
      [
        ['draft', true],
        ['confirmed', true],
        ['accepted', true],
        ['ready', true],
        ['left', false],
        ['fulfilled', false],
      ],
      [['cancelled', true]],
    ]);
    expect(at('request')).toEqual([
      [
        ['waiting', true],
        ['left', true],
        ['delivered', true],
      ],
      [['cancelled', true]],
    ]);
  });

  it('own-statuses#flow-screen: reads a kind the company says nothing of, a rule’s own button being no press', () => {
    const kinds: FlowKinds = {
      parcel: {
        stands: { open: 'open', shut: 'shut' },
        starts: ['open'],
        ends: ['shut'],
        link: { kind: 'order', of: () => [] },
        buttons: { close: { from: ['open'], to: 'shut', rule: true } },
      },
    } as unknown as FlowKinds;
    expect(flowPath(kinds, { kinds: {}, rules: [] }, 'parcel')).toEqual({
      steps: [
        { key: 'open', pressed: false },
        { key: 'shut', pressed: false },
      ],
      exits: [],
    });
  });
});
