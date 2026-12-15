import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { typeDay } from '../../tests/typeDay';
import { DICTIONARIES } from '../i18n';
import { DayBox } from './DayBox';

const words = DICTIONARIES.vi;

describe('the date box', () => {
  it('gives the order it reads as its placeholder, in each language', () => {
    const { unmount } = draw(<DayBox label="Ngày" />, 'vi');
    expect(screen.getByPlaceholderText(words.fields.dayOrder)).toBeTruthy();
    unmount();
    draw(<DayBox label="Day" />, 'en');
    expect(screen.getByPlaceholderText(DICTIONARIES.en.fields.dayOrder)).toBeTruthy();
  });

  it('says a day that is no day was refused, until the next change', () => {
    draw(<DayBox label="Ngày" />, 'vi');
    const box = screen.getByLabelText('Ngày');
    typeDay(box, '30/02/2026');
    expect(screen.getByText(words.fields.invalidDate)).toBeTruthy();
    fireEvent.input(box, { target: { value: '3' } });
    expect(screen.queryByText(words.fields.invalidDate)).toBeNull();
  });

  it('says a day before its least was refused, and takes one after it', () => {
    draw(<DayBox label="Ngày" minDate="2026-10-10" />, 'vi');
    const box = screen.getByLabelText('Ngày');
    typeDay(box, '2026-10-09');
    expect(
      screen.getByText(words.fields.beforeDay.replaceAll('{{day}}', '10/10/2026')),
    ).toBeTruthy();
    expect(screen.queryByText(words.fields.invalidDate)).toBeNull();
    typeDay(box, '2026-10-15');
    expect(screen.queryByText(/10\/10\/2026/)).toBeNull();
  });

  it('says a day after its last was refused, and takes one before it', () => {
    draw(<DayBox label="Ngày" maxDate="2026-10-20" />, 'vi');
    const box = screen.getByLabelText('Ngày');
    typeDay(box, '2026-10-21');
    expect(
      screen.getByText(words.fields.afterDay.replaceAll('{{day}}', '20/10/2026')),
    ).toBeTruthy();
    typeDay(box, '2026-10-15');
    expect(screen.queryByText(/20\/10\/2026/)).toBeNull();
  });

  it('drops the refusal when the day changes without typing: a pick from the calendar', () => {
    const changes: unknown[] = [];
    draw(<DayBox label="Ngày" onChange={(value) => changes.push(value)} />, 'vi');
    const box = screen.getByLabelText('Ngày');
    typeDay(box, '30/02/2026');
    expect(screen.getByText(words.fields.invalidDate)).toBeTruthy();
    fireEvent.click(box);
    fireEvent.click(screen.getAllByRole('button', { name: /^\d+ / })[0]);
    expect(screen.queryByText(words.fields.invalidDate)).toBeNull();
    expect(changes.length).toBeGreaterThan(0);
  });

  it('says nothing for an emptied box, a box left untouched or a caller’s own error that wins', () => {
    draw(<DayBox label="Ngày" error="Của tôi" />, 'vi');
    const box = screen.getByLabelText('Ngày');
    fireEvent.blur(box);
    typeDay(box, '30/02/2026');
    expect(screen.getByText('Của tôi')).toBeTruthy();
    expect(screen.queryByText(words.fields.invalidDate)).toBeNull();
    typeDay(box, '');
    expect(screen.queryByText(words.fields.invalidDate)).toBeNull();
  });
});
