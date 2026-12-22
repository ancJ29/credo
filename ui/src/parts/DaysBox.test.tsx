import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { plain } from '../../tests/markup';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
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

  it('draws exactly the markup it drew before it took presets, with none given', () => {
    const { container } = box();
    expect(plain(container.innerHTML)).toBe(
      '<div class="m_46b77525 mantine-InputWrapper-root mantine-DatePickerInput-root" data-size="sm"><label style="font-weight: 600; --input-label-size: var(--mantine-font-size-sm);" class="m_8fdc1311 mantine-InputWrapper-label mantine-DatePickerInput-label" data-size="sm" for="mantine-ID" id="mantine-ID-label">Ngày</label><div style="--input-height: var(--input-height-sm); --input-fz: var(--mantine-font-size-sm);" class="m_6c018570 mantine-Input-wrapper mantine-DatePickerInput-wrapper" data-variant="default" data-size="sm" data-multiline="true"><button class="_pressInput m_6fa5e2aa m_8fb7ebe7 mantine-Input-input mantine-DatePickerInput-input" data-variant="default" data-dates-input="true" type="button" aria-haspopup="dialog" aria-expanded="false" id="mantine-ID">18/12/2026</button></div></div><input type="hidden" value="2026-12-18 – 2026-12-18">',
    );
  });

  const PRESETS = [
    { value: ['2026-12-21', '2026-12-27'] as [string, string], label: 'Tuần này' },
    { value: ['2026-12-22', '2026-12-22'] as [string, string], label: 'Hôm nay' },
  ];

  it('offers the presets it is given beside the calendar and takes a press on one as the range', async () => {
    const { field, onChange } = box({ presets: PRESETS });
    fireEvent.click(field);
    const preset = await screen.findByRole('button', { name: 'Tuần này' });
    expect(preset.parentElement!.className).not.toMatch(/_list/);
    // A press tall (rule 26) at every width, only the wrapping row is the phone's.
    expect(preset.className).toMatch(/_preset/);
    fireEvent.click(preset);
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ day: '2026-12-21', to: '2026-12-27' });
    expect(field.textContent).toBe(boxDays('2026-12-21', '2026-12-27'));
  });

  it('stands the presets in a wrapping row above the calendar below 768', async () => {
    atWidth('phone');
    const { field } = box({ presets: PRESETS });
    fireEvent.click(field);
    const preset = await screen.findByRole('button', { name: 'Hôm nay' });
    expect(preset.className).toMatch(/_preset/);
    expect(preset.parentElement!.className).toMatch(/_list/);
    expect(preset.parentElement!.parentElement!.className).toMatch(/_root/);
  });

  it('holds no range at all while it is given none: its placeholder, a pick makes the range, and closing it unpicked changes nothing', async () => {
    const { field, onChange } = box({ day: null, to: null, placeholder: 'Chọn ngày' });
    expect(field.textContent).toBe('Chọn ngày');
    fireEvent.click(field);
    await screen.findByRole('button', { name: '10 tháng 12 2026' });
    fireEvent.keyDown(document.querySelector('[data-dates-dropdown]')!, { key: 'Escape' });
    expect(onChange).not.toHaveBeenCalled();
    expect(field.textContent).toBe('Chọn ngày');

    await pickDays(field, '2026-12-02', '2026-12-04');
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ day: '2026-12-02', to: '2026-12-04' });
  });
});
