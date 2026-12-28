import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { typeDay } from '../../tests/typeDay';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { DayBox } from './DayBox';

const words = DICTIONARIES.vi;
/** The refusal as the box says it, naming the text that was typed. */
const notDay = (typed: string) => words.fields.typedNotDay.replace('{{typed}}', typed);
const bound = (sentence: string, typed: string, day: string) =>
  sentence.replace('{{typed}}', typed).replace('{{day}}', day);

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
    expect(screen.getByText(notDay('30/02/2026'))).toBeTruthy();
    fireEvent.input(box, { target: { value: '3' } });
    expect(screen.queryByText(notDay('30/02/2026'))).toBeNull();
  });

  it('says a day before its least was refused, and takes one after it', () => {
    draw(<DayBox label="Ngày" minDate="2026-10-10" />, 'vi');
    const box = screen.getByLabelText('Ngày');
    typeDay(box, '2026-10-09');
    expect(
      screen.getByText(bound(words.fields.beforeDay, '09/10/2026', '10/10/2026')),
    ).toBeTruthy();
    expect(screen.queryByText(notDay('09/10/2026'))).toBeNull();
    typeDay(box, '2026-10-15');
    expect(screen.queryByText(/10\/10\/2026/)).toBeNull();
  });

  it('says a day after its last was refused, and takes one before it', () => {
    draw(<DayBox label="Ngày" maxDate="2026-10-20" />, 'vi');
    const box = screen.getByLabelText('Ngày');
    typeDay(box, '2026-10-21');
    expect(screen.getByText(bound(words.fields.afterDay, '21/10/2026', '20/10/2026'))).toBeTruthy();
    typeDay(box, '2026-10-15');
    expect(screen.queryByText(/20\/10\/2026/)).toBeNull();
  });

  it('drops the refusal when the day changes without typing: a pick from the calendar', () => {
    const changes: unknown[] = [];
    draw(<DayBox label="Ngày" onChange={(value) => changes.push(value)} />, 'vi');
    const box = screen.getByLabelText('Ngày');
    typeDay(box, '30/02/2026');
    expect(screen.getByText(notDay('30/02/2026'))).toBeTruthy();
    fireEvent.click(box);
    fireEvent.click(screen.getAllByRole('button', { name: /^\d+ / })[0]);
    expect(screen.queryByText(notDay('30/02/2026'))).toBeNull();
    expect(changes.length).toBeGreaterThan(0);
  });

  it('says nothing for an emptied box, a box left untouched or a caller’s own error that wins', () => {
    draw(<DayBox label="Ngày" error="Của tôi" />, 'vi');
    const box = screen.getByLabelText('Ngày');
    fireEvent.blur(box);
    typeDay(box, '30/02/2026');
    expect(screen.getByText('Của tôi')).toBeTruthy();
    expect(screen.queryByText(notDay('30/02/2026'))).toBeNull();
    typeDay(box, '');
    expect(screen.queryByText(notDay('30/02/2026'))).toBeNull();
  });
});

describe('the date box on a phone', () => {
  const press = () => screen.getByRole('button', { name: /^Ngày/ });
  const onTheWheels = async (day: string) => {
    const wheel = await screen.findByRole('spinbutton', { name: words.fields.wheelDay });
    fireEvent.click(within(wheel).getAllByText(day)[0]);
  };
  const act = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

  beforeEach(() => {
    atWidth('phone');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 29, 9));
  });
  afterEach(() => vi.useRealTimers());

  it('gives the day left on the wheels at “Xong”, and nothing while they are only turned or cancelled', async () => {
    const onChange = vi.fn();
    draw(<DayBox label="Ngày" defaultValue="2026-10-10" onChange={onChange} />, 'vi');
    expect(press().textContent).toBe('10/10/2026');

    fireEvent.click(press());
    await onTheWheels('12');
    expect(onChange).not.toHaveBeenCalled();
    act(words.parts.cancel);
    expect(press().textContent).toBe('10/10/2026');
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(press());
    await onTheWheels('12');
    act(words.parts.done);
    expect(onChange).toHaveBeenCalledExactlyOnceWith('2026-10-12');
    expect(press().textContent).toBe('12/10/2026');
  });

  it('is closed by Escape with nothing changed', async () => {
    const onChange = vi.fn();
    draw(<DayBox label="Ngày" value="2026-10-10" onChange={onChange} />, 'vi');
    fireEvent.click(press());
    await onTheWheels('12');
    fireEvent.keyDown(window, { key: 'a' });
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps a named day at its press, the day it names by today', async () => {
    const onChange = vi.fn();
    draw(<DayBox label="Ngày" value="2026-10-10" minDate="2026-10-01" onChange={onChange} />, 'vi');
    fireEvent.click(press());
    fireEvent.click(await screen.findByRole('button', { name: words.fields.presetTomorrow }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('2026-10-30');
  });

  it('is emptied by its ✕ without opening, and then says what is needed, the caller’s error first', () => {
    const onChange = vi.fn();
    const { rerender } = draw(
      <DayBox label="Ngày" defaultValue="2026-10-10" needed="Cần ngày" onChange={onChange} />,
      'vi',
    );
    expect(screen.queryByText('Cần ngày')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: words.fields.dayClear }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Cần ngày')).toBeTruthy();
    rerender(<DayBox label="Ngày" needed="Cần ngày" error="Của tôi" />);
    expect(screen.getByText('Của tôi')).toBeTruthy();
    expect(screen.queryByText('Cần ngày')).toBeNull();
  });

  it('titles its sheet with the name it has where it has no label', async () => {
    draw(<DayBox aria-label="Ngày sinh" />, 'vi');
    fireEvent.click(screen.getByRole('button', { name: 'Ngày sinh' }));
    expect(await screen.findByRole('dialog', { name: /Ngày sinh/ })).toBeTruthy();
  });

  it('read only, opens nothing and offers no ✕', () => {
    draw(<DayBox label="Ngày" value="2026-10-10" readOnly />, 'vi');
    fireEvent.click(press());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: words.fields.dayClear })).toBeNull();
  });
});
