import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { NotesDay, openDayBox } from './NotesDay';

const words = DICTIONARIES.vi;

const bar = (day: string, to: string, today = '2026-12-18') => {
  const onChange = vi.fn();
  draw(<NotesDay day={day} to={to} today={today} onChange={onChange} />, 'vi');
  return onChange;
};

describe('the delivery notes’ day control', () => {
  it('moves the days shown back and forward by as many days as they hold', () => {
    const onChange = bar('2026-12-18', '2026-12-18');
    fireEvent.click(screen.getByRole('button', { name: words.orders.dayBefore }));
    expect(onChange).toHaveBeenLastCalledWith({ day: '2026-12-17', to: '2026-12-17' });
    fireEvent.click(screen.getByRole('button', { name: words.orders.dayAfter }));
    expect(onChange).toHaveBeenLastCalledWith({ day: '2026-12-19', to: '2026-12-19' });
  });

  it('moves a range by its own length', () => {
    const onChange = bar('2026-12-14', '2026-12-16');
    fireEvent.click(screen.getByRole('button', { name: words.orders.dayAfter }));
    expect(onChange).toHaveBeenLastCalledWith({ day: '2026-12-17', to: '2026-12-19' });
    fireEvent.click(screen.getByRole('button', { name: words.orders.dayBefore }));
    expect(onChange).toHaveBeenLastCalledWith({ day: '2026-12-11', to: '2026-12-13' });
  });

  it('names yesterday, today and tomorrow before the date, and no other day', () => {
    for (const [day, name] of [
      ['2026-12-17', words.history.yesterday],
      ['2026-12-18', words.history.today],
      ['2026-12-19', words.orders.dayTomorrow],
    ] as const) {
      const { unmount } = draw(
        <NotesDay day={day} to={day} today="2026-12-18" onChange={vi.fn()} />,
        'vi',
      );
      expect(screen.getByLabelText(words.orders.sendDay).textContent).toContain(name);
      unmount();
    }
    bar('2026-12-25', '2026-12-25');
    const far = screen.getByLabelText(words.orders.sendDay).textContent ?? '';
    for (const name of [words.history.yesterday, words.history.today, words.orders.dayTomorrow]) {
      expect(far).not.toContain(name);
    }
  });

  it('opens the calendar by `openDayBox`, as a press on the box does, and does nothing where there is no box', async () => {
    openDayBox();
    bar('2026-12-18', '2026-12-18');
    openDayBox();
    expect(
      (await screen.findAllByRole('button', { name: /tháng 12 2026/ })).length,
    ).toBeGreaterThan(0);
  });

  it('offers the six presets in its calendar, each against today, and a press is the range', async () => {
    const onChange = bar('2026-12-18', '2026-12-18');
    fireEvent.click(screen.getByLabelText(words.orders.sendDay));
    for (const name of [
      words.fields.presetToday,
      words.fields.presetYesterday,
      words.fields.presetTomorrow,
      words.fields.presetThisWeek,
      words.fields.presetLastWeek,
      words.fields.presetNextWeek,
    ]) {
      expect(await screen.findByRole('button', { name })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole('button', { name: words.fields.presetLastWeek }));
    expect(onChange).toHaveBeenLastCalledWith({ day: '2026-12-07', to: '2026-12-13' });
  });
});
