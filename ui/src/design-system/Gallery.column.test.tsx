import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { ENTRIES, KIND_OF_PAGE, slugOf } from './entries';
import { Gallery, sentenceOf } from './Gallery';
import { GUIDELINE } from './guideline';

const BASE = '/48b74d079/gallery';
const user = userEvent.setup({ delay: null });

afterEach(cleanup);

/** The gallery opened at an entry, its right column returned. */
function column(group: string, name: string) {
  render(
    <MemoryRouter initialEntries={[`${BASE}/${slugOf(group)}/${slugOf(name)}`]}>
      <Gallery test />
    </MemoryRouter>,
  );
  return within(screen.getByRole('complementary', { name: 'About this part' }));
}

const heads = (side: ReturnType<typeof column>) =>
  side.getAllByRole('heading', { level: 3 }).map((head) => head.textContent);

describe('Gallery, the right column as a part’s page', () => {
  it('every name in every “Drawn from” is an entry, none twice, and no entry has both lists', () => {
    const names = new Set(ENTRIES.map(({ name }) => name));
    const pages = ENTRIES.filter(({ drawnFrom }) => drawnFrom !== undefined);
    expect(pages.length).toBeGreaterThan(0);
    for (const { name, drawnFrom, props } of pages) {
      expect(props, name).toBeUndefined();
      expect(new Set(drawnFrom).size, name).toBe(drawnFrom!.length);
      for (const each of drawnFrom!) expect(names.has(each), `${name}: ${each}`).toBe(true);
    }
  });

  it('every kind of page, and the page base, says what it is drawn from; the list page lists what its states draw', () => {
    for (const entry of ENTRIES.filter(
      ({ kind, name }) => kind === KIND_OF_PAGE || name === 'The page base',
    )) {
      expect(entry.drawnFrom?.length, entry.name).toBeGreaterThan(0);
    }
    const list = ENTRIES.find(({ name }) => name === 'The list page')!;
    for (const part of [
      'TitleRow',
      'SearchBox',
      'FilterDrawer',
      'FilterBar',
      'RecordList',
      'Sheet',
      'Dialog',
    ]) {
      expect(list.drawnFrom, part).toContain(part);
    }
  });

  it('a page’s right column has “Drawn from”, each name a link to its entry, and no “Props”', async () => {
    const side = column('Pages', 'The list page');
    expect(heads(side)).toContain('Drawn from');
    expect(heads(side)).not.toContain('Props');
    const list = ENTRIES.find(({ name }) => name === 'The list page')!;
    for (const name of list.drawnFrom!) {
      const part = ENTRIES.find((entry) => entry.name === name)!;
      expect(side.getByRole('link', { name }).getAttribute('href'), name).toBe(
        `${BASE}/${slugOf(part.group)}/${slugOf(part.name)}`,
      );
    }
    await user.click(side.getByRole('link', { name: 'TitleRow' }));
    expect(screen.getByRole('heading', { level: 2, name: 'TitleRow' })).toBeDefined();
  });

  it('the charter has no props line, and a Foundations entry names its list for what it is', () => {
    expect(heads(column('Start here', 'The charter'))).not.toContain('Props');
    cleanup();
    const values = column('Foundations', 'Values');
    expect(heads(values)).toContain('Tokens');
    expect(heads(values)).not.toContain('Props');
    cleanup();
    expect(heads(column('Foundations', 'Fields'))).toContain('Mantine pieces');
    for (const entry of ENTRIES.filter(({ group }) => group === 'Foundations')) {
      expect(entry.props, entry.name).toBeDefined();
      expect(entry.propsHeading, entry.name).toBeDefined();
    }
  });

  it('a part keeps its “Props”, after “Takes from a screen”', () => {
    const side = column('Atoms', 'ActionButton');
    const order = heads(side);
    expect(order).toContain('Props');
    expect(order).not.toContain('Drawn from');
    expect(order.indexOf('Takes from a screen')).toBeGreaterThan(-1);
    expect(order.indexOf('Props')).toBeGreaterThan(order.indexOf('Takes from a screen'));
  });

  it('a long description shows its first sentence and the rest behind “More”, and “Less” closes it again', async () => {
    const entry = ENTRIES.find(({ name }) => name === 'SectionCard')!;
    const { first } = sentenceOf(entry.description);
    const side = column('Organisms', 'SectionCard');
    expect(side.getByText(first)).toBeDefined();
    expect(side.queryByText(entry.description)).toBeNull();
    const more = side.getByRole('button', { name: 'More' });
    expect(more.getAttribute('aria-expanded')).toBe('false');

    await user.click(more);
    expect(side.getByText(entry.description)).toBeDefined();
    const less = side.getByRole('button', { name: 'Less' });
    expect(less.getAttribute('aria-expanded')).toBe('true');

    await user.click(less);
    expect(side.queryByText(entry.description)).toBeNull();
    expect(side.getByText(first)).toBeDefined();
  });

  it('a description of one sentence has no “More”', () => {
    const entry = ENTRIES.find(({ name }) => name === 'FieldPair')!;
    const side = column('Pages', 'FieldPair');
    expect(side.getByText(entry.description)).toBeDefined();
    expect(side.queryByRole('button', { name: 'More' })).toBeNull();
  });

  it('a description is cut at its first sentence, and one with no second is whole', () => {
    expect(sentenceOf('One. Two. Three.')).toEqual({ first: 'One.', rest: 'Two. Three.' });
    expect(sentenceOf('Only one.')).toEqual({ first: 'Only one.', rest: '' });
    expect(sentenceOf('No stop')).toEqual({ first: 'No stop', rest: '' });
  });

  it('“Show” offers “All” and “One at a time”', () => {
    const side = column('Organisms', 'DoorCard');
    expect(side.getByRole('button', { name: 'All' })).toBeDefined();
    expect(side.queryByRole('button', { name: 'Side by side' })).toBeNull();
  });

  it('the charter tells the human and a partner where a screen’s look is, and where the pickers are', () => {
    const line = GUIDELINE.charter.lookHere.find(({ need }) => /human or a partner/.test(need))!;
    expect(line.where).toContain('Pages');
    expect(line.where).toContain(KIND_OF_PAGE);
    expect(line.where).toMatch(/phone/);
    expect(line.where).toContain('top of the right column');
    column('Start here', 'The charter');
    expect(screen.getByText(`${line.need}.`)).toBeDefined();
    expect(screen.getByText(line.where, { exact: false })).toBeDefined();
  });
});
