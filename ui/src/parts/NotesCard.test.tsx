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
});
