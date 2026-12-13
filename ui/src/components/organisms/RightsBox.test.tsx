import type { PermissionLayer } from '@credo/shared';
import { PERMISSIONS } from '@credo/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { atWidth } from '../../../tests/width';
import { draw } from '../../../tests/render';
import { createI18n, DICTIONARIES } from '../../i18n';
import { rightsBoxes } from '../../permissionLabels';
import { RightsBox } from './RightsBox';

const words = DICTIONARIES.vi.permissions;
const choice = { follow: words.followDepartment, allow: words.allow, refuse: words.refuse };
const boxes = rightsBoxes(createI18n('vi').getFixedT('vi'));
const [staff, customers] = boxes;

const box = (props: Partial<Parameters<typeof RightsBox>[0]> = {}) => {
  const onChange = vi.fn();
  draw(
    <RightsBox
      label="Kho"
      box={staff}
      mode="allow"
      layer={{}}
      words={choice}
      needs={() => undefined}
      onChange={onChange}
      {...props}
    />,
    'vi',
  );
  return onChange;
};

describe('RightsBox', () => {
  it('reads the staff’s and the customers’ rights from the catalogue, none lost and none twice', () => {
    expect(boxes.map(({ area }) => area)).toEqual(['staff', 'customers']);
    for (const one of boxes) {
      const ids = [...one.first, ...one.second].map(({ id }) => id);
      expect(ids).toEqual(PERMISSIONS.filter((id) => id.startsWith(`${one.area}.`)));
    }
    expect(staff.first.map(({ short }) => short)).toEqual(['Xem', 'Thêm', 'Sửa']);
    expect(staff.second.map(({ short }) => short)).toEqual([
      'Khóa hoặc mở khóa',
      'Xem thông tin cá nhân',
    ]);
    expect(customers.first.map(({ short }) => short)).toEqual(['Xem', 'Thêm', 'Sửa', 'Xóa']);
    expect(customers.second).toEqual([]);
  });

  it('draws a framed box with its title and a tick a right named by its whole name, showing its short word', async () => {
    const layer: PermissionLayer = { 'staff.canView': true };
    const onChange = box({ layer });

    expect(screen.getByRole('heading', { level: 4, name: words.area.staff })).toBeTruthy();
    const view = screen.getByRole<HTMLInputElement>('checkbox', { name: words.staff_canView });
    expect(view.checked).toBe(true);
    expect(screen.getByText('Khóa hoặc mở khóa')).toBeTruthy();
    expect(screen.getAllByRole('checkbox')).toHaveLength(5);
    await userEvent.click(screen.getByRole('checkbox', { name: words.staff_canCreate }));
    expect(onChange).toHaveBeenLastCalledWith('staff.canCreate', true);
    await userEvent.click(view);
    expect(onChange).toHaveBeenLastCalledWith('staff.canView', false);
  });

  it('draws only one row where the feature has no second row', () => {
    box({ box: customers });

    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
    expect(screen.getByRole('checkbox', { name: words.customers_canDelete })).toBeTruthy();
  });

  it('on a phone the ticks stand in two columns', () => {
    atWidth('phone');
    box();

    expect(screen.getAllByRole('checkbox')).toHaveLength(5);
  });

  it('puts the line of a right that needs another at the foot, tied to its control, a choice too', () => {
    const needs = (id: string) =>
      id === 'customers.canCreate' ? 'Yêu cầu quyền “Xem khách hàng”.' : undefined;
    const { unmount } = draw(
      <RightsBox
        label="Kho"
        box={customers}
        mode="allow"
        layer={{ 'customers.canCreate': true }}
        words={choice}
        needs={needs}
        onChange={vi.fn()}
      />,
      'vi',
    );
    const line = screen.getByText('Thêm: Yêu cầu quyền “Xem khách hàng”.');
    expect(
      screen
        .getByRole('checkbox', { name: words.customers_canCreate })
        .getAttribute('aria-describedby'),
    ).toBe(line.id);
    expect(
      screen
        .getByRole('checkbox', { name: words.customers_canView })
        .getAttribute('aria-describedby'),
    ).toBeNull();
    unmount();
    draw(
      <RightsBox
        label="Kho"
        box={customers}
        mode="each"
        layer={{ 'customers.canCreate': true }}
        words={choice}
        needs={needs}
        onChange={vi.fn()}
      />,
      'vi',
    );
    expect(
      screen
        .getByRole('radiogroup', { name: `Kho: ${words.customers_canCreate}` })
        .getAttribute('aria-describedby'),
    ).toBeTruthy();
  });

  it('a position’s right is the three choices, put into the layer and taken out again', async () => {
    const onChange = box({ mode: 'each', layer: { 'staff.canEdit': false } });

    const group = screen.getByRole('radiogroup', { name: `Kho: ${words.staff_canEdit}` });
    expect(within(group).getByRole<HTMLInputElement>('radio', { name: words.refuse }).checked).toBe(
      true,
    );
    expect(screen.getAllByRole('radiogroup')).toHaveLength(5);
    await userEvent.click(within(group).getByText(words.followDepartment));
    expect(onChange).toHaveBeenLastCalledWith('staff.canEdit', undefined);
    const view = screen.getByRole('radiogroup', { name: `Kho: ${words.staff_canView}` });
    await userEvent.click(within(view).getByText(words.allow));
    expect(onChange).toHaveBeenLastCalledWith('staff.canView', true);
    await userEvent.click(within(view).getByText(words.refuse));
    expect(onChange).toHaveBeenLastCalledWith('staff.canView', false);
  });

  it('a position’s choices are icons from 1200 and on a phone, and words on a tablet', () => {
    atWidth('rows');
    const { unmount } = draw(
      <RightsBox
        label="Kho"
        box={staff}
        mode="each"
        layer={{}}
        words={choice}
        needs={() => undefined}
        onChange={vi.fn()}
      />,
      'vi',
    );
    expect(
      screen
        .getByRole('radiogroup', { name: `Kho: ${words.staff_canView}` })
        .querySelectorAll('svg'),
    ).toHaveLength(0);
    unmount();
    atWidth('wide');
    box({ mode: 'each' });
    expect(
      screen
        .getByRole('radiogroup', { name: `Kho: ${words.staff_canView}` })
        .querySelectorAll('svg'),
    ).toHaveLength(3);
  });
});
