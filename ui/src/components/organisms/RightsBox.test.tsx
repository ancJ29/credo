import { PERMISSION_AREAS, PERMISSIONS } from '@credo/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { atWidth } from '../../../tests/width';
import { draw } from '../../../tests/render';
import { createI18n, DICTIONARIES } from '../../i18n';
import { rightsBoxes } from '../../permissionLabels';
import { RightsBox, RightsKey } from './RightsBox';

const words = DICTIONARIES.vi.permissions;
const boxes = rightsBoxes(createI18n('vi').getFixedT('vi'));
const [staff, , customers] = boxes;
if (!staff || !customers) throw new Error('the catalogue lost its boxes');

const box = (props: Partial<Parameters<typeof RightsBox>[0]> = {}) => {
  const onPress = vi.fn();
  draw(
    <RightsBox
      box={staff}
      shown={() => false}
      dotted={() => false}
      differs={words.differsDepartment}
      needs={() => undefined}
      onPress={onPress}
      {...props}
    />,
    'vi',
  );
  return onPress;
};

/** How many ticks a box draws: its rights, in both rows. */
const rights = (one: typeof staff) => one.first.length + one.second.length;
const tick = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });
const dots = () => document.querySelectorAll('[data-dotted]');

describe('RightsBox', () => {
  it('reads every right of the catalogue into a box, none lost and none twice, in the catalogue’s order', () => {
    expect(boxes.map(({ area }) => area)).toEqual(PERMISSION_AREAS);
    const all = boxes.flatMap((one) => [...one.first, ...one.second].map(({ id }) => id));
    expect([...all].sort()).toEqual([...PERMISSIONS].sort());
    expect(all).toHaveLength(PERMISSIONS.length);
    expect(staff.first.map(({ short }) => short)).toEqual([
      words.act.view,
      words.act.create,
      words.act.edit,
    ]);
    expect(staff.second.map(({ short }) => short)).toEqual([
      words.short.lock,
      words.short.seePersonal,
    ]);
    expect(customers.second).toEqual([]);
    const shorts = (area: string) => {
      const one = boxes.find((other) => other.area === area);
      return [one?.first, one?.second].map((row) => row?.map(({ short }) => short));
    };
    expect(shorts('settings')).toEqual([[words.settings_canEdit], []]);
    expect(shorts('products')).toEqual([
      [words.act.view, words.act.create, words.act.edit, words.short.delete],
      [],
    ]);
    expect(shorts('orders')).toEqual([
      [words.act.view, words.act.create, words.short.editConfirm, words.short.cancel],
      [],
    ]);
    expect(shorts('deliveries')).toEqual([
      [words.act.view, words.short.cancel],
      [words.deliveries_canEdit, words.deliveries_canDeliver, words.deliveries_canArrange],
    ]);
  });

  it('draws a framed box with its title and a tick a right named by its whole name, showing its short word, and a press tells which', async () => {
    const onPress = box({ shown: (id) => id === 'staff.canView' });

    expect(screen.getByRole('heading', { level: 4, name: words.area.staff })).toBeTruthy();
    expect(tick(words.staff_canView).checked).toBe(true);
    expect(tick(words.staff_canCreate).checked).toBe(false);
    expect(screen.getByText(words.short.lock)).toBeTruthy();
    expect(screen.getAllByRole('checkbox')).toHaveLength(rights(staff));
    await userEvent.click(tick(words.staff_canCreate));
    expect(onPress).toHaveBeenLastCalledWith('staff.canCreate');
    expect(dots()).toHaveLength(0);
  });

  it('draws only one row where the feature has no second row, and on a phone the same ticks', () => {
    atWidth('phone');
    box({ box: customers });

    expect(screen.getAllByRole('checkbox')).toHaveLength(rights(customers));
    expect(tick(words.customers_canDelete)).toBeTruthy();
  });

  it('with `fold` on a phone is one closed ruled row: the title, the given rights’ short words as its line, the dot on its head; opened, the ticks', async () => {
    atWidth('phone');
    box({
      fold: true,
      reading: true,
      shown: (id) => id === 'staff.canView' || id === 'staff.canCreate' || id === 'staff.canEdit',
      dotted: (id) => id === 'staff.canView',
    });

    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    const head = screen.getByRole('button', { name: staff.title });
    expect(head.getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById(head.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      `${words.act.view} · ${words.act.create} · ${words.act.edit}`,
    );
    expect(document.querySelectorAll('[data-head-dot]')).toHaveLength(1);
    await userEvent.click(head);
    expect(await screen.findAllByRole('checkbox')).toHaveLength(rights(staff));
    expect(tick(words.staff_canView).disabled).toBe(true);
  });

  it('with `fold` on a phone says "no permissions" where none is given, and no dot where none differs', () => {
    atWidth('phone');
    box({ fold: true, reading: true, needs: (id) => (id === 'staff.canView' ? 'x' : undefined) });

    expect(screen.getByText(words.none)).toBeTruthy();
    expect(document.querySelector('[data-head-dot]')).toBeNull();
  });

  it('with `fold` on a phone says it depends on the department where one right does and the rest are refused, not "no permissions"', () => {
    atWidth('phone');
    box({ fold: true, reading: true, shown: (id) => (id === 'staff.canView' ? undefined : false) });

    expect(screen.getByText(words.dependsDepartment)).toBeTruthy();
    expect(screen.queryByText(words.none)).toBeNull();
  });

  it('with `fold` on a phone, read, no tick for the whole area is drawn inside', async () => {
    atWidth('phone');
    const onPressAll = vi.fn();
    const props = { fold: true, onPressAll, all: 'Tất cả quyền' };
    box({ ...props, reading: true });
    await userEvent.click(screen.getByRole('button', { name: staff.title }));
    expect(await screen.findAllByRole('checkbox')).toHaveLength(rights(staff));
  });

  it('with `fold` on a phone, edited, the whole area’s tick is drawn inside, dashed where only some are given', async () => {
    atWidth('phone');
    const onPressAll = vi.fn();
    box({
      fold: true,
      onPressAll,
      all: 'Tất cả quyền',
      shown: (id) => (id === 'staff.canView' ? true : id === 'staff.canCreate' ? undefined : false),
    });
    await userEvent.click(screen.getByRole('button', { name: staff.title }));

    const every = await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Tất cả quyền' });
    expect(every.indeterminate).toBe(true);
    expect(every.closest('[data-depends]')).toBeNull();
    await userEvent.click(every);
    expect(onPressAll).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('checkbox')).toHaveLength(rights(staff) + 1);
  });

  it('with `fold` on a phone, edited, the whole area’s tick is marked where none is given for sure and some depend on the department', async () => {
    atWidth('phone');
    box({
      fold: true,
      onPressAll: vi.fn(),
      all: 'Tất cả quyền',
      shown: (id) => (id === 'staff.canCreate' ? undefined : false),
    });
    await userEvent.click(screen.getByRole('button', { name: staff.title }));

    const every = await screen.findByRole('checkbox', { name: 'Tất cả quyền' });
    expect(every.closest('[data-depends]')).not.toBeNull();
  });

  it('draws as before without `fold`, and with it off a phone', () => {
    box({ fold: true });

    expect(screen.queryByRole('button', { name: staff.title })).toBeNull();
    expect(screen.getAllByRole('checkbox')).toHaveLength(rights(staff));
  });

  it('draws a dot, said in words for a reader of the screen, where and only where a right is dotted', () => {
    box({ dotted: (id) => id === 'staff.canView' || id === 'staff.canCreate' });

    expect(dots()).toHaveLength(2);
    const described = (name: string) =>
      document.getElementById(tick(name).getAttribute('aria-describedby') ?? '')?.textContent;
    expect(described(words.staff_canView)).toBe(words.differsDepartment);
    expect(described(words.staff_canCreate)).toBe(words.differsDepartment);
    expect(tick(words.staff_canEdit).getAttribute('aria-describedby')).toBeNull();
  });

  it('draws a right that depends on the department as a dash, neither ticked nor refused', () => {
    box({ shown: (id) => (id === 'staff.canView' ? undefined : true) });

    expect(tick(words.staff_canView).indeterminate).toBe(true);
    expect(tick(words.staff_canView).checked).toBe(false);
    expect(tick(words.staff_canCreate).indeterminate).toBe(false);
    expect(tick(words.staff_canCreate).checked).toBe(true);
  });

  it('marks only a right that depends on the department, for the pale box the stylesheet draws', () => {
    box({ shown: (id) => (id === 'staff.canView' ? undefined : id === 'staff.canCreate') });

    const marked = [...document.querySelectorAll('[data-depends]')];
    expect(marked).toHaveLength(1);
    expect(marked[0]?.contains(tick(words.staff_canView))).toBe(true);
  });

  it('draws the ticks disabled while it only reads', async () => {
    const onPress = box({ reading: true });

    expect(tick(words.staff_canView).disabled).toBe(true);
    await userEvent.click(tick(words.staff_canView));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('puts the line of a right that needs another at the foot, tied to its control, with a dot’s words beside', () => {
    box({
      box: customers,
      dotted: (id) => id === 'customers.canCreate',
      needs: (id) => (id === 'customers.canCreate' ? '“Xem”' : undefined),
    });

    const line = screen.getByText('Thêm: cần quyền “Xem”.');
    const described = tick(words.customers_canCreate).getAttribute('aria-describedby') ?? '';
    expect(described.split(' ')).toContain(line.id);
    expect(described.split(' ')).toHaveLength(2);
    expect(tick(words.customers_canView).getAttribute('aria-describedby')).toBeNull();
  });
});

describe('RightsBox’s tick for the whole box', () => {
  const all = (area: string) => words.all.replace('{{area}}', area);
  const whole = (shown: (id: string) => boolean | undefined, props = {}) => {
    const onPressAll = vi.fn();
    box({ shown: shown, all: all(words.area.staff), onPressAll, ...props });
    return onPressAll;
  };
  const ticked = () => tick(all(words.area.staff));

  it('stands before the title in its row, named by the area and “tất cả quyền”, the title staying a level-4 heading', () => {
    whole(() => false);

    expect(ticked().getAttribute('aria-label')).toBe(all(words.area.staff));
    expect(screen.getByRole('heading', { level: 4, name: words.area.staff })).toBeTruthy();
    expect(screen.getByRole('group', { name: words.area.staff })).toBeTruthy();
    expect(screen.getAllByRole('checkbox')).toHaveLength(rights(staff) + 1);
  });

  it('is ticked where every right is, empty where none is, and a dash where some are', () => {
    const { unmount } = draw(
      <RightsBox
        box={staff}
        shown={() => true}
        dotted={() => false}
        differs={words.differsDepartment}
        needs={() => undefined}
        onPress={vi.fn()}
        all="x"
        onPressAll={vi.fn()}
      />,
      'vi',
    );
    expect(tick('x').checked).toBe(true);
    expect(tick('x').indeterminate).toBe(false);
    unmount();
    whole(() => false);
    expect(ticked().checked).toBe(false);
    expect(ticked().indeterminate).toBe(false);
  });

  it('is a dash where some rights are allowed', () => {
    whole((id) => id === 'staff.canView');

    expect(ticked().checked).toBe(false);
    expect(ticked().indeterminate).toBe(true);
    expect(document.querySelectorAll('[data-depends]')).toHaveLength(0);
  });

  it('is the pale dash where nothing is allowed for sure and some right depends on the department, not where one is allowed', () => {
    const { unmount } = draw(
      <RightsBox
        box={staff}
        shown={(id) => (id === 'staff.canCreate' ? undefined : false)}
        dotted={() => false}
        differs={words.differsDepartment}
        needs={() => undefined}
        onPress={vi.fn()}
        all="x"
        onPressAll={vi.fn()}
      />,
      'vi',
    );
    expect(tick('x').indeterminate).toBe(true);
    const marked = [...document.querySelectorAll('[data-depends]')];
    expect(marked).toHaveLength(2);
    expect(marked[0]?.contains(tick('x'))).toBe(true);
    unmount();
    whole((id) => (id === 'staff.canCreate' ? undefined : id === 'staff.canView'));
    expect(document.querySelectorAll('[data-depends]')).toHaveLength(1);
  });

  it('calls onPressAll once for a press on the tick, and once for a press on the title', async () => {
    const onPressAll = whole(() => false);

    await userEvent.click(ticked());
    expect(onPressAll).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('heading', { level: 4, name: words.area.staff }));
    expect(onPressAll).toHaveBeenCalledTimes(2);
  });

  it('is disabled while it only reads', async () => {
    const onPressAll = whole(() => false, { reading: true });

    expect(ticked().disabled).toBe(true);
    await userEvent.click(ticked());
    expect(onPressAll).not.toHaveBeenCalled();
  });

  it('is not drawn for a box of one right, nor where no onPressAll is given', () => {
    const settings = boxes.find((one) => one.area === 'settings');
    if (!settings) throw new Error('the catalogue lost its settings box');
    const { unmount } = draw(
      <RightsBox
        box={settings}
        shown={() => false}
        dotted={() => false}
        differs={words.differsDepartment}
        needs={() => undefined}
        onPress={vi.fn()}
        all={all(words.area.settings)}
        onPressAll={vi.fn()}
      />,
      'vi',
    );
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 4, name: words.area.settings })).toBeTruthy();
    unmount();
    box();
    expect(screen.getAllByRole('checkbox')).toHaveLength(rights(staff));
  });
});

