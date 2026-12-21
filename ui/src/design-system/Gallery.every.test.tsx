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
  // One test an entry with an “instead”, so none carries the whole loop: the single test that did
  // timed out at 30 s on GitHub's runner (37.9 s in `ci` run 50720081189, 31.6 s in the morning's
  // single job, 18.6 s on the Mac). Each draws one entry, under the package's own limit.
  const withInstead = ENTRIES.filter((entry) => entry.instead !== undefined);

  it('has entries with an “instead”', () => {
    expect(withInstead.length).toBeGreaterThan(0);
  });

  it.each(withInstead.map((entry) => [entry.name, entry] as const))(
    'an entry’s “instead” names an entry that exists, and the panel links to its address, %s',
    (_name, entry) => {
      const target = ENTRIES.find(({ name }) => name === entry.instead);
      expect(target, `${entry.name} instead ${entry.instead}`).toBeDefined();
      expect(target?.name).not.toBe(entry.name);

      open(`${BASE}/${slugOf(entry.group)}/${slugOf(entry.name)}`);
      const link = about().getByRole('link', { name: entry.instead });
      expect(link.getAttribute('href')).toBe(
        `${BASE}/${slugOf(target!.group)}/${slugOf(target!.name)}?language=vi&theme=steel`,
      );
    },
  );

  it('shows “Instead:” for an entry that has one and none for an entry that has none', () => {
    open(`${BASE}/atoms/field-label`);
    expect(about().queryByText(/^Instead:/)).not.toBeNull();
    cleanup();
    open(`${BASE}/atoms/back-link`);
    expect(about().queryByText(/^Instead:/)).toBeNull();
  });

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
