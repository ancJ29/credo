import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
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
      'Busy',
      'Disabled',
      'Wide, on a phone',
      'With an icon',
    ]);
    const busy = figure('Busy').getByRole('button');
    expect(busy.hasAttribute('data-loading')).toBe(true);
    expect(figure('Disabled').getByRole('button').hasAttribute('disabled')).toBe(true);
    expect(figure('With an icon').getByRole('button').querySelector('svg')).not.toBeNull();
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

  it('RightsBox’s samples tick a right, refuse one as a position, and say what a right needs', async () => {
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
        `${permissions.act.create}: ${permissions.needs.replace('{{what}}', permissions.customers_canView)}`,
      ),
    ).toBeTruthy();
    const name = 'A position’s choices';
    const group = figure(name).getByRole('radiogroup', {
      name: `${name}: ${permissions.staff_canView}`,
    });
    await user.click(within(group).getByRole('radio', { name: permissions.refuse }));
    await waitFor(() =>
      expect(
        within(group).getByRole<HTMLInputElement>('radio', { name: permissions.refuse }).checked,
      ).toBe(true),
    );
    await user.click(within(group).getByRole('radio', { name: permissions.followDepartment }));
    await waitFor(() =>
      expect(
        within(group).getByRole<HTMLInputElement>('radio', { name: permissions.followDepartment })
          .checked,
      ).toBe(true),
    );
    expect(figure('The customers’ box').getAllByRole('checkbox')).toHaveLength(4);
  });

  it('RightsTable’s department sample ticks a right when a person presses its box', async () => {
    open(`${BASE}/organisms/rights-table`);
    const box = figure('A department’s ticks').getByRole('checkbox', {
      name: DICTIONARIES.vi.permissions.customers_canEdit,
    });
    expect((box as HTMLInputElement).checked).toBe(false);
    await userEvent.setup({ delay: null }).click(box);
    await waitFor(() => expect((box as HTMLInputElement).checked).toBe(true));
  });

  it('RightsTable’s person sample refuses a right when a person chooses it, then follows again', async () => {
    open(`${BASE}/organisms/rights-table`);
    const name = 'A person’s choices and what each comes to';
    const group = figure(name).getByRole('radiogroup', {
      name: `${name}: ${DICTIONARIES.vi.permissions.customers_canView}`,
    });
    const user = userEvent.setup({ delay: null });
    const radio = (word: string) =>
      within(group).getByRole<HTMLInputElement>('radio', { name: word });
    const { refuse, follow } = DICTIONARIES.vi.permissions;
    expect(radio(DICTIONARIES.vi.permissions.allow).checked).toBe(true);
    await user.click(radio(refuse));
    await waitFor(() => expect(radio(refuse).checked).toBe(true));
    await user.click(radio(follow));
    await waitFor(() => expect(radio(follow).checked).toBe(true));
  });

  it('RightsTable’s phone sample opens a record’s folded row to the rights it holds', async () => {
    open(`${BASE}/organisms/rights-table`);
    const frame = part().getByTitle<HTMLIFrameElement>(
      'A phone’s folded rows, at the phone’s width',
    );
    atWidth('phone');
    act(() => {
      fireEvent.load(frame);
    });
    const onPhone = within(frame.contentDocument!.body);
    const head = await onPhone.findByRole('button', { name: /^Khách hàng/ });
    expect(head.getAttribute('aria-expanded')).toBe('false');
    await userEvent.setup({ delay: null }).click(head);
    await waitFor(() => expect(head.getAttribute('aria-expanded')).toBe('true'));
    expect(await onPhone.findByText(DICTIONARIES.vi.permissions.customers_canEdit)).toBeDefined();
  });

  it('English samples keep a record’s data as it is in Vietnamese, only the app’s words change', () => {
    window.localStorage.setItem('credo-gallery-language', 'en');
    open(`${BASE}/pages/the-page-base`);
    const page = within(part().getByRole('figure', { name: 'A page, from parts' }));
    expect(page.getByRole('link', { name: SAMPLES.vi.people[1].name })).toBeDefined();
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