describe('RightsKey', () => {
  it('says what the dot means, and the dash where the position’s departments can differ', () => {
    const { unmount } = draw(<RightsKey differs={words.differsPerson} />, 'vi');
    expect(screen.getByText(words.differsPerson)).toBeTruthy();
    expect(screen.queryByText(words.dependsDepartment)).toBeNull();
    unmount();
    draw(<RightsKey depends={words.dependsDepartment} differs={words.differsDepartment} />, 'vi');
    expect(screen.getByText(words.dependsDepartment)).toBeTruthy();
    expect(screen.getByText(words.differsDepartment)).toBeTruthy();
  });

  it('given no words for the dot, says the dash alone', () => {
    const { container } = draw(<RightsKey depends={words.dependsDepartment} />, 'vi');
    expect(screen.getByText(words.dependsDepartment)).toBeTruthy();
    expect(screen.queryByText(words.differsDepartment)).toBeNull();
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });

  it('draws the pale box with its dash for a position, and none for a person', () => {
    const { container, unmount } = draw(
      <RightsKey depends={words.dependsDepartment} differs={words.differsDepartment} />,
      'vi',
    );
    expect(container.querySelectorAll('svg')).toHaveLength(1);
    unmount();
    const person = draw(<RightsKey differs={words.differsPerson} />, 'vi');
    expect(person.container.querySelectorAll('svg')).toHaveLength(0);
  });
});
