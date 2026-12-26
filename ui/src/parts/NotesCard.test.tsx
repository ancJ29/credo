import { DEMO_DELIVERIES, DEMO_RECONCILIATIONS, DEMO_TODAY } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { NotesCard, sortedNotes } from './NotesCard';

const words = DICTIONARIES.vi;
const notes = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY).slice(0, 3);
const closed = DEMO_RECONCILIATIONS[0];

const card = (
  props: Partial<Parameters<typeof NotesCard>[0]> = {},
  driver = { id: 'd-1', name: 'Đặng Hoài Nam' },
) =>
  draw(
    <NotesCard
      driver={driver}
      notes={notes}
      day={DEMO_TODAY}
      today={DEMO_TODAY}
      whole
      wide={false}
      collects
      toCollect={0}
      delivered={0}
      closed={undefined}
      language="vi"
      cells={[]}
      word={() => undefined}
      colour={() => undefined}
      icon={() => undefined}
      onQuick={vi.fn()}
      {...props}
    />,
    'vi',
  );

describe('the notes’ sort', () => {
  it('puts the notes in number order whatever order they come in, equal numbers alike', () => {
    const [a, b, c] = notes.map((one, at) => ({
      ...one,
      number: `DG-${at}`,
      state: 'delivered' as const,
    }));
    expect(sortedNotes([c, a, b], DEMO_TODAY).map((one) => one.number)).toEqual([
      a.number,
      b.number,
      c.number,
    ]);
    expect(sortedNotes([b, a, { ...a }], DEMO_TODAY).map((one) => one.number)).toEqual([
      a.number,
      a.number,
      b.number,
    ]);
  });
});

describe('the notes’ sort past nine', () => {
  it('puts note 2 before note 10', () => {
    const [a, b] = [notes[0], notes[1]].map((one, at) => ({
      ...one,
      number: at === 0 ? 'GH-261224-10' : 'GH-261224-2',
      state: 'delivered' as const,
    }));
    expect(sortedNotes([a, b], DEMO_TODAY).map((one) => one.number)).toEqual([
      'GH-261224-2',
      'GH-261224-10',
    ]);
  });
});

describe('a driver’s card on the notes list', () => {
  it('says the gap of a closed day: short, over, or none', () => {
    const cases = [
      [-20_000, 'Thiếu 20.000'],
      [15_000, 'Thừa 15.000'],
      [0, words.reconcile.rowMatch],
    ] as const;
    for (const [difference, said] of cases) {
      const { unmount } = card({ closed: { ...closed, difference } });
      const row = screen.getByRole('link', {
        name: words.reconcile.openFor.replace('{{name}}', 'Đặng Hoài Nam'),
      });
      expect(row.textContent).toContain(said);
      unmount();
    }
  });

  it('takes the letters of a name’s last two words that hold a letter, and none where no word does', () => {
    card({}, { id: 'd-2', name: 'Võ - Thanh &' });
    expect(screen.getByText('VT')).toBeTruthy();
  });

  it('says the count of all the driver’s notes where it draws only some of them, and of the notes drawn where it is given none', () => {
    card({ count: 7 });
    expect(screen.getByText(words.orders.notesOf.replace('{{n}}', '7'))).toBeTruthy();
  });

  it('counts the notes it draws while it is given no count', () => {
    card();
    expect(screen.getByText(words.orders.notesOf.replace('{{n}}', '3'))).toBeTruthy();
  });

  it('reconcile-toggle#8: draws the close row unless the company does not reconcile: left out, the markup is the markup with it on', () => {
    for (const wide of [false, true]) {
      const plain = card({ wide });
      const before = plain.container.innerHTML.replace(/mantine-[a-z0-9]+/g, '');
      plain.unmount();
      const on = card({ wide, reconciles: true });
      expect(on.container.innerHTML.replace(/mantine-[a-z0-9]+/g, '')).toBe(before);
      on.unmount();
      const off = card({ wide, reconciles: false });
      expect(screen.queryByRole('link', { name: /Đối soát/ })).toBeNull();
      expect(screen.getByRole('heading', { level: 3 })).toBeTruthy();
      off.unmount();
    }
  });
});

describe('the names on a driver’s card', () => {
  const reader = (...rights: string[]) => ({
    name: 'Xem',
    root: false,
    permissions: Object.fromEntries(rights.map((right) => [right, true])),
  });

  it('link to the driver, and in the table to the customer, the order and the driver, for whoever may open them', () => {
    const note = notes[0];
    card({
      user: reader('staff.canView', 'customers.canView', 'orders.canView'),
      wide: true,
      cells: ['driver', 'customer', 'order'],
    });
    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(hrefs).toContain('/staff/d-1');
    expect(hrefs).toContain(`/staff/${note.driver.id}`);
    expect(hrefs).toContain(`/customers/${'id' in note.customer ? note.customer.id : ''}`);
    expect(hrefs).toContain(`/orders/${note.order.id}`);
  });

  it('are words to whoever may open none of them', () => {
    card({ user: reader(), wide: true, cells: ['driver', 'customer', 'order'] });
    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href') ?? '');
    expect(hrefs.filter((href) => /^\/(staff|customers|orders)\//.test(href))).toEqual([]);
    expect(screen.getByRole('heading', { level: 3 }).innerHTML).toBe('Đặng Hoài Nam');
  });
});
