import { describe, expect, it } from 'vitest';
import { FLOW_COLOURS, FLOW_ICONS } from './flow-config';
import { colourValues, STAGE_LOOKS, STATUS_COLOURS } from './status-colours';

const HEX = /^#[0-9a-f]{6}$/;

describe('the colours a status takes', () => {
  it('holds a table of exactly the thirteen colour names a company may choose, each with five fixed values and a name in both languages', () => {
    expect(Object.keys(STATUS_COLOURS).sort()).toEqual([...FLOW_COLOURS].sort());
    expect(FLOW_COLOURS).toHaveLength(13);
    for (const name of FLOW_COLOURS) {
      const { tint, border, text, solid, hover, label } = STATUS_COLOURS[name];
      for (const value of [tint, border, text, solid, hover]) expect(value).toMatch(HEX);
      expect(label.vi.length).toBeGreaterThan(0);
      expect(label.en.length).toBeGreaterThan(0);
    }
  });

  it('gives each colour a name of its own in each language, so the picker never shows two alike', () => {
    for (const language of ['vi', 'en'] as const) {
      const labels = Object.values(STATUS_COLOURS).map(({ label }) => label[language]);
      expect(new Set(labels).size).toBe(labels.length);
    }
  });

  it('reads a colour’s values by its name, and none for a name that is not one of the thirteen, an inherited one included', () => {
    expect(colourValues('info')).toBe(STATUS_COLOURS.info);
    expect(colourValues('hue-9')?.label.en).toBe('Ochre');
    expect(colourValues('pink')).toBeUndefined();
    expect(colourValues('')).toBeUndefined();
    expect(colourValues('constructor')).toBeUndefined();
    expect(colourValues('toString')).toBeUndefined();
  });
});

describe('the look of a stage’s own status', () => {
  it('names a colour of the table and an icon of the list for each stage, never a hex', () => {
    expect(Object.keys(STAGE_LOOKS)).toEqual([
      'draft',
      'confirmed',
      'fulfilled',
      'cancelled',
      'waiting',
      'delivered',
    ]);
    for (const { colour, icon } of Object.values(STAGE_LOOKS)) {
      expect(FLOW_COLOURS).toContain(colour);
      expect(FLOW_ICONS).toContain(icon);
    }
  });

  it('draws an order and its delivery alike where they end the same way', () => {
    expect(STAGE_LOOKS.fulfilled).toEqual(STAGE_LOOKS.delivered);
    expect(STAGE_LOOKS.cancelled).toEqual({ colour: 'danger', icon: 'circle-x' });
  });
});
