import { addDays } from '@credo/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dayPills } from '../../tests/pickSheet';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { localToday, weekdayDay } from '../day';
import { DICTIONARIES } from '../i18n';
import { DayPick } from './DayPick';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const today = localToday();
const LABEL = 'Ngày';

function Pick({
  onChange,
  clearable = false,
  needed,
}: {
  onChange: (day: string | null) => void;
  clearable?: boolean;
  needed?: string;
}) {
  const [day, setDay] = useState<string | null>(null);
  return (
    <DayPick
      offer="delivery"
      label={LABEL}
      value={day}
      clearable={clearable}
      {...(needed ? { needed } : {})}
      onChange={(next) => {
        onChange(next);
        setDay(next);
      }}
    />
  );
}

const sheet = async () => within(await screen.findByRole('dialog'));
const shut = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

beforeEach(() => atWidth('phone'));

describe('a day picked by pills on a phone', () => {
  it('keeps the wheels’ day at "Xong", changes nothing at "Hủy", and gives the focus back to "Ngày khác"', async () => {
    const onChange = vi.fn<(day: string | null) => void>();
    draw(<Pick onChange={onChange} />, 'vi');
    const pills = await dayPills(LABEL);
    const other = pills.getByRole('button', { name: words.fields.dayOther });
    const turn = async () => {
      await user.click(other);
      const open = await sheet();
      const wheel = open.getByRole('spinbutton', { name: words.fields.wheelDay });
      // two days on from today, which no pill names
      fireEvent.keyDown(wheel, { key: 'ArrowUp' });
      fireEvent.keyDown(wheel, { key: 'ArrowUp' });
      return open;
    };

    await user.click((await turn()).getByRole('button', { name: words.parts.cancel }));
    await shut();
    expect(onChange).not.toHaveBeenCalled();
    expect(pills.filled()).toBeNull();
    expect(document.activeElement).toBe(other);

    await user.click((await turn()).getByRole('button', { name: words.parts.done }));
    await shut();
    const [kept] = onChange.mock.lastCall!;
    expect(kept).not.toBe(today);
    expect(kept).not.toBe(addDays(today, 1));
    expect(pills.filled()).toBe(words.fields.dayOther);
    expect(pills.says()).toContain(weekdayDay(kept!, 'vi'));
    expect(document.activeElement).toBe(other);
  });

  it('a day that may be empty is emptied by its filled pill, and by "Xóa ngày" in the wheels', async () => {
    const onChange = vi.fn();
    draw(<Pick onChange={onChange} clearable />, 'vi');
    const pills = await dayPills(LABEL);
    const tomorrow = () => pills.getByRole('button', { name: words.fields.presetTomorrow });

    await user.click(tomorrow());
    expect(onChange).toHaveBeenLastCalledWith(addDays(today, 1));
    await user.click(tomorrow());
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(pills.filled()).toBeNull();

    // nothing to empty, so no press for it
    const other = () => pills.getByRole('button', { name: words.fields.dayOther });
    await user.click(other());
    expect((await sheet()).queryByRole('button', { name: words.fields.dayClear })).toBeNull();
    await user.click((await sheet()).getByRole('button', { name: words.parts.cancel }));

    await user.click(tomorrow());
    await user.click(other());
    await user.click((await sheet()).getByRole('button', { name: words.fields.dayClear }));
    await shut();
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('says under the pills that a day is needed until one is chosen', async () => {
    draw(<Pick onChange={vi.fn()} needed="Chọn ngày" />, 'vi');
    const pills = await dayPills(LABEL);
    const said = () => pills.group.getAttribute('aria-describedby');
    expect(document.getElementById(said()!)!.textContent).toBe('Chọn ngày');

    await user.click(pills.getByRole('button', { name: words.fields.presetToday }));

    expect(said()).toBeNull();
    expect(screen.queryByText('Chọn ngày')).toBeNull();
  });

  it('a day that must be given is emptied by neither', async () => {
    const onChange = vi.fn();
    draw(<Pick onChange={onChange} />, 'vi');
    const pills = await dayPills(LABEL);
    const todays = pills.getByRole('button', { name: words.fields.presetToday });

    await user.click(todays);
    await user.click(todays);
    expect(onChange.mock.calls).toEqual([[today]]);
    await user.click(pills.getByRole('button', { name: words.fields.dayOther }));
    expect((await sheet()).queryByRole('button', { name: words.fields.dayClear })).toBeNull();
  });
});

describe('a day that may be left unsaid', () => {
  function Undated({ onChange }: { onChange: (day: string | null) => void }) {
    const [day, setDay] = useState<string | null>(addDays(today, 1));
    return (
      <DayPick
        offer="delivery"
        label={LABEL}
        value={day}
        clearable
        undated={words.fields.dayNone}
        onChange={(next) => {
          onChange(next);
          setDay(next);
        }}
      />
    );
  }

  it('has a last pill, filled while there is no day, whose press takes the day away', async () => {
    const onChange = vi.fn<(day: string | null) => void>();
    draw(<Undated onChange={onChange} />, 'vi');
    const pills = await dayPills(LABEL);
    const none = pills.getByRole('button', { name: words.fields.dayNone });
    await user.click(none);
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(pills.filled()).toBe(words.fields.dayNone);
    await user.click(none);
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('says it in the empty box from 768', () => {
    atWidth('wide');
    draw(
      <DayPick
        offer="delivery"
        label={LABEL}
        value={null}
        undated={words.fields.dayNone}
        onChange={vi.fn()}
      />,
      'vi',
    );
    expect(screen.getByRole<HTMLInputElement>('textbox').placeholder).toBe(words.fields.dayNone);
  });
});
