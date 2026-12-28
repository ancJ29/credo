import type { FlowConfig } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { stepDiffs } from './settingsFileDiff';

const step = (key: string) => ({ key, stage: 'open', word: { vi: key, en: `${key}!` } });
const line = (kinds: Record<string, string[]>) =>
  ({
    kinds: Object.fromEntries(
      Object.entries(kinds).map(([kind, keys]) => [kind, { statuses: keys.map(step) }]),
    ),
  }) as unknown as FlowConfig;

describe('the steps a settings file would change', () => {
  it('lists the steps of a kind only one side has, as added or as taken out', () => {
    const rows = stepDiffs(line({ order: ['new'] }), line({ delivery: ['sent'] }), 'en');
    expect(rows.map(({ name, now, file }) => [name, now?.word, file?.word])).toEqual([
      ['new! (order/new)', 'new / new!', undefined],
      ['sent! (delivery/sent)', undefined, 'sent / sent!'],
    ]);
  });
});
