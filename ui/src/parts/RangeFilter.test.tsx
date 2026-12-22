import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { boxDays, pickDays } from '../../tests/typeDay';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import type { DayRange } from '../dayPresets';
import { RangeBox, RangeFilter } from './RangeFilter';

const words = DICTIONARIES.vi.fields;
// 2026-12-22 is a Tuesday.
const TODAY = '2026-12-22';

const filter = (range: DayRange | null) => {
  const onChange = vi.fn();
  const drawn = draw(
    <RangeFilter
      label="Ngày đặt"
      placeholder="Tất cả ngày"
      range={range}
      today={TODAY}
      presets={['today', 'thisWeek', 'lastWeek']}
      most={31}
      onChange={onChange}
    />,
    'vi',
  );
  return { ...drawn, onChange, box: screen.getByLabelText('Ngày đặt') };
};

describe('RangeFilter', () => {
  it('offers no day before `minDate`: the day before is refused, the first day is not', async () => {
    draw(
      <RangeFilter
        label="Ngày đặt"
        placeholder="Tất cả ngày"
        range={null}
        today={TODAY}
        presets={['today']}
        most={31}
        minDate="2026-12-10"
        onChange={vi.fn()}
      />,
      'vi',
    );
    fireEvent.click(screen.getByLabelText('Ngày đặt'));
    const day = async (name: string) => (await screen.findByRole('button', { name })) as HTMLButtonElement;
    expect((await day('9 tháng 12 2026')).disabled).toBe(true);
    expect((await day('10 tháng 12 2026')).disabled).toBe(false);
  });

  it('draws its name, an empty range box and its presets in order, none lit', () => {
    const { box } = filter(null);
    expect(screen.getByText('Ngày đặt')).toBeTruthy();
    expect(box.textContent).toBe('Tất cả ngày');
    // "Tất cả …" is a value in the text's colour, not a grey hint (rule 36).
    expect(box.closest('[class*="Input-wrapper"], div')!.innerHTML).toContain(
      '--input-placeholder-color: var(--credo-text)',
    );
    const presets = screen.getAllByRole('button', { pressed: false });
    expect(presets.map((one) => one.textContent)).toEqual([
      words.presetToday,
      words.presetThisWeek,
      words.presetLastWeek,
    ]);
  });

  it('presses a preset into its days, and lights the preset the range is', () => {
    const { onChange, rerender } = filter(null);
    fireEvent.click(screen.getByRole('button', { name: words.presetThisWeek }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ day: '2026-12-21', to: '2026-12-27' });

    rerender(
      <RangeFilter
        label="Ngày đặt"
        placeholder="Tất cả ngày"
        range={{ day: '2026-12-21', to: '2026-12-27' }}
        today={TODAY}
        presets={['today', 'thisWeek', 'lastWeek']}
        most={31}
        onChange={onChange}
      />,
    );
    expect(
      screen.getByRole('button', { name: words.presetThisWeek }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1);
    expect(screen.getByLabelText('Ngày đặt').textContent).toBe(boxDays('2026-12-21', '2026-12-27'));
  });

  it('clears the range when the lit preset is pressed again', () => {
    const { onChange } = filter({ day: '2026-12-22', to: '2026-12-22' });
    fireEvent.click(screen.getByRole('button', { name: words.presetToday }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('lights none for a range of the box’s own, and takes the days picked in the box', async () => {
    const { onChange, box } = filter({ day: '2026-12-01', to: '2026-12-03' });
    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0);
    await pickDays(box, '2026-12-10', '2026-12-12');
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ day: '2026-12-10', to: '2026-12-12' });
  });
});

describe('RangeBox', () => {
  const box = (draft: string) => {
    const onChange = vi.fn();
    draw(
      <RangeBox
        label="Ngày đặt"
        placeholder="Tất cả ngày"
        draft={draft}
        most={31}
        onChange={onChange}
      />,
      'vi',
    );
    return { onChange, field: screen.getByLabelText('Ngày đặt') };
  };

  it('is empty for an empty draft, and a pick is given back as the draft it makes', async () => {
    const { onChange, field } = box('');
    expect(field.textContent).toBe('Tất cả ngày');
    await pickDays(field, '2026-12-10', '2026-12-12');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('2026-12-10..2026-12-12');
  });

  it('shows the days a draft holds', () => {
    const { field } = box('2026-12-21..2026-12-27');
    expect(field.textContent).toBe(boxDays('2026-12-21', '2026-12-27'));
  });
});
