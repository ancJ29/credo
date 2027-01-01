import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { ActList } from './ActList';

describe('ActList', () => {
  it('draws each act as a heading over its sentence and lines, with a line between one act and the next, none above the first', () => {
    const { container } = draw(
      <ActList
        acts={[
          {
            id: 'a',
            kind: 'person',
            title: 'Saved',
            changed: 'Changed: Phone',
            at: '09:30 14/02/2027',
            object: <span>An</span>,
          },
          { id: 'b', kind: 'key', title: 'Added a passkey', at: '08:00 14/02/2027' },
          { id: 'c', kind: 'order', title: 'Archived', changed: '', at: '07:00 14/02/2027' },
        ]}
      />,
    );

    expect(screen.getAllByRole('heading', { level: 4 }).map((one) => one.textContent)).toEqual([
      'Saved',
      'Added a passkey',
      'Archived',
    ]);
    expect(screen.getByText('Changed: Phone')).toBeTruthy();
    expect(within(container).getAllByRole('separator')).toHaveLength(2);
    expect(screen.getByText('08:00 14/02/2027')).toBeTruthy();
    // on a PC the time stands at the row's end
    expect(screen.getByText('08:00 14/02/2027').parentElement?.getAttribute('style')).toContain(
      'space-between',
    );
    expect(screen.getByText('An')).toBeTruthy();
  });

  it('names each act a level-3 heading on a phone, where the history has no title over its rows, and level 4 from the tablet', () => {
    const acts = [{ id: 'a', kind: 'person' as const, title: 'Saved', at: '09:30' }];
    atWidth('phone');
    const phone = draw(<ActList acts={acts} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Saved' })).toBeTruthy();
    phone.unmount();
    atWidth('wide');
    draw(<ActList acts={acts} />);
    expect(screen.getByRole('heading', { level: 4, name: 'Saved' })).toBeTruthy();
  });

  it('on a phone ends the title’s line with the time and gives who a line of its own', () => {
    atWidth('phone');
    const who = <span>Lan</span>;
    const act = { id: 'a', kind: 'person' as const, title: 'Saved', at: '09:30', object: who };
    draw(<ActList acts={[act]} />);

    const line = screen.getByText('09:30').parentElement!;
    expect(line.textContent).toBe('Saved09:30');
    expect(line.nextElementSibling?.textContent).toBe('Lan');
  });

  it('puts the rows of one day under one heading, a line between rows of a day and none beside a heading', () => {
    const { container } = draw(
      <ActList
        acts={[
          { id: 'a', kind: 'person', title: 'Saved', at: '10:00', day: 'Today' },
          { id: 'b', kind: 'key', title: 'Added', at: '09:00', day: 'Today' },
          { id: 'c', kind: 'order', title: 'Closed', at: '08:00', day: '04/11/2026' },
        ]}
      />,
    );
    expect(screen.getAllByRole('heading', { level: 4 }).map((one) => one.textContent)).toEqual([
      'Today',
      '04/11/2026',
    ]);
    expect(screen.getAllByRole('heading', { level: 5 }).map((one) => one.textContent)).toEqual([
      'Saved',
      'Added',
      'Closed',
    ]);
    expect(within(container).getAllByRole('separator')).toHaveLength(1);
    expect(screen.getByText('10:00')).toBeTruthy();
  });

  it('is, on a phone, one press of 44 px a row that names something, and no press for a row that names nothing; on a PC no row is a press', () => {
    const acts = [
      { id: 'a', kind: 'order' as const, title: 'Confirmed', at: '10:00', to: '/orders/1' },
      { id: 'b', kind: 'key' as const, title: 'Passkey', at: '09:00' },
    ];
    atWidth('phone');
    const phone = draw(<ActList acts={acts} />);
    const press = screen.getByRole('link');
    expect(press.getAttribute('href')).toBe('/orders/1');
    expect(press.style.minHeight).toBe('var(--credo-press)');
    expect(press.textContent).toContain('Confirmed');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    phone.unmount();
    atWidth('wide');
    draw(<ActList acts={acts} />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});
