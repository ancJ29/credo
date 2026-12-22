import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { DaysFilter } from './DaysFilter';

describe('DaysFilter', () => {
  it('draws its name, the box it is given and its presets in order, the lit one pressed', () => {
    const [first, second] = [vi.fn(), vi.fn()];
    draw(
      <DaysFilter
        label="Ngày đặt"
        box={<input aria-label="Box" />}
        presets={[
          { key: 'a', label: 'Hôm nay', lit: false, onPress: first },
          { key: 'b', label: 'Tuần này', lit: true, onPress: second },
        ]}
      />,
      'vi',
    );
    expect(screen.getByText('Ngày đặt')).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Box' })).toBeTruthy();
    const pills = screen.getAllByRole('button');
    expect(pills.map((pill) => pill.textContent)).toEqual(['Hôm nay', 'Tuần này']);
    expect(pills.map((pill) => pill.getAttribute('aria-pressed'))).toEqual(['false', 'true']);

    fireEvent.click(pills[1]);
    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
  });

  it('hides its name from a reader of the screen, the box carrying its own', () => {
    draw(<DaysFilter label="Ngày đặt" box={null} presets={[]} />, 'vi');
    expect(screen.getByText('Ngày đặt').closest('[aria-hidden="true"]')).not.toBeNull();
  });
});
