import { FLOW_COLOURS } from '@credo/shared';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { RIGHTS_BOXES } from '../../tests/rights';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { Gallery } from './Gallery';
import { SAMPLES } from './samples';

const BASE = '/48b74d079/gallery';
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Gallery test />
    </MemoryRouter>,
  );
const part = () => within(screen.getByRole('article'));
const figure = (name: string) => within(part().getByRole('figure', { name }));

describe('Gallery, the samples', () => {
  it('ActionButton draws itself busy, disabled, wide on a phone and with an icon', () => {
    open(`${BASE}/atoms/action-button`);
    const names = part()
      .getAllByRole('figure')
      .map((each) => each.getAttribute('aria-label'));
    expect(names).toEqual([
      'Main',
      'Other',
      'Quiet',
      'Danger',
      'Quiet danger',
      'Busy',
      'Disabled',
      'Wide, on a phone',
      'With an icon',
      'In a colour',
    ]);
    const busy = figure('Busy').getByRole('button');
    expect(busy.hasAttribute('data-loading')).toBe(true);
    expect(figure('Disabled').getByRole('button').hasAttribute('disabled')).toBe(true);
    expect(figure('With an icon').getByRole('button').querySelector('svg')).not.toBeNull();
    const colours = figure('In a colour').getAllByRole('button');
    expect(colours).toHaveLength(2 * (FLOW_COLOURS.length + 1));
    // A coloured main is a status button filled in its colour, a coloured other one outlined in it; the two with no colour keep the default look (no `data-look`).
    expect(colours.filter((one) => one.getAttribute('data-look') === 'filled')).toHaveLength(
      FLOW_COLOURS.length,
    );
    expect(colours.filter((one) => one.getAttribute('data-look') === 'outline')).toHaveLength(
      FLOW_COLOURS.length,
    );
    expect(colours.filter((one) => one.getAttribute('data-look') === null)).toHaveLength(2);
    const frame = part().getByTitle<HTMLIFrameElement>('Wide, on a phone, at the phone’s width');
    atWidth('phone');
    act(() => {
      fireEvent.load(frame);
    });
    const wide = within(frame.contentDocument!.body).getByRole('button', { name: SAMPLES.vi.save });
    expect(wide.getAttribute('style')).toContain('width: 100%');
  });

  it('FormMessage draws a message with an act under its words', () => {
    open(`${BASE}/molecules/form-message`);
    const withAct = figure('With an act');
    expect(withAct.getByRole('alert').textContent).toContain(SAMPLES.vi.messages['Error']);
    expect(withAct.getByRole('button', { name: DICTIONARIES.vi.common.retry })).toBeDefined();
  });

  it('PageState’s failed picture says the failed load’s message', () => {
    open(`${BASE}/organisms/page-state`);
    expect(figure('Failed').getByRole('alert').textContent).toBe(DICTIONARIES.vi.common.loadFailed);
  });

  it('TurnUpright’s sample is the line a phone held sideways reads', () => {
    open(`${BASE}/organisms/turn-upright`);
    expect(figure('Held sideways').getByRole('alert').textContent).toBe(
      DICTIONARIES.vi.common.turnUpright,
    );
  });

  it('the phone plates of the tallies, the bar’s note and the goods under a tab’s line draw them', () => {
    const inFrame = (path: string, state: string) => {
      open(`${BASE}/organisms/${path}`);
      const frame = part().getByTitle<HTMLIFrameElement>(`${state}, at the phone’s width`);
      atWidth('phone');
      act(() => {
        fireEvent.load(frame);
      });
      const inside = within(frame.contentDocument!.body);
      return inside;
    };
    const tallies = inFrame('page-tabs', 'Tallies, on a phone');
    expect(tallies.getAllByRole('tab')).toHaveLength(3);
    fireEvent.click(tallies.getAllByRole('tab')[1]);
    expect(tallies.getAllByRole('tab')[1].getAttribute('aria-selected')).toBe('true');
    cleanup();
    const bar = inFrame('bottom-bar', 'With a note, on a phone');
    expect(bar.getByText(SAMPLES.vi.shopAddress)).toBeDefined();
    cleanup();
    const goods = inFrame('record-lines', 'Under a tab’s line, on a phone');
    expect(goods.getByText(SAMPLES.vi.lines[0].name)).toBeDefined();
  });

  it('RightsBox’s samples tick a right, turn a position’s dot back to a dash, and say what a right needs', async () => {
    open(`${BASE}/organisms/rights-box`);
    const { permissions } = DICTIONARIES.vi;
    const user = userEvent.setup({ delay: null });
    const tick = figure('A department’s ticks').getByRole('checkbox', {
      name: permissions.staff_canCreate,
    });
    await user.click(tick);
    await waitFor(() => expect((tick as HTMLInputElement).checked).toBe(true));
    expect(
      figure('A right that needs another').getByText(
        permissions.needs
          .replace('{{rights}}', permissions.act.create)
          .replace('{{what}}', `“${permissions.act.view}”`),
      ),
    ).toBeTruthy();
    const position = figure('A position’s dash and dots');
    const create = position.getByRole<HTMLInputElement>('checkbox', {
      name: permissions.staff_canCreate,
    });
    // the departments differ on it and the position refuses it: a dot; pressed, it goes back to the dash
    expect(create.checked).toBe(false);
    expect(create.indeterminate).toBe(false);
    await user.click(create);
    await waitFor(() => expect(create.indeterminate).toBe(true));
    expect(position.getByText(permissions.dependsDepartment)).toBeTruthy();
    const person = figure('A person’s dots');
    expect(
      person.getByRole<HTMLInputElement>('checkbox', { name: permissions.staff_canView }).checked,
    ).toBe(false);
    expect(person.getAllByText(permissions.differsPerson).length).toBeGreaterThan(0);
    // the customers' rights and the tick of the whole box
    const customers = RIGHTS_BOXES.find((one) => one.area === 'customers')!;
    expect(figure('The customers’ box').getAllByRole('checkbox')).toHaveLength(
      customers.first.length + customers.second.length + 1,
    );
  });

  it('RightsBox’s sample “Folded on a phone” is a closed row with the rights as its line and the dot on its head', () => {
    open(`${BASE}/organisms/rights-box`);
    const { permissions } = DICTIONARIES.vi;
    const frame = part().getByTitle<HTMLIFrameElement>('Folded on a phone, at the phone’s width');
    atWidth('phone');
    act(() => {
      fireEvent.load(frame);
    });
    const folded = within(frame.contentDocument!.body);
    expect(folded.getByRole('button', { name: permissions.area.staff })).toBeTruthy();
    expect(frame.contentDocument!.querySelectorAll('[data-head-dot]')).toHaveLength(1);
  });

  it('RightsBox’s samples show the tick of a whole box ticked, empty, read only and pale, and a press changes the box; a box of one right has none', async () => {
    open(`${BASE}/organisms/rights-box`);
    const { permissions } = DICTIONARIES.vi;
    const user = userEvent.setup({ delay: null });
    const whole = (state: string, area: keyof typeof permissions.area) =>
      figure(state).getByRole<HTMLInputElement>('checkbox', {
        name: permissions.all.replace('{{area}}', permissions.area[area]),
      });
    expect(whole('A whole box ticked', 'staff').checked).toBe(true);
    expect(whole('A whole box empty', 'staff').checked).toBe(false);
    expect(whole('A whole box empty', 'staff').indeterminate).toBe(false);
    expect(whole('A box read only', 'staff').disabled).toBe(true);
    expect(whole('A position’s pale dash', 'staff').indeterminate).toBe(true);
    expect(
      figure('A position’s pale dash')
        .getByRole('group', { name: permissions.area.staff })
        .querySelector('[data-depends]'),
    ).toBeTruthy();
    expect(
      figure('A box of one right').queryByRole('checkbox', {
        name: permissions.all.replace('{{area}}', permissions.area.settings),
      }),
    ).toBeNull();
    const empty = whole('A whole box empty', 'staff');
    await user.click(empty);
    await waitFor(() => expect(empty.checked).toBe(true));
    await user.click(empty);
    await waitFor(() => expect(empty.checked).toBe(false));
    const pale = whole('A position’s pale dash', 'staff');
    await user.click(pale);
    await waitFor(() => expect(pale.checked).toBe(true));
  });

  it('English samples keep a record’s data as it is in Vietnamese, only the app’s words change', () => {
    window.localStorage.setItem('credo-gallery-language', 'en');
    open(`${BASE}/pages/the-page-base`);
    const page = within(part().getByRole('figure', { name: 'A page, from parts' }));
    expect(page.getAllByText(SAMPLES.vi.people[1].name).length).toBeGreaterThan(0);
    expect(
      page.getByRole('columnheader', { name: DICTIONARIES.en.lists.columns.name }),
    ).toBeDefined();
    for (const key of ['person', 'shop', 'departmentValue', 'staffMember', 'shortName'] as const)
      expect(SAMPLES.en[key]).toBe(SAMPLES.vi[key]);
    expect(SAMPLES.en.lines).toEqual(SAMPLES.vi.lines);
    expect(SAMPLES.en.save).not.toBe(SAMPLES.vi.save);
    window.localStorage.removeItem('credo-gallery-language');
  });
});
