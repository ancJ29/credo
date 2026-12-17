import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { sentenceOf } from './Gallery';
import { ENTRIES, slugOf } from './entries';
import { BASE, open, about } from '../../tests/gallery';

// The side list remembers its folds in the browser: none carries over to the next test.
afterEach(() => {
  window.localStorage.removeItem('credo-gallery-folds');
});

describe('Gallery', () => {
  // Walks every entry: 30 s (item 671). 4.2 s alone on the Mac, 8.6 s under the gate's load
  // (cmd-bc9ee9); the runner's whole ui step ran about six times slower than the Mac's (527 s
  // against 85 s, 2026-12-01), so about 25 s there: 30 s keeps the margin.
  it('an entry’s “instead” names an entry that exists, and the panel links to its address', () => {
    const withInstead = ENTRIES.filter((entry) => entry.instead !== undefined);
    expect(withInstead.length).toBeGreaterThan(0);
    for (const entry of withInstead) {
      const target = ENTRIES.find(({ name }) => name === entry.instead);
      expect(target, `${entry.name} instead ${entry.instead}`).toBeDefined();
      expect(target?.name).not.toBe(entry.name);

      open(`${BASE}/${slugOf(entry.group)}/${slugOf(entry.name)}`);
      const link = about().getByRole('link', { name: entry.instead });
      expect(link.getAttribute('href')).toBe(
        `${BASE}/${slugOf(target!.group)}/${slugOf(target!.name)}?language=vi&theme=steel`,
      );
      cleanup();
    }

    open(`${BASE}/atoms/field-label`);
    expect(about().queryByText(/^Instead:/)).not.toBeNull();
    cleanup();
    open(`${BASE}/atoms/back-link`);
    expect(about().queryByText(/^Instead:/)).toBeNull();
  }, 30_000);

  // Walks every entry: 30 s (item 671). One test a group, so each walks a share: the slowest took
  // 1.5 s alone on the Mac (2026-12-01); six times slower on the runner (527 s against 85 s) is
  // about 9 s, near the old 10 s, so it is lifted to 30 s too.
  it.each([...new Set(ENTRIES.map((entry) => entry.group))])(
    'the side panel shows the part’s use lines under its description, before its props, %s',
    (group) => {
      for (const entry of ENTRIES.filter((each) => each.group === group)) {
        open(`${BASE}/${slugOf(entry.group)}/${slugOf(entry.name)}`);
        const side = about();
        const use = side.getByRole('heading', { level: 3, name: 'Use when' });
        const dont = side.getByRole('heading', { level: 3, name: 'Don’t use when' });
        for (const line of [...entry.useWhen, ...entry.dontUseWhen]) {
          expect(side.getByText(line), entry.name).toBeDefined();
        }
        const before = (a: Node, b: Node) =>
          Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
        expect(before(side.getByText(sentenceOf(entry.description).first), use), entry.name).toBe(
          true,
        );
        expect(before(use, dont), entry.name).toBe(true);
        // The list a part has, under the heading its kind of entry has; the charter has none.
        const heading =
          entry.drawnFrom !== undefined ? 'Drawn from' : (entry.propsHeading ?? 'Props');
        if (entry.drawnFrom !== undefined || entry.props !== undefined) {
          expect(
            before(dont, side.getByRole('heading', { level: 3, name: heading })),
            entry.name,
          ).toBe(true);
        }
        cleanup();
      }
    },
    30_000,
  );
});
