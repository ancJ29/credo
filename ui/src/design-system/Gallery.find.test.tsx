import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { Gallery } from './Gallery';
import { ENTRIES, GROUPS, slugOf as slug } from './entries';

const BASE = '/48b74d079/gallery';
const user = userEvent.setup({ delay: null });

function open(path = BASE) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Gallery test />
    </MemoryRouter>,
  );
}

const list = () => within(screen.getByRole('navigation', { name: 'Parts' }));
const box = () => list().getByRole<HTMLInputElement>('textbox', { name: 'Search the parts' });
const names = () =>
  list()
    .queryAllByRole('link')
    .map((link) => link.textContent);

afterEach(() => {
  window.localStorage.removeItem('credo-gallery-folds');
});

describe('Gallery, finding a part', () => {
  it('the search reads a part’s use lines, props and contract, and says where it hit', async () => {
    open();
    // [typed, the parts it finds, the part to read, the line under it (none: null)]
    const searches: [string, string[], string, string | null][] = [
      // a word only a use line holds (each typed word may sit in any line of a part)
      [
        'password once',
        ['Fields', 'The confirm page', 'PageShell', 'CopyText', 'Dialog'],
        'CopyText',
        'A page shows a link or a password once, to be sent on: give t…',
      ],
      // a prop's name
      [
        'titleless',
        ['PageHeader'],
        'PageHeader',
        '…ck · phoneAct?: ReactNode · titleless?: boolean · card?: RecordCa…',
      ],
      // a word only a contract's line holds (Fold: its `once` line says "already" and "drawn")
      [
        'already drawn',
        ['IdentityFields', 'The import page', 'The menu page', 'Fold', 'SectionCard', 'PageHeader'],
        'PageHeader',
        '…meaning): That the title is already drawn (a phone’s title row)…',
      ],
      // a word only a state's name holds: the part is found, with no line under it
      ['shadows', ['Values'], 'Values', null],
    ];
    for (const [typed, found, part, line] of searches) {
      await user.clear(box());
      await user.type(box(), typed);
      expect(names()).toEqual(found);
      // The line sits under its part, outside the link: the link's name stays the part's.
      const under = list().getByRole('link', { name: part }).nextElementSibling;
      expect(under?.tagName === 'DIV' ? under.textContent : null).toBe(line);
    }
  });

  it('says to try the English word when nothing matches', async () => {
    open();
    await user.type(box(), 'Lọc');
    expect(list().queryAllByRole('link')).toHaveLength(0);
    expect(list().getByRole('status').textContent).toBe(
      'No part matchesThe parts are named and described in English: try the English word.',
    );
  });

  it('lists the kinds A to Z in every group, parts A to Z within a kind, and no kind "Headers"', () => {
    open();
    expect(list().queryByRole('button', { name: 'Headers' })).toBeNull();
    for (const group of GROUPS) {
      const region = within(list().getByRole('region', { name: group }));
      const kinds = ENTRIES.filter((entry) => entry.group === group && entry.kind !== undefined);
      const wanted = [...new Set(kinds.map((entry) => entry.kind!))].sort();
      const shownKinds = region
        .queryAllByRole('region')
        .map((each) => each.getAttribute('aria-label'));
      expect(shownKinds).toEqual(wanted);
      // Each kind's parts run A to Z.
      for (const kind of wanted) {
        const shown = within(region.getByRole('region', { name: kind }))
          .getAllByRole('link')
          .map((link) => link.textContent);
        expect(shown, `${group}/${kind}`).toEqual([...shown].sort());
      }
    }
  });

  it('never folds shut the group and kind holding the open part, and keeps the person’s other folds', () => {
    const inKind = ENTRIES.find((entry) => entry.kind !== undefined)!;
    const other = ENTRIES.find((entry) => entry.group !== inKind.group)!;
    window.localStorage.setItem(
      'credo-gallery-folds',
      JSON.stringify([inKind.group, `${inKind.group}/${inKind.kind!}`, other.group]),
    );
    open(`${BASE}/${slug(inKind.group)}/${slug(inKind.name)}`);
    const expanded = (name: string) =>
      list().getByRole('button', { name }).getAttribute('aria-expanded');
    expect(expanded(inKind.group)).toBe('true');
    expect(expanded(inKind.kind!)).toBe('true');
    expect(list().getByRole('link', { name: inKind.name }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(expanded(other.group)).toBe('false');
    expect(JSON.parse(window.localStorage.getItem('credo-gallery-folds')!)).toEqual([
      inKind.group,
      `${inKind.group}/${inKind.kind!}`,
      other.group,
    ]);
  });

  it('keeps the folds a person closed in the browser, as the theme is kept', async () => {
    const first = open();
    await user.click(list().getByRole('button', { name: 'Atoms' }));
    expect(JSON.parse(window.localStorage.getItem('credo-gallery-folds')!)).toEqual(['Atoms']);
    first.unmount();

    open();
    expect(list().getByRole('button', { name: 'Atoms' }).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(list().getByRole('button', { name: 'Molecules' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
  });

  it('forgets folds the browser holds in a form it cannot read', () => {
    for (const bad of ['not json', '{"a":1}', '[1,"Atoms"]']) {
      window.localStorage.setItem('credo-gallery-folds', bad);
      const view = open();
      expect(list().getByRole('button', { name: 'Molecules' }).getAttribute('aria-expanded')).toBe(
        'true',
      );
      expect(list().getByRole('button', { name: 'Atoms' }).getAttribute('aria-expanded')).toBe(
        bad === '[1,"Atoms"]' ? 'false' : 'true',
      );
      view.unmount();
    }
  });

  it('the hide button says its words in each state', async () => {
    open();
    const button = screen.getByRole('button', { name: 'Hide the list' });
    expect(button.textContent).toBe('Hide the list');
    await user.click(button);
    expect(screen.getByRole('button', { name: 'Show the list' }).textContent).toBe('Show the list');
  });
});
