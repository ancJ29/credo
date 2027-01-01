import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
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

  it('on a phone offers the presets over the first step’s wheels, and a press on one is the range', async () => {
    atWidth('phone');
    const { field, onChange } = box({ presets: PRESETS });
    fireEvent.click(field);
    fireEvent.click(await screen.findByRole('button', { name: 'Tuần này' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ day: '2026-12-21', to: '2026-12-27' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('on a phone takes the first day then the last, giving nothing until the second is kept', async () => {
    atWidth('phone');
    const { field, onChange } = box({ presets: PRESETS, maxDate: '2026-12-31' });
    const act = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    const turn = async (day: string) => {
      const wheel = await screen.findByRole('spinbutton', { name: words.fields.wheelDay });
      fireEvent.click(within(wheel).getAllByText(day)[0]);
    };
    fireEvent.click(field);
    await turn('5');
    act(words.fields.rangeNext);
    // the last day has no presets, and going back keeps the first day
    expect(screen.queryByRole('button', { name: 'Tuần này' })).toBeNull();
    act(words.fields.rangeBack);
    act(words.fields.rangeNext);
    expect(onChange).not.toHaveBeenCalled();
    await turn('9');
    act(words.parts.done);
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ day: '2026-12-05', to: '2026-12-09' });
    expect(field.textContent).toBe(boxDays('2026-12-05', '2026-12-09'));
  });

  it('on a phone keeps the range’s own last day where it still fits, and ✕ or cancel changes nothing', async () => {
    atWidth('phone');
    const { field, onChange } = box({ day: '2026-12-10', to: '2026-12-12' });
    const act = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    fireEvent.click(field);
    await screen.findByRole('spinbutton', { name: words.fields.wheelDay });
    act(words.parts.cancel);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(field);
    act(words.fields.rangeNext);
    act(words.parts.done);
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ day: '2026-12-10', to: '2026-12-12' });
  });

  it('on a phone refuses a preset of more days than it may hold, keeping the days it had', async () => {
    atWidth('phone');
    const { field, onChange } = box({ presets: PRESETS, most: 2 });
    fireEvent.click(field);
    fireEvent.click(await screen.findByRole('button', { name: 'Tuần này' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(
      screen.getByText(words.fields.daysTooMany.replace('{{most}}', '2').replace('{{n}}', '7')),
    ).toBeTruthy();
    expect(field.textContent).toBe(boxDays('2026-12-18'));
  });

  it('on a phone, empty, shows its placeholder; the last day offers no more than the most days, and one day is named', async () => {
    atWidth('phone');
    const { field, onChange } = box({
      day: null,
      to: null,
      most: 3,
      placeholder: 'Chọn ngày',
      named: () => 'Hôm nay',
    });
    expect(field.textContent).toBe('Chọn ngày');
    const act = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    const turn = async (day: string) => {
      const wheel = await screen.findByRole('spinbutton', { name: words.fields.wheelDay });
      fireEvent.click(within(wheel).getAllByText(day)[0]);
    };
    fireEvent.click(field);
    await turn('10');
    act(words.fields.rangeNext);
    await turn('20');
    act(words.parts.done);
    const taken = onChange.mock.lastCall![0] as { day: string; to: string };
    expect(taken.day.slice(8)).toBe('10');
    // the 20th is past the three days it may hold
    expect(Number(taken.to.slice(8))).toBeLessThanOrEqual(12);
  });

  it('writes one day it has a name for with that name before the date', () => {
    atWidth('phone');
    const { field } = box({ named: () => 'Hôm nay' });
    expect(field.textContent).toBe(`Hôm nay · ${boxDays('2026-12-18')}`);
  });

  it('holds no range at all while it is given none: its placeholder, a pick makes the range, and closing it unpicked changes nothing', async () => {
    // with no range the calendar opens on today's month: the clock stands in the month the days below are in
    vi.useFakeTimers({ toFake: ['Date'] });
    onTestFinished(() => void vi.useRealTimers());
    vi.setSystemTime(new Date(2026, 11, 18, 10, 0));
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
