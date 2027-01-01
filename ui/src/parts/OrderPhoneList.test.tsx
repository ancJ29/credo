import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import {
  OrderChips,
  OrderPhoneList,
  type OrderChip,
  type OrderGroup,
  type OrderRow,
} from './OrderPhoneList';

const chips: OrderChip[] = [
  { value: 'draft', label: 'Draft', count: 2 },
  { value: 'confirmed', label: 'New', count: 5 },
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

  it('marks the chosen chip pressed and the others not', () => {
    drawChips(['confirmed']);
    expect(screen.getAllByRole('button').map((one) => one.getAttribute('aria-pressed'))).toEqual([
      'false',
      'false',
      'true',
    ]);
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

  it('draws the payment words after the total at the code line’s end, and a row without them as before', () => {
    draw(
      <OrderPhoneList
        groups={[{ key: 'g', title: 'Day', rows: [row('a', { payment: 'Not paid' }), row('b')] }]}
      />,
    );
    const [owing, other] = screen.getAllByRole('link');
    expect(owing.textContent).toContain('1,000 VNDNot paid');
    expect(other.textContent).not.toContain('Not paid');
  });

  it('draws the marks and the goods of a row that has them, and nothing of them on one that has none', () => {
    const goods = { products: 'Shirts and 2 more', day: 'Deliver today', dropped: 'Note lost.' };
    draw(
      <OrderPhoneList
        groups={[
          {
            key: 'g',
            title: 'Day',
            rows: [
              row('a', { marks: <span>Urgent</span>, goods }),
              row('b', { goods: { products: 'No products typed' } }),
              row('c'),
            ],
          },
        ]}
      />,
    );
    const [full, bare, plain] = screen.getAllByRole('link');
    expect(full.textContent).toContain('NewUrgent');
    expect(full.textContent).toContain('Shirts and 2 moreDeliver todayNote lost.');
    expect(bare.textContent).toContain('No products typed');
    expect(bare.textContent).not.toContain('Deliver');
    expect(plain.textContent).toBe('Customer cNewDH-c · Driver1,000 VND');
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
