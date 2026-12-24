import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { ORDER_ROWS } from '../design-system/tokens';
import {
  OrderChips,
  OrderPhoneList,
  type OrderChip,
  type OrderGroup,
  type OrderRow,
} from './OrderPhoneList';

const chips: OrderChip[] = [
  { value: 'draft', label: 'Draft', count: 2, solid: '#6d7580' },
  { value: 'confirmed', label: 'New', count: 5, solid: '#2f6fb0' },
];

const row = (key: string, more: Partial<OrderRow> = {}): OrderRow => ({
  key,
  to: `/orders/${key}`,
  name: `Customer ${key}`,
  line: [`DH-${key}`, 'Driver'],
  total: '1,000 VND',
  badge: <span data-status="confirmed">New</span>,
  ...more,
});

describe('OrderChips', () => {
  const drawChips = (chosen: string[], onChoose = vi.fn()) => {
    draw(
      <OrderChips
        all={{ label: 'All', count: 7 }}
        chips={chips}
        chosen={chosen}
        onChoose={onChoose}
        label="Status"
      />,
    );
    return onChoose;
  };

  it('draws "All" first and a chip a status, each with its word and its count, in a group named by its label', () => {
    drawChips([]);
    const group = screen.getByRole('group', { name: 'Status' });
    expect(
      within(group)
        .getAllByRole('button')
        .map((one) => one.textContent),
    ).toEqual(['All7', 'Draft2', 'New5']);
  });

  it('marks the chosen chip pressed, the others not, and paints its dot white and the others’ in their colour', () => {
    drawChips(['confirmed']);
    const [all, draft, chosen] = screen.getAllByRole('button');
    expect(chosen.getAttribute('aria-pressed')).toBe('true');
    expect(all.getAttribute('aria-pressed')).toBe('false');
    expect(draft.getAttribute('aria-pressed')).toBe('false');
    expect(chosen.style.getPropertyValue('--dot')).toBe(ORDER_ROWS.chosen.text);
    expect(draft.style.getPropertyValue('--dot')).toBe(chips[0].solid);
    expect(all.style.getPropertyValue('--dot')).toBe(ORDER_ROWS.muted);
  });

  it('says the status pressed, and "" for All', async () => {
    const onChoose = drawChips([]);
    const [all, draft] = screen.getAllByRole('button');
    await userEvent.click(draft);
    await userEvent.click(all);
    expect(onChoose.mock.calls).toEqual([['draft'], ['']]);
  });

  it('marks every chosen chip pressed and "All" not, while several are chosen', () => {
    drawChips(['draft', 'confirmed']);
    expect(screen.getAllByRole('button').map((one) => one.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
      'true',
    ]);
  });
});

describe('OrderPhoneList', () => {
  it('draws a section a day, named and headed by its title, and a row each that is the link to its order, with its customer, its line, its total and its badge', () => {
    const groups: OrderGroup[] = [
      { key: 'today', title: 'Today · 2 orders', rows: [row('a'), row('b')] },
      { key: 'before', title: '3 Nov 2026 · 1 orders', rows: [row('c')] },
    ];
    draw(<OrderPhoneList groups={groups} />);

    const today = screen.getByRole('region', { name: 'Today · 2 orders' });
    expect(within(today).getByRole('heading', { level: 3 }).textContent).toBe('Today · 2 orders');
    const links = within(today).getAllByRole('link');
    expect(links.map((one) => one.getAttribute('href'))).toEqual(['/orders/a', '/orders/b']);
    expect(links[0].textContent).toContain('Customer a');
    expect(links[0].textContent).toContain('DH-a · Driver');
    expect(links[0].querySelectorAll('span[class*=part]')).toHaveLength(2);
    expect(links[0].textContent).toContain('1,000 VND');
    expect(within(links[0]).getByText('New').closest('[data-status]')).toBeTruthy();
    expect(screen.getAllByRole('region')).toHaveLength(2);
  });

  it('draws the payment words on a line of their own under the total, and a row without them as before', () => {
    draw(
      <OrderPhoneList
        groups={[
          { key: 'g', title: 'Day', rows: [row('a', { payment: 'Not paid' }), row('b')] },
        ]}
      />,
    );
    const [owing, other] = screen.getAllByRole('link');
    const right = (link: HTMLElement) =>
      [...link.lastElementChild!.children].map((one) => one.textContent);
    expect(right(owing)).toEqual(['1,000 VND', 'Not paid', 'New']);
    expect(right(other)).toEqual(['1,000 VND', 'New']);
  });

  it('draws no total where the person sees no prices', () => {
    draw(
      <OrderPhoneList
        groups={[{ key: 'g', title: 'Day', rows: [row('a', { total: undefined })] }]}
      />,
    );
    expect(screen.getByRole('link').textContent).not.toContain('VND');
  });

  it('puts an urgent row on its own ground, the others not', () => {
    draw(
      <OrderPhoneList
        groups={[{ key: 'g', title: 'Day', rows: [row('a', { urgent: true }), row('b')] }]}
      />,
    );
    const [first, second] = screen.getAllByRole('link');
    expect(first.className).not.toBe(second.className);
  });

  it('draws the press that shows more only where a group has one, and calls it', async () => {
    const onPress = vi.fn();
    draw(
      <OrderPhoneList
        groups={[
          { key: 'one', title: 'One', rows: [row('a')], more: { label: 'Show 3 more', onPress } },
          { key: 'two', title: 'Two', rows: [row('b')] },
        ]}
      />,
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Show 3 more' }));
    expect(onPress).toHaveBeenCalledOnce();
  });
});
