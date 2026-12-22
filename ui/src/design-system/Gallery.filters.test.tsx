import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DICTIONARIES } from '../i18n';
import { choose } from '../../tests/choose';
import { BASE, drawn, framed, open, stateNames, user } from '../../tests/gallery';
import { atWidth } from '../../tests/width';
import { ENTRIES } from './entries';

const { vi: words } = DICTIONARIES;

afterEach(() => {
  window.localStorage.removeItem('credo-gallery-folds');
});

describe('Gallery: the filter parts', () => {
  it('the several-at-once select is drawn at each of its states and a choice changes what it says', async () => {
    open(`${BASE}/atoms/count-select`);
    expect(stateNames()).toEqual(['None chosen', 'One chosen', 'Several chosen']);

    const none = framed('None chosen, at the PC’s width', 'wide');
    const box = none.getByRole('combobox', { name: words.orders.filterStatus });
    expect(box.getAttribute('placeholder')).toBe(words.staff.statusAll);
    await user.click(box);
    await user.click(await none.findByRole('option', { name: 'Mới' }));
    await user.click(await none.findByRole('option', { name: 'Đã giao' }));
    expect(none.getByText('2 trạng thái')).toBeDefined();

    const one = framed('One chosen, at the PC’s width', 'wide');
    expect(one.getAllByText('Mới').length).toBeGreaterThan(0);
    const several = framed('Several chosen, at the PC’s width', 'wide');
    expect(several.getByText('2 trạng thái')).toBeDefined();
  });

  it('the filter samples say their own words in English too', () => {
    const entry = ENTRIES.find(({ name }) => name === 'CountSelect')!;
    drawn(entry, 'en');
    const frame = screen.getByTitle<HTMLIFrameElement>('Several chosen, at the PC’s width');
    atWidth('wide');
    act(() => {
      fireEvent.load(frame);
    });
    expect(frame.contentDocument!.body.textContent).toContain('2 statuses');
  });

  it('the range filter is drawn at each of its states: a preset sets the box and lights, pressed again it clears', () => {
    open(`${BASE}/molecules/days-filter`);
    expect(stateNames()).toEqual(['No range', 'A preset', 'Its own days']);

    const empty = framed('No range, at the tablet’s width', 'rows');
    const field = empty.getByLabelText(words.orders.day, { selector: 'button' });
    expect(field.textContent).toBe(words.staff.pickAll);
    fireEvent.click(empty.getByRole('button', { name: words.fields.presetThisWeek }));
    expect(field.textContent).toBe('21/12/2026 – 27/12/2026');
    fireEvent.click(empty.getByRole('button', { name: words.fields.presetThisWeek }));
    expect(field.textContent).toBe(words.staff.pickAll);

    const preset = framed('A preset, at the tablet’s width', 'rows');
    expect(
      preset
        .getByRole('button', { name: words.fields.presetThisWeek })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    const own = framed('Its own days, at the tablet’s width', 'rows');
    expect(own.queryAllByRole('button', { pressed: true })).toHaveLength(0);
  });

  it('the filter bar draws its statuses counted, “More” with a switch and two ranges, and the link, each pressed', async () => {
    open(`${BASE}/molecules/filter-bar`);

    const counted = framed('Statuses counted, at the tablet’s width', 'rows');
    expect(counted.getByText('2 trạng thái')).toBeDefined();
    await user.click(counted.getByRole('button', { name: words.staff.filtersClear }));
    expect(counted.queryByText('2 trạng thái')).toBeNull();

    const more = framed('More with ranges, at the tablet’s width', 'rows');
    await user.click(more.getByRole('button', { name: new RegExp(words.staff.filterMore) }));
    const popover = within(await more.findByRole('dialog'));
    const late = popover.getByRole('switch', { name: words.orders.late });
    expect((late as HTMLInputElement).checked).toBe(true);
    await user.click(late);
    expect((late as HTMLInputElement).checked).toBe(false);
    await choose(
      user,
      popover.getByRole('combobox', { name: words.orders.driver }),
      'Nguyễn Văn An',
    );
    // the ordered range holds a week, the delivery range none: a preset sets it
    const presets = popover.getAllByRole('button', { name: words.fields.presetToday });
    await user.click(presets[1]);
    expect(popover.getAllByRole('button', { pressed: true }).length).toBe(2);
    await user.keyboard('{Escape}');
    await user.click(more.getByRole('button', { name: words.staff.filtersClear }));
    expect(more.queryByRole('button', { name: words.staff.filtersClear })).toBeNull();

    const link = framed('The link, at the tablet’s width', 'rows');
    await user.click(link.getByRole('button', { name: words.staff.filterLink }));
    expect(await link.findByRole('button', { name: words.staff.filterLinkCopied })).toBeDefined();
  });

  it('the filter drawer draws a select section and a range section, each pressed into a draft', async () => {
    open(`${BASE}/organisms/filter-drawer`);
    expect(stateNames()).toEqual(['Bare', 'Set', 'A select section', 'A range section']);

    const select = framed('A select section, at the phone’s width', 'phone');
    await user.click(select.getByRole('button', { name: words.staff.filterButton }));
    const picker = within(select.getByRole('dialog', { name: words.staff.filterDrawerTitle }));
    await user.click(picker.getByRole('combobox', { name: words.orders.customer }));
    await user.click(await picker.findByRole('option', { name: 'Trần Thị Bình' }));
    await user.click(picker.getByRole('button', { name: /^(Show|Xem)/ }));
    expect(
      select.getByRole('button', { name: new RegExp(`${words.staff.filterButton}.*\\d`) }),
    ).toBeDefined();

    const range = framed('A range section, at the phone’s width', 'phone');
    await user.click(range.getByRole('button', { name: words.staff.filterButton }));
    const sheet = within(range.getByRole('dialog', { name: words.staff.filterDrawerTitle }));
    await user.click(sheet.getByRole('radio', { name: words.fields.presetThisWeek }));
    expect(sheet.getByLabelText(words.orders.day, { selector: 'button' }).textContent).toBe(
      '21/12/2026 – 27/12/2026',
    );
    await user.click(sheet.getByRole('button', { name: /^(Show|Xem)/ }));
    expect(
      range.getByRole('button', { name: new RegExp(`${words.staff.filterButton}.*\\d`) }),
    ).toBeDefined();
  });
});
