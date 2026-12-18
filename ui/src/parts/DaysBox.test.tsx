import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { boxDays, pickDays } from '../../tests/typeDay';
import { DICTIONARIES } from '../i18n';
import { DaysBox } from './DaysBox';

const words = DICTIONARIES.vi;

const box = (props: Partial<Parameters<typeof DaysBox>[0]> = {}, language: 'vi' | 'en' = 'vi') => {
  const onChange = vi.fn();
  const drawn = draw(
    <DaysBox
      label="Ngày"
      day="2026-12-18"
      to="2026-12-18"
      most={31}
      onChange={onChange}
      {...props}
    />,
    language,
  );
  return { ...drawn, onChange, field: screen.getByLabelText('Ngày') };
};

describe('the range box', () => {
  it('shows one day as one date and a range as two', () => {
    const { field, rerender } = box();
    expect(field.textContent).toBe(boxDays('2026-12-18'));
    rerender(
      <DaysBox label="Ngày" day="2026-12-01" to="2026-12-07" most={31} onChange={vi.fn()} />,
    );
    expect(screen.getByLabelText('Ngày').textContent).toBe(boxDays('2026-12-01', '2026-12-07'));
  });

  it('takes a half pick closed as that day alone', async () => {
    const { field, onChange } = box({ day: '2026-12-01', to: '2026-12-07' });
    await pickDays(field, '2026-11-20');
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ day: '2026-11-20', to: '2026-11-20' });
    expect(field.textContent).toBe(boxDays('2026-11-20'));
  });

  it('shows a first press as a half pick while the calendar is open', async () => {
    const { field, onChange } = box();
    fireEvent.click(field);
    fireEvent.click(await screen.findByRole('button', { name: '10 tháng 12 2026' }));
    expect(field.textContent).toBe('10/12/2026 – ');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('takes the same day pressed twice as that day', async () => {
    const { field, onChange } = box();
    await pickDays(field, '2026-12-10', '2026-12-10');
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ day: '2026-12-10', to: '2026-12-10' });
    expect(field.textContent).toBe(boxDays('2026-12-10'));
  });

  it('takes two days as the range, moving months by the calendar’s own controls, and says the English names too', async () => {
    const { field, onChange } = box({}, 'en');
    await pickDays(field, '2026-10-05', '2026-11-02', 'en');
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ day: '2026-10-05', to: '2026-11-02' });
    expect(field.textContent).toBe(boxDays('2026-10-05', '2026-11-02'));
  });

  it('refuses more days than it may hold with the words, keeps the days it had and drops the words at the next pick', async () => {
    const { field, onChange } = box({ day: '2026-12-01', to: '2026-12-07', most: 31 });
    await pickDays(field, '2026-10-01', '2026-11-09');
    expect(
      screen.getByText(words.fields.daysTooMany.replace('{{most}}', '31').replace('{{n}}', '40')),
    ).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
    expect(field.textContent).toBe(boxDays('2026-12-01', '2026-12-07'));

    await pickDays(field, '2026-12-02', '2026-12-04');
    expect(screen.queryByText(/Chọn tối đa/)).toBeNull();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ day: '2026-12-02', to: '2026-12-04' });
  });

  it('takes a range of exactly the most days', async () => {
    const { field, onChange } = box({ most: 31 });
    await pickDays(field, '2026-12-01', '2026-12-31');
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ day: '2026-12-01', to: '2026-12-31' });
  });

  it('says the caller’s error before its own refusal', async () => {
    const { field } = box({ error: 'Từ nơi khác', most: 2 });
    await pickDays(field, '2026-12-01', '2026-12-05');
    expect(screen.getByText('Từ nơi khác')).toBeTruthy();
    expect(screen.queryByText(/Chọn tối đa/)).toBeNull();
  });
});
